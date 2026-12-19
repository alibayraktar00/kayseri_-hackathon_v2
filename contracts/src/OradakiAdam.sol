// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Kontratin ihtiyac duydugu kadar ERC-20 (USDC) arayuzu.
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @title Oradaki Adam - fiziksel dunyanin "su an" bilgisi icin dogrulama piyasasi
/// @notice
///  - Gorev odulu her blokta artar (ters Hollanda muzayedesi); ilk kabul eden tanik o anki odulu kilitler.
///  - Tanik gorevi kabul ederken teminat yatirir. Dogrulanirsa teminat + odul geri gelir,
///    sahte ya da gelmezse teminat yanar (slashing).
///  - Yanan teminatin yarisi platform kasasina, yarisi ayni gorevin durust taniklarina gider.
///  - Her odulden %10 platform komisyonu kesilir.
///  - Dogrulanan bilginin sonraki satislari zincir disinda x402 ile yapilir; kontrat bunlara karismaz.
contract OradakiAdam {
    // ------------------------------------------------------------------
    // Veri yapilari
    // ------------------------------------------------------------------

    enum Status { None, Accepted, Pending, Approved, Rejected, NoShow, Released }

    struct Task {
        address asker;               // gorevi acan (AI ajaninin cuzdani)
        bytes32 locationId;          // orn. keccak256("erciyes-yolu")
        uint96 startReward;          // ilk bloktaki odul (USDC, 6 ondalik)
        uint96 rewardStepPerBlock;   // her blokta odule eklenen miktar
        uint96 maxReward;            // odulun cikabilecegi tavan
        uint64 startBlock;           // gorevin acildigi blok
        uint64 deadline;             // bu zamandan sonra kabul ve rapor yok
        uint8 witnessesNeeded;       // kac bagimsiz tanik gerekli
        uint8 activeCount;           // kabul etmis + rapor bekleyen + onaylanmis tanik sayisi
        uint8 approvedCount;         // onaylanan tanik sayisi
        bool closed;                 // kontenjan doldu ya da iade yapildi
        uint256 escrow;              // bu gorev icin kontratta kalan butce
        uint256 reserved;            // kabul etmis taniklar icin ayrilmis oduller
        uint256 bonusPool;           // yanan teminatlardan durust taniklara ayrilan pay
        string question;             // insanin okuyacagi soru metni
    }

    struct Report {
        bytes32 contentHash;         // fotograf + metin + GPS + zaman ozetinin hash'i
        uint96 lockedReward;         // kabul anindaki odul
        uint96 stake;                // yatirilan teminat
        uint64 submittedAt;          // raporun zincire yazildigi an
        Status status;
    }

    struct Reputation {
        uint32 approved;             // onaylanan rapor sayisi
        uint32 rejected;             // reddedilen ya da gelinmeyen gorev sayisi
    }

    // ------------------------------------------------------------------
    // Sabitler ve durum degiskenleri
    // ------------------------------------------------------------------

    uint256 public constant FEE_BPS = 1000;          // %10 platform komisyonu
    uint256 public constant VERIFY_GRACE = 1 hours;  // dogrulayici bu sure icinde karar vermezse tanik teminatini geri alir

    IERC20 public immutable usdc;
    address public owner;
    address public verifier;     // AI dogrulama servisinin cuzdani
    address public treasury;     // platform kasasi
    uint96 public witnessStake;  // gorev kabulunde yatirilan teminat

    uint256 public nextTaskId;
    mapping(uint256 => Task) internal tasks; // okumak icin: getTask()
    // Rapor anahtari (gorev, tanik). Global sayac yok: farkli gorevlerin
    // raporlari ayni depolama alanina yazmaz, Monad bunlari paralel isleyebilir.
    mapping(uint256 => mapping(address => Report)) public reports;
    mapping(uint256 => address[]) internal approvedWitnesses;
    mapping(address => Reputation) public reputation;

    // ------------------------------------------------------------------
    // Olaylar (arayuz ve explorer bunlari dinler)
    // ------------------------------------------------------------------

    event TaskCreated(uint256 indexed taskId, address indexed asker, bytes32 indexed locationId, string question);
    event TaskPricing(uint256 indexed taskId, uint96 startReward, uint96 rewardStepPerBlock, uint96 maxReward,
                      uint8 witnessesNeeded, uint64 deadline);
    event TaskAccepted(uint256 indexed taskId, address indexed witness, uint96 lockedReward, uint96 stake);
    event ReportSubmitted(uint256 indexed taskId, address indexed witness, bytes32 contentHash);
    event ReportApproved(uint256 indexed taskId, address indexed witness, uint256 paidToWitness, uint256 fee);
    event StakeSlashed(uint256 indexed taskId, address indexed witness, uint256 toTreasury, uint256 toHonestWitnesses);
    event BonusPaid(uint256 indexed taskId, address indexed to, uint256 amount);
    event StakeReclaimed(uint256 indexed taskId, address indexed witness, uint256 amount);
    event TaskClosed(uint256 indexed taskId, uint256 refundedToAsker);

    // ------------------------------------------------------------------
    // Yetki ve ayarlar
    // ------------------------------------------------------------------

    modifier onlyOwner() {
        require(msg.sender == owner, "sadece sahip");
        _;
    }

    modifier onlyVerifier() {
        require(msg.sender == verifier, "sadece dogrulayici");
        _;
    }

    constructor(address usdcAddress, address verifierAddress, address treasuryAddress, uint96 stakeAmount) {
        require(usdcAddress != address(0) && verifierAddress != address(0) && treasuryAddress != address(0), "sifir adres");
        usdc = IERC20(usdcAddress);
        verifier = verifierAddress;
        treasury = treasuryAddress;
        witnessStake = stakeAmount;
        owner = msg.sender;
    }

    function setVerifier(address a) external onlyOwner { require(a != address(0), "sifir adres"); verifier = a; }
    function setTreasury(address a) external onlyOwner { require(a != address(0), "sifir adres"); treasury = a; }
    function setWitnessStake(uint96 amount) external onlyOwner { witnessStake = amount; }

    // ------------------------------------------------------------------
    // Fiyat: odul her blokta artar, tavanda durur
    // ------------------------------------------------------------------

    function currentReward(uint256 taskId) public view returns (uint96) {
        Task storage t = tasks[taskId];
        uint256 r = uint256(t.startReward) + uint256(t.rewardStepPerBlock) * (block.number - t.startBlock);
        return r > t.maxReward ? t.maxReward : uint96(r);
    }

    // ------------------------------------------------------------------
    // 1) Gorev ac: en kotu durumdaki butce (tavan x tanik) kilitlenir
    // ------------------------------------------------------------------

    /// @dev Cagirmadan once: usdc.approve(bu kontrat, maxReward * witnessesNeeded)
    function createTask(
        bytes32 locationId,
        string calldata question,
        uint96 startReward,
        uint96 rewardStepPerBlock,
        uint96 maxReward,
        uint8 witnessesNeeded,
        uint64 durationSeconds
    ) external returns (uint256 taskId) {
        require(startReward > 0 && maxReward >= startReward, "odul araligi hatali");
        require(witnessesNeeded > 0 && durationSeconds > 0, "tanik ya da sure sifir");

        taskId = nextTaskId++;
        Task storage t = tasks[taskId];
        t.asker = msg.sender;
        t.locationId = locationId;
        t.startReward = startReward;
        t.rewardStepPerBlock = rewardStepPerBlock;
        t.maxReward = maxReward;
        t.startBlock = uint64(block.number);
        t.deadline = uint64(block.timestamp) + durationSeconds;
        t.witnessesNeeded = witnessesNeeded;
        t.escrow = uint256(maxReward) * witnessesNeeded;
        t.question = question;

        require(usdc.transferFrom(msg.sender, address(this), t.escrow), "butce kilitlenemedi");

        emit TaskCreated(taskId, msg.sender, locationId, question);
        emit TaskPricing(taskId, startReward, rewardStepPerBlock, maxReward, witnessesNeeded, t.deadline);
    }

    // ------------------------------------------------------------------
    // 2) Tanik gorevi kabul eder: o anki odulu kilitler, teminat yatirir
    // ------------------------------------------------------------------

    /// @dev Cagirmadan once: usdc.approve(bu kontrat, witnessStake)
    function acceptTask(uint256 taskId) external {
        Task storage t = tasks[taskId];
        require(t.asker != address(0), "gorev yok");
        require(!t.closed && block.timestamp <= t.deadline, "gorev kapali");
        require(msg.sender != t.asker, "kendi gorevini alamazsin");
        require(t.activeCount < t.witnessesNeeded, "kontenjan dolu");

        Report storage r = reports[taskId][msg.sender];
        require(r.status == Status.None, "bu gorevi zaten aldin");

        uint96 reward = currentReward(taskId);
        uint96 stake = witnessStake;

        r.lockedReward = reward;
        r.stake = stake;
        r.status = Status.Accepted;
        t.reserved += reward;
        t.activeCount += 1;

        if (stake > 0) {
            require(usdc.transferFrom(msg.sender, address(this), stake), "teminat yatirilamadi");
        }
        emit TaskAccepted(taskId, msg.sender, reward, stake);
    }

    // ------------------------------------------------------------------
    // 3) Tanik rapor gonderir: zincire sadece hash yazilir
    // ------------------------------------------------------------------

    function submitReport(uint256 taskId, bytes32 contentHash) external {
        Task storage t = tasks[taskId];
        Report storage r = reports[taskId][msg.sender];
        require(r.status == Status.Accepted, "once gorevi kabul et");
        require(block.timestamp <= t.deadline, "sure doldu");
        require(contentHash != bytes32(0), "bos hash");

        r.contentHash = contentHash;
        r.submittedAt = uint64(block.timestamp);
        r.status = Status.Pending;

        emit ReportSubmitted(taskId, msg.sender, contentHash);
    }

    // ------------------------------------------------------------------
    // 4) AI dogrulayici karar verir
    // ------------------------------------------------------------------

    function verifyReport(uint256 taskId, address witness, bool approved) external onlyVerifier {
        Task storage t = tasks[taskId];
        Report storage r = reports[taskId][witness];
        require(r.status == Status.Pending, "bekleyen rapor yok");

        if (approved) {
            uint256 reward = r.lockedReward;
            uint256 fee = reward * FEE_BPS / 10_000;
            uint256 payout = reward - fee + r.stake;

            r.status = Status.Approved;
            t.reserved -= reward;
            t.escrow -= reward;
            t.approvedCount += 1;
            approvedWitnesses[taskId].push(witness);
            reputation[witness].approved += 1;

            require(usdc.transfer(witness, payout), "odeme gonderilemedi");
            if (fee > 0) require(usdc.transfer(treasury, fee), "komisyon gonderilemedi");
            emit ReportApproved(taskId, witness, payout, fee);

            if (!t.closed && t.approvedCount == t.witnessesNeeded) {
                _close(taskId);
            }
        } else {
            r.status = Status.Rejected;
            reputation[witness].rejected += 1;
            _freeSlot(taskId, r.lockedReward);
            _slash(taskId, witness, r.stake);
        }
    }

    // ------------------------------------------------------------------
    // 5) Sure dolduktan sonraki temizlik
    // ------------------------------------------------------------------

    /// @notice Gorevi kabul edip rapor gondermeyen taniga ceza. Herkes cagirabilir.
    function slashNoShow(uint256 taskId, address witness) external {
        Task storage t = tasks[taskId];
        Report storage r = reports[taskId][witness];
        require(block.timestamp > t.deadline, "sure dolmadi");
        require(r.status == Status.Accepted, "gelmeyen tanik degil");

        r.status = Status.NoShow;
        reputation[witness].rejected += 1;
        _freeSlot(taskId, r.lockedReward);
        _slash(taskId, witness, r.stake);
    }

    /// @notice Dogrulayici zamaninda karar vermezse tanik teminatini geri alir.
    function reclaimUnverified(uint256 taskId) external {
        Task storage t = tasks[taskId];
        Report storage r = reports[taskId][msg.sender];
        require(r.status == Status.Pending, "bekleyen raporun yok");
        require(block.timestamp > uint256(t.deadline) + VERIFY_GRACE, "dogrulama suresi dolmadi");

        r.status = Status.Released;
        uint256 stake = r.stake;
        _freeSlot(taskId, r.lockedReward);

        if (stake > 0) require(usdc.transfer(msg.sender, stake), "teminat iade edilemedi");
        emit StakeReclaimed(taskId, msg.sender, stake);
    }

    /// @notice Sure doldu ve kontenjan dolmadiysa gorevi acan kullanilmayan butceyi geri alir.
    function refund(uint256 taskId) external {
        Task storage t = tasks[taskId];
        require(msg.sender == t.asker, "sadece gorevi acan");
        require(block.timestamp > t.deadline, "sure dolmadi");
        require(!t.closed, "gorev zaten kapali");
        _close(taskId);
    }

    // ------------------------------------------------------------------
    // Ic yardimcilar
    // ------------------------------------------------------------------

    /// @dev Bir taniga ayrilan odulu serbest birakir. Gorev aciksa yer baska taniga acilir;
    ///      kapaliysa para dogrudan gorevi acana doner.
    function _freeSlot(uint256 taskId, uint256 lockedReward) internal {
        Task storage t = tasks[taskId];
        t.reserved -= lockedReward;
        t.activeCount -= 1;
        if (t.closed && lockedReward > 0) {
            t.escrow -= lockedReward;
            require(usdc.transfer(t.asker, lockedReward), "iade gonderilemedi");
        }
    }

    /// @dev Teminatin yarisi platforma, yarisi gorevin durust taniklarina.
    function _slash(uint256 taskId, address witness, uint256 stake) internal {
        if (stake == 0) return;
        Task storage t = tasks[taskId];
        uint256 toTreasury = stake / 2;
        uint256 toHonest = stake - toTreasury;
        t.bonusPool += toHonest;

        require(usdc.transfer(treasury, toTreasury), "ceza aktarilamadi");
        emit StakeSlashed(taskId, witness, toTreasury, toHonest);

        if (t.closed) _distributeBonus(taskId);
    }

    /// @dev Gorevi kapatir: ayrilmamis butceyi gorevi acana iade eder, bonus havuzunu dagitir.
    function _close(uint256 taskId) internal {
        Task storage t = tasks[taskId];
        t.closed = true;
        uint256 refundAmount = t.escrow - t.reserved;
        t.escrow = t.reserved;

        if (refundAmount > 0) require(usdc.transfer(t.asker, refundAmount), "iade gonderilemedi");
        emit TaskClosed(taskId, refundAmount);

        _distributeBonus(taskId);
    }

    /// @dev Bonus havuzunu onaylanan taniklara esit boler; onaylanan yoksa gorevi acana doner.
    function _distributeBonus(uint256 taskId) internal {
        Task storage t = tasks[taskId];
        uint256 pool = t.bonusPool;
        if (pool == 0) return;
        t.bonusPool = 0;

        address[] storage list = approvedWitnesses[taskId];
        uint256 n = list.length;
        if (n == 0) {
            require(usdc.transfer(t.asker, pool), "bonus iade edilemedi");
            emit BonusPaid(taskId, t.asker, pool);
            return;
        }
        uint256 share = pool / n;
        for (uint256 i = 0; i < n; i++) {
            uint256 amount = (i == n - 1) ? pool - share * (n - 1) : share;
            require(usdc.transfer(list[i], amount), "bonus gonderilemedi");
            emit BonusPaid(taskId, list[i], amount);
        }
    }

    // ------------------------------------------------------------------
    // Okuma yardimcilari
    // ------------------------------------------------------------------

    function getTask(uint256 taskId) external view returns (Task memory) {
        return tasks[taskId];
    }

    function reputationOf(address who) external view returns (uint32 approved, uint32 rejected) {
        Reputation memory rep = reputation[who];
        return (rep.approved, rep.rejected);
    }

    function approvedWitnessesOf(uint256 taskId) external view returns (address[] memory) {
        return approvedWitnesses[taskId];
    }
}
