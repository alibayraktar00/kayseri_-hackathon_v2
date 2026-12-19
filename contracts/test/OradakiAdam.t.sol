// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {OradakiAdam} from "../src/OradakiAdam.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

/// @notice OradakiAdam kontratinin testleri. Liste: docs/kontrat-tasarimi.md §8.
///         Rakamlar demo degerleri (USDC 6 ondalik): baslangic 0,02, adim 0,0005/blok,
///         tavan 0,10, 2 tanik, 10 dk, teminat 0,50.
contract OradakiAdamTest is Test {
    // --- Demo parametreleri ---
    uint96 constant START = 20_000;   // 0,02 USDC
    uint96 constant STEP = 500;       // 0,0005 USDC / blok
    uint96 constant MAX = 100_000;    // 0,10 USDC
    uint8 constant NEEDED = 2;
    uint64 constant DURATION = 600;   // 10 dk
    uint96 constant STAKE = 500_000;  // 0,50 USDC
    uint256 constant START_BALANCE = 10_000_000; // her aktore 10 USDC

    MockUSDC usdc;
    OradakiAdam oa;

    address owner = makeAddr("owner");
    address verifier = makeAddr("verifier");
    address treasury = makeAddr("treasury");
    address asker = makeAddr("agent");
    address hacer = makeAddr("hacer");
    address husnu = makeAddr("husnu");
    address ikinci = makeAddr("ikinciTanik");
    address ucuncu = makeAddr("ucuncuTanik");

    bytes32 constant LOC = keccak256("erciyes-otopark");
    bytes32 constant HASH = keccak256("rapor");

    // Kontrattaki event'lerin kopyalari (expectEmit icin)
    event TaskAccepted(uint256 indexed taskId, address indexed witness, uint96 lockedReward, uint96 stake);
    event ReportApproved(uint256 indexed taskId, address indexed witness, uint256 paidToWitness, uint256 fee);
    event StakeSlashed(uint256 indexed taskId, address indexed witness, uint256 toTreasury, uint256 toHonestWitnesses);
    event BonusPaid(uint256 indexed taskId, address indexed to, uint256 amount);
    event TaskClosed(uint256 indexed taskId, uint256 refundedToAsker);

    function setUp() public {
        vm.roll(1_000);
        vm.warp(1_800_000_000);

        usdc = new MockUSDC();
        vm.prank(owner);
        oa = new OradakiAdam(address(usdc), verifier, treasury, STAKE);

        address[5] memory actors = [asker, hacer, husnu, ikinci, ucuncu];
        for (uint256 i = 0; i < actors.length; i++) {
            usdc.mint(actors[i], START_BALANCE);
            vm.prank(actors[i]);
            usdc.approve(address(oa), type(uint256).max);
        }
    }

    // ------------------------------------------------------------------
    // Yardimcilar
    // ------------------------------------------------------------------

    function _create() internal returns (uint256 id) {
        vm.prank(asker);
        id = oa.createTask(LOC, "Erciyes otoparki su an ne kadar dolu?", START, STEP, MAX, NEEDED, DURATION);
    }

    function _accept(uint256 id, address w) internal {
        vm.prank(w);
        oa.acceptTask(id);
    }

    function _submit(uint256 id, address w) internal {
        vm.prank(w);
        oa.submitReport(id, HASH);
    }

    function _verify(uint256 id, address w, bool ok) internal {
        vm.prank(verifier);
        oa.verifyReport(id, w, ok);
    }

    function _status(uint256 id, address w) internal view returns (OradakiAdam.Status s) {
        (,,,, s) = oa.reports(id, w);
    }

    function _locked(uint256 id, address w) internal view returns (uint96 r) {
        (, r,,,) = oa.reports(id, w);
    }

    /// Butun akislarin sonunda kontratta sahipsiz para kalmamali.
    function _assertContractEmpty() internal view {
        assertEq(usdc.balanceOf(address(oa)), 0, "kontratta para kaldi");
    }

    // ------------------------------------------------------------------
    // 1) Odul her blokta artar, tavanda durur
    // ------------------------------------------------------------------

    function test_RewardStartsAtStartReward() public {
        uint256 id = _create();
        assertEq(oa.currentReward(id), START);
    }

    function test_RewardGrowsPerBlock() public {
        uint256 id = _create();
        vm.roll(block.number + 40);
        assertEq(oa.currentReward(id), 40_000); // 0,02 + 40 x 0,0005
        vm.roll(block.number + 20);
        assertEq(oa.currentReward(id), 50_000);
    }

    function test_RewardStopsAtCap() public {
        uint256 id = _create();
        vm.roll(block.number + 160); // tam tavan: 20000 + 160 x 500 = 100000
        assertEq(oa.currentReward(id), MAX);
        vm.roll(block.number + 10_000);
        assertEq(oa.currentReward(id), MAX);
    }

    // ------------------------------------------------------------------
    // 2) Gorev acma: tavan x tanik kadar butce kilitlenir
    // ------------------------------------------------------------------

    function test_CreateTaskLocksWorstCaseBudget() public {
        uint256 id = _create();
        OradakiAdam.Task memory t = oa.getTask(id);
        assertEq(t.escrow, uint256(MAX) * NEEDED);
        assertEq(usdc.balanceOf(address(oa)), 200_000);
        assertEq(usdc.balanceOf(asker), START_BALANCE - 200_000);
        assertEq(t.deadline, block.timestamp + DURATION);
        assertEq(t.startBlock, block.number);
    }

    function test_CreateTaskRevertsOnBadParams() public {
        vm.startPrank(asker);
        vm.expectRevert("odul araligi hatali");
        oa.createTask(LOC, "q", 0, STEP, MAX, NEEDED, DURATION);
        vm.expectRevert("odul araligi hatali");
        oa.createTask(LOC, "q", MAX + 1, STEP, MAX, NEEDED, DURATION);
        vm.expectRevert("tanik ya da sure sifir");
        oa.createTask(LOC, "q", START, STEP, MAX, 0, DURATION);
        vm.expectRevert("tanik ya da sure sifir");
        oa.createTask(LOC, "q", START, STEP, MAX, NEEDED, 0);
        vm.stopPrank();
    }

    // ------------------------------------------------------------------
    // 3) Teminatli kabul
    // ------------------------------------------------------------------

    function test_AcceptLocksCurrentRewardAndTakesStake() public {
        uint256 id = _create();
        vm.roll(block.number + 40);

        vm.expectEmit(true, true, false, true, address(oa));
        emit TaskAccepted(id, hacer, 40_000, STAKE);
        _accept(id, hacer);

        assertEq(_locked(id, hacer), 40_000);
        assertEq(uint8(_status(id, hacer)), uint8(OradakiAdam.Status.Accepted));
        assertEq(usdc.balanceOf(hacer), START_BALANCE - STAKE);
        assertEq(usdc.balanceOf(address(oa)), 200_000 + STAKE);

        OradakiAdam.Task memory t = oa.getTask(id);
        assertEq(t.activeCount, 1);
        assertEq(t.reserved, 40_000);

        // Kilitlenen odul sonradan degismez
        vm.roll(block.number + 100);
        assertEq(_locked(id, hacer), 40_000);
    }

    function test_AcceptRevertsWhenFull() public {
        uint256 id = _create();
        _accept(id, hacer);
        _accept(id, husnu);
        vm.expectRevert("kontenjan dolu");
        _accept(id, ikinci);
    }

    function test_AcceptRevertsTwiceForSameWitness() public {
        uint256 id = _create();
        _accept(id, hacer);
        vm.expectRevert("bu gorevi zaten aldin");
        _accept(id, hacer);
    }

    function test_AcceptRevertsForAsker() public {
        uint256 id = _create();
        vm.expectRevert("kendi gorevini alamazsin");
        _accept(id, asker);
    }

    function test_AcceptRevertsAfterDeadline() public {
        uint256 id = _create();
        vm.warp(block.timestamp + DURATION + 1);
        vm.expectRevert("gorev kapali");
        _accept(id, hacer);
    }

    function test_AcceptRevertsForUnknownTask() public {
        vm.expectRevert("gorev yok");
        _accept(42, hacer);
    }

    function test_AcceptRevertsWithoutStakeApproval() public {
        uint256 id = _create();
        vm.prank(hacer);
        usdc.approve(address(oa), 0);
        vm.expectRevert("allowance yetersiz");
        _accept(id, hacer);
    }

    // ------------------------------------------------------------------
    // 4) Rapor gonderme
    // ------------------------------------------------------------------

    function test_SubmitReportRequiresAcceptance() public {
        uint256 id = _create();
        vm.expectRevert("once gorevi kabul et");
        _submit(id, hacer);
    }

    function test_SubmitReportRejectsEmptyHash() public {
        uint256 id = _create();
        _accept(id, hacer);
        vm.prank(hacer);
        vm.expectRevert("bos hash");
        oa.submitReport(id, bytes32(0));
    }

    function test_SubmitReportAfterDeadlineReverts() public {
        uint256 id = _create();
        _accept(id, hacer);
        vm.warp(block.timestamp + DURATION + 1);
        vm.expectRevert("sure doldu");
        _submit(id, hacer);
    }

    function test_SubmitReportStoresHashAndPending() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        (bytes32 h,,, uint64 at, OradakiAdam.Status s) = oa.reports(id, hacer);
        assertEq(h, HASH);
        assertEq(at, block.timestamp);
        assertEq(uint8(s), uint8(OradakiAdam.Status.Pending));
    }

    // ------------------------------------------------------------------
    // 5) Onay: odeme, %10 komisyon, teminat iadesi
    // ------------------------------------------------------------------

    function test_ApprovePaysRewardMinusFeePlusStake() public {
        uint256 id = _create();
        vm.roll(block.number + 40); // odul 0,04
        _accept(id, hacer);
        _submit(id, hacer);

        vm.expectEmit(true, true, false, true, address(oa));
        emit ReportApproved(id, hacer, 536_000, 4_000); // 0,036 odul + 0,50 teminat, 0,004 komisyon
        _verify(id, hacer, true);

        assertEq(usdc.balanceOf(hacer), START_BALANCE + 36_000);
        assertEq(usdc.balanceOf(treasury), 4_000);
        assertEq(uint8(_status(id, hacer)), uint8(OradakiAdam.Status.Approved));

        (uint32 ok, uint32 bad) = oa.reputationOf(hacer);
        assertEq(ok, 1);
        assertEq(bad, 0);

        OradakiAdam.Task memory t = oa.getTask(id);
        assertEq(t.approvedCount, 1);
        assertEq(t.reserved, 0);
        assertEq(t.escrow, 200_000 - 40_000);
        assertFalse(t.closed); // ikinci tanik bekleniyor
        assertEq(oa.approvedWitnessesOf(id).length, 1);
    }

    function test_ApproveTwiceReverts() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        _verify(id, hacer, true);
        vm.prank(verifier);
        vm.expectRevert("bekleyen rapor yok");
        oa.verifyReport(id, hacer, true);
    }

    function test_VerifyRevertsWithoutSubmittedReport() public {
        uint256 id = _create();
        _accept(id, hacer); // kabul etti ama rapor yok
        vm.prank(verifier);
        vm.expectRevert("bekleyen rapor yok");
        oa.verifyReport(id, hacer, true);
    }

    function test_QuotaFilledClosesTaskAndRefundsUnusedBudget() public {
        uint256 id = _create();
        vm.roll(block.number + 40);
        _accept(id, hacer);           // 0,04
        vm.roll(block.number + 20);
        _accept(id, ikinci);          // 0,05
        _submit(id, hacer);
        _submit(id, ikinci);
        _verify(id, hacer, true);

        vm.expectEmit(true, false, false, true, address(oa));
        emit TaskClosed(id, 200_000 - 40_000 - 50_000);
        _verify(id, ikinci, true);

        assertTrue(oa.getTask(id).closed);
        assertEq(usdc.balanceOf(asker), START_BALANCE - 90_000);
        assertEq(usdc.balanceOf(treasury), 4_000 + 5_000);
        _assertContractEmpty();
    }

    // ------------------------------------------------------------------
    // 6) Ret: slashing (yarisi kasaya, yarisi bonus havuzuna), yer yeniden acilir
    // ------------------------------------------------------------------

    function test_RejectSlashesStakeHalfTreasuryHalfBonus() public {
        uint256 id = _create();
        vm.roll(block.number + 60); // odul 0,05
        _accept(id, husnu);
        _submit(id, husnu);

        vm.expectEmit(true, true, false, true, address(oa));
        emit StakeSlashed(id, husnu, 250_000, 250_000);
        _verify(id, husnu, false);

        assertEq(usdc.balanceOf(husnu), START_BALANCE - STAKE);
        assertEq(usdc.balanceOf(treasury), 250_000);
        assertEq(uint8(_status(id, husnu)), uint8(OradakiAdam.Status.Rejected));

        OradakiAdam.Task memory t = oa.getTask(id);
        assertEq(t.bonusPool, 250_000);
        assertEq(t.activeCount, 0);       // yer bosaldi
        assertEq(t.reserved, 0);          // ayrilan odul serbest
        assertEq(t.escrow, 200_000);      // butce ajana ait olarak duruyor

        (uint32 ok, uint32 bad) = oa.reputationOf(husnu);
        assertEq(ok, 0);
        assertEq(bad, 1);
    }

    function test_RejectedSlotReopensAtHigherReward() public {
        uint256 id = _create();
        _accept(id, hacer);
        _accept(id, husnu);
        _submit(id, husnu);
        _verify(id, husnu, false);

        vm.roll(block.number + 120); // odul 0,08
        _accept(id, ikinci);         // dolu kontenjanda yer acildi
        assertEq(_locked(id, ikinci), 80_000);
    }

    function test_RejectedWitnessCannotRetakeSameTask() public {
        uint256 id = _create();
        _accept(id, husnu);
        _submit(id, husnu);
        _verify(id, husnu, false);
        vm.expectRevert("bu gorevi zaten aldin");
        _accept(id, husnu);
    }

    function test_OddStakeSlashRoundsInFavorOfHonestWitnesses() public {
        vm.prank(owner);
        oa.setWitnessStake(500_001);
        uint256 id = _create();
        _accept(id, husnu);
        _submit(id, husnu);
        _verify(id, husnu, false);
        assertEq(usdc.balanceOf(treasury), 250_000);
        assertEq(oa.getTask(id).bonusPool, 250_001);
    }

    // ------------------------------------------------------------------
    // 7) Demo senaryosu bastan sona (docs/kontrat-tasarimi.md §6)
    //    Kapanista kullanilmayan butce ajana doner, bonus durust taniklara bolunur.
    // ------------------------------------------------------------------

    function test_DemoScenario_EndToEnd() public {
        uint256 id = _create();
        uint256 b0 = block.number;

        vm.roll(b0 + 40);
        _accept(id, hacer);   // 0,04
        vm.roll(b0 + 60);
        _accept(id, husnu);   // 0,05, kontenjan doldu
        _submit(id, hacer);
        _submit(id, husnu);

        _verify(id, hacer, true);   // 0,036 + 0,50 teminat; 0,004 komisyon
        _verify(id, husnu, false);  // 0,50 yanar: 0,25 kasa, 0,25 bonus havuzu

        vm.roll(b0 + 120);
        _accept(id, ikinci);  // 0,08
        _submit(id, ikinci);

        // Kapanis: 0,20 - 0,04 - 0,08 = 0,08 ajana doner; 0,25 bonus ikiye bolunur
        vm.expectEmit(true, true, false, true, address(oa));
        emit ReportApproved(id, ikinci, 572_000, 8_000);
        vm.expectEmit(true, false, false, true, address(oa));
        emit TaskClosed(id, 80_000);
        vm.expectEmit(true, true, false, true, address(oa));
        emit BonusPaid(id, hacer, 125_000);
        vm.expectEmit(true, true, false, true, address(oa));
        emit BonusPaid(id, ikinci, 125_000);
        _verify(id, ikinci, true);

        OradakiAdam.Task memory t = oa.getTask(id);
        assertTrue(t.closed);
        assertEq(t.escrow, 0);
        assertEq(t.reserved, 0);
        assertEq(t.bonusPool, 0);

        assertEq(usdc.balanceOf(asker), START_BALANCE - 120_000);           // 0,04 + 0,08 harcadi
        assertEq(usdc.balanceOf(hacer), START_BALANCE + 36_000 + 125_000);  // odul + bonus
        assertEq(usdc.balanceOf(ikinci), START_BALANCE + 72_000 + 125_000);
        assertEq(usdc.balanceOf(husnu), START_BALANCE - STAKE);             // teminati yandi
        assertEq(usdc.balanceOf(treasury), 4_000 + 250_000 + 8_000);
        _assertContractEmpty();
    }

    function test_CloseWithBonusButNoApprovedWitnessReturnsBonusToAsker() public {
        uint256 id = _create();
        _accept(id, husnu);
        _submit(id, husnu);
        _verify(id, husnu, false);

        vm.warp(block.timestamp + DURATION + 1);
        vm.expectEmit(true, true, false, true, address(oa));
        emit BonusPaid(id, asker, 250_000);
        vm.prank(asker);
        oa.refund(id);

        assertEq(usdc.balanceOf(asker), START_BALANCE + 250_000);
        _assertContractEmpty();
    }

    // ------------------------------------------------------------------
    // 8) Sure dolunca: slashNoShow, reclaimUnverified, refund
    // ------------------------------------------------------------------

    function test_SlashNoShow() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        _verify(id, hacer, true);
        _accept(id, husnu); // kabul etti, rapor gondermedi

        vm.expectRevert("sure dolmadi");
        oa.slashNoShow(id, husnu);

        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(ucuncu); // herkes cagirabilir
        oa.slashNoShow(id, husnu);

        assertEq(uint8(_status(id, husnu)), uint8(OradakiAdam.Status.NoShow));
        assertEq(usdc.balanceOf(husnu), START_BALANCE - STAKE);
        (, uint32 bad) = oa.reputationOf(husnu);
        assertEq(bad, 1);

        // Ajan kapatinca: kalan butce ajana, bonus onayli Hacer'e
        vm.prank(asker);
        oa.refund(id);
        assertEq(usdc.balanceOf(hacer), START_BALANCE + 18_000 + 250_000);
        assertEq(usdc.balanceOf(asker), START_BALANCE - 20_000);
        _assertContractEmpty();
    }

    function test_SlashNoShowRevertsForSubmittedReport() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        vm.warp(block.timestamp + DURATION + 1);
        vm.expectRevert("gelmeyen tanik degil");
        oa.slashNoShow(id, hacer);
    }

    function test_SlashNoShowAfterCloseRefundsReservedAndPaysBonus() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        _verify(id, hacer, true);
        _accept(id, husnu);

        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(asker);
        oa.refund(id); // Husnu'nun ayrilmis odulu hala escrow'da
        assertEq(usdc.balanceOf(address(oa)), START + STAKE);

        oa.slashNoShow(id, husnu);
        assertEq(usdc.balanceOf(hacer), START_BALANCE + 18_000 + 250_000);
        assertEq(usdc.balanceOf(asker), START_BALANCE - 20_000);
        _assertContractEmpty();
    }

    function test_ReclaimUnverified() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);

        vm.warp(block.timestamp + DURATION + 1 hours); // tam sinirda: henuz degil
        vm.prank(hacer);
        vm.expectRevert("dogrulama suresi dolmadi");
        oa.reclaimUnverified(id);

        vm.warp(block.timestamp + 1);
        vm.prank(hacer);
        oa.reclaimUnverified(id);

        assertEq(usdc.balanceOf(hacer), START_BALANCE);
        assertEq(uint8(_status(id, hacer)), uint8(OradakiAdam.Status.Released));

        vm.prank(asker);
        oa.refund(id);
        assertEq(usdc.balanceOf(asker), START_BALANCE);
        _assertContractEmpty();
    }

    function test_ReclaimUnverifiedRevertsWithoutPendingReport() public {
        uint256 id = _create();
        _accept(id, hacer);
        vm.warp(block.timestamp + DURATION + 2 hours);
        vm.prank(hacer);
        vm.expectRevert("bekleyen raporun yok");
        oa.reclaimUnverified(id);
    }

    function test_RefundReturnsFullBudgetWhenNobodyCame() public {
        uint256 id = _create();
        vm.warp(block.timestamp + DURATION + 1);
        vm.expectEmit(true, false, false, true, address(oa));
        emit TaskClosed(id, 200_000);
        vm.prank(asker);
        oa.refund(id);
        assertEq(usdc.balanceOf(asker), START_BALANCE);
        assertTrue(oa.getTask(id).closed);
        _assertContractEmpty();
    }

    function test_RefundRevertsBeforeDeadline() public {
        uint256 id = _create();
        vm.prank(asker);
        vm.expectRevert("sure dolmadi");
        oa.refund(id);
    }

    function test_RefundRevertsForNonAsker() public {
        uint256 id = _create();
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(hacer);
        vm.expectRevert("sadece gorevi acan");
        oa.refund(id);
    }

    function test_RefundRevertsTwice() public {
        uint256 id = _create();
        vm.warp(block.timestamp + DURATION + 1);
        vm.startPrank(asker);
        oa.refund(id);
        vm.expectRevert("gorev zaten kapali");
        oa.refund(id);
        vm.stopPrank();
    }

    function test_PendingReportApprovedAfterRefundStillPaysAndLeavesNothing() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(asker);
        oa.refund(id); // Hacer'in odulu ayrilmis olarak kalir

        _verify(id, hacer, true); // dogrulayici gec de olsa karar verebilir
        assertEq(usdc.balanceOf(hacer), START_BALANCE + 18_000);
        _assertContractEmpty();
    }

    // ------------------------------------------------------------------
    // 9) Yetki
    // ------------------------------------------------------------------

    function test_VerifyReportRevertsForUnauthorizedCaller() public {
        uint256 id = _create();
        _accept(id, hacer);
        _submit(id, hacer);

        vm.prank(hacer); // tanik kendini onaylayamaz
        vm.expectRevert("sadece dogrulayici");
        oa.verifyReport(id, hacer, true);

        vm.prank(owner); // sahip de dogrulayici degil
        vm.expectRevert("sadece dogrulayici");
        oa.verifyReport(id, hacer, true);
    }

    function test_SettersOnlyOwner() public {
        vm.startPrank(hacer);
        vm.expectRevert("sadece sahip");
        oa.setVerifier(hacer);
        vm.expectRevert("sadece sahip");
        oa.setTreasury(hacer);
        vm.expectRevert("sadece sahip");
        oa.setWitnessStake(0);
        vm.stopPrank();

        vm.prank(owner);
        vm.expectRevert("sifir adres");
        oa.setVerifier(address(0));
    }

    function test_ConstructorRejectsZeroAddresses() public {
        vm.expectRevert("sifir adres");
        new OradakiAdam(address(0), verifier, treasury, STAKE);
        vm.expectRevert("sifir adres");
        new OradakiAdam(address(usdc), address(0), treasury, STAKE);
        vm.expectRevert("sifir adres");
        new OradakiAdam(address(usdc), verifier, address(0), STAKE);
    }

    // ------------------------------------------------------------------
    // 10) Muhasebe: rastgele odul anlarinda demo akisi sonunda kontrat bos
    // ------------------------------------------------------------------

    function testFuzz_DemoAccountingAlwaysBalances(uint16 a, uint16 b, uint16 c) public {
        uint256 id = _create();
        uint256 b0 = block.number;
        vm.roll(b0 + a);
        _accept(id, hacer);
        vm.roll(b0 + uint256(a) + b);
        _accept(id, husnu);
        _submit(id, hacer);
        _submit(id, husnu);
        _verify(id, hacer, true);
        _verify(id, husnu, false);
        vm.roll(b0 + uint256(a) + b + c);
        _accept(id, ikinci);
        _submit(id, ikinci);
        _verify(id, ikinci, true);

        assertTrue(oa.getTask(id).closed);
        _assertContractEmpty();
        // Para yoktan var olmadi, yok olmadi
        uint256 total = usdc.balanceOf(asker) + usdc.balanceOf(hacer) + usdc.balanceOf(husnu)
            + usdc.balanceOf(ikinci) + usdc.balanceOf(treasury);
        assertEq(total, 4 * START_BALANCE);
    }
}
