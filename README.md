# BeenThere

**AI knows the past. We know the present.** · AI geçmişi bilir. Şimdiyi bilemez.

*(Proje adı hackathon sırasında "Oradaki Adam"dan BeenThere'e değişti; kontrat ve kod içi adlar `OradakiAdam` olarak kaldı.)*

BeenThere, fiziksel dünyanın "şu an" bilgisi için Monad üzerinde çalışan bir doğrulama piyasası.

- AI ajanları canlı bilgi satın alıyor ("Seminer A şu an boş mu?").
- Yakındaki tanıklar **teminat** yatırıp görevi kabul ediyor ve uygulama içi kamerayla fotoğraflı rapor gönderiyor.
- Görev ödülü **her blokta (~300 ms) artıyor**, ilk kabul eden tanık o anki ödülü kilitliyor (ters Hollanda müzayedesi).
- AI raporu doğruluyor. Dürüst tanık ödülünü ve teminatını alıyor, **sahte raporun teminatı yanıyor**.
- Platform her işlemden **%10 komisyon** alıyor.
- Doğrulanan bilgi 15 dakika boyunca diğer ajanlara **x402** ile satılıyor, para her satışta tanıklara gidiyor.

Monad Blitz Kayseri v2 hackathon projesi (19 Aralık 2026).

## In English

**BeenThere** is a verification market for live, physical-world facts. An AI agent asks *"Is Seminar Room A empty right now?"*. The room schedule says "no classes on Saturday", which is yesterday's data. So the agent opens a task on Monad and locks the budget in escrow. Nearby witnesses accept by putting down a stake. The reward rises every block, so the first witness locks the current price. Witnesses submit an in-app camera photo with GPS and a timestamp; only its hash goes on-chain. An AI verifier (Claude Sonnet 5.5) checks the photo and writes its verdict on-chain. Honest witnesses are paid in the same transaction, minus a 10% platform fee. Fake reports lose their stake: half goes to the platform, half to the honest witnesses. Once verified, a fact is resold to other agents for 15 minutes over **x402**, and each sale is paid straight to the witness.

### Verified on Monad testnet (measured by the backend, `GET /stats`)

| Step | Count | Avg finality |
|---|---|---|
| Agent opens a task (`createTask`) | 10 | 387 ms |
| AI verdict + payout or slash (`verifyReport`) | 3 | 412 ms |
| x402 cache purchase, paid to the witness | 3 | 675 ms |

16 transactions in total, 0.25 MON in total gas. What we actually saw:
- **Reject:** An in-app selfie was rejected because it "is a close-up webcam selfie… not a view of a seminar room". The 0.50 USDC stake was slashed 0.25 / 0.25.
- **Approve:** A photo of the full room was approved because "the room is clearly occupied". The witness got 0.5585 USDC (stake back + 0.065 reward − 10% fee) in the verify transaction.
- **x402:** The next agent bought the fresh verified report for 0.005 USDC, paid straight to the witness, and answered *"Don't go, Seminar Room A isn't empty…"* without opening a new task.

### Why on-chain, why Monad
- The contract holds the money, prices the task and punishes fraud. Neither the agent nor the witness has to trust us or each other.
- 300 ms blocks let the reward rise in real time, and sub-second finality lets a witness accept and get paid in seconds.
- Fees are low enough for 0.005 USDC machine-to-machine payments to make sense.

### Honest limitations
- The verifier is a single key, run by our backend. If it decides nothing within 1 hour, the witness can reclaim the stake (`reclaimUnverified`). Next step: multiple independent verifiers and a dispute window.
- Photos are stored off-chain; only their hash is on-chain.
- In the demo, the witnesses are our team members.

### Run it
```bash
# backend (Node 20+): cp .env.example .env, then fill it in. MONAD_TESTNET_RPC takes a comma-separated list (automatic fallback)
cd backend && npm ci && npm run dev
# web: cp .env.example .env.local, then set NEXT_PUBLIC_BACKEND_URL, NEXT_PUBLIC_CONTRACT_ADDRESS and NEXT_PUBLIC_USE_MOCK=false
cd web && npm ci && npm run dev   # http://localhost:3000 (/ = agent, /witness = witness app)
```

## Canlı demo (Vercel)

Vercel'deki site **demo modunda** çalışır (`NEXT_PUBLIC_USE_MOCK=true`): veriler tarayıcıda simüle edilir, zincire ve backend'e bağlanmaz. Üst menüde "DEMO MODE · simulated data" etiketi bunu gösterir. Gerçek akış (Monad testnet, Claude doğrulaması, USDC ödemeleri) backend yerelde çalışırken `NEXT_PUBLIC_USE_MOCK=false` ile görülür; videodaki kayıtlar bu gerçek moddan alındı.

*The Vercel site runs in demo mode: data is simulated in the browser. The real flow on Monad testnet needs the backend running locally (see below).*

## Repo yapısı

| Klasör | İçerik | Sorumlu |
|---|---|---|
| `contracts/` | Solidity kontratı (Foundry) | Kişi A |
| `backend/` | TypeScript/Node: x402 önbellek endpoint'leri, AI doğrulayıcı, planlayıcı, zincir işlemleri | Kişi A |
| `web/` | Next.js arayüz: kullanıcı, tanık ve doğrulama ekranları | Kişi B |
| `docs/` | `arayuz.md` (ekipler arası sözleşme), `kontrat-tasarimi.md` | Ortak |

**Çalışma kuralları:**
- Herkes sadece kendi klasöründe çalışır.
- Ekipler arası her şey (endpoint'ler, JSON şekilleri, kontrat event'leri) [`docs/arayuz.md`](docs/arayuz.md) dosyasında sabitlenir. Değişiklik gerekirse önce o dosya güncellenir, sonra karşı tarafa haber verilir.
- Küçük ve sık commit atın, push etmeden önce `git pull --rebase` yapın.

## Gizli bilgiler

Her klasörde bir `.env.example` var. Kopyalayıp `.env` yapın ve doldurun. **`.env` dosyaları `.gitignore`'da, asla commit'lemeyin.** Bu repo public: Repoya giren bir özel anahtar ya da API anahtarı dakikalar içinde botlar tarafından bulunur.

## Ağ

- Monad testnet, chain ID `10143` (x402 ağ kimliği `eip155:10143`)
- RPC, explorer ve testnet USDC adresi: https://docs.monad.xyz ve https://docs.monad.xyz/guides/x402-guide üzerinden teyit edin

## Kontrat

- Kaynak: `contracts/src/OradakiAdam.sol`
- Tasarım: `docs/kontrat-tasarimi.md`
- Testnet adresi (Monad testnet, chain 10143): [`0xcec3D2d659FB617AE59C30DfA87BAD9324C52a31`](https://testnet.monadvision.com/address/0xcec3D2d659FB617AE59C30DfA87BAD9324C52a31)
  - Deploy tx: [`0x7c95454b…`](https://testnet.monadvision.com/tx/0x7c95454b5b98c98955d5196f8266a570785207c6f71ba4753f15d64e26fe6853), blok 89482193
  - Kaynak kodu Sourcify'da doğrulandı (exact match)

## Önceki çalışma beyanı

Kurallar gereği beyan ediyoruz: Fikir araştırması ve `contracts/src/OradakiAdam.sol` ile `docs/kontrat-tasarimi.md` dosyalarının ilk taslağı, etkinlik günü kod yazımı başlamadan önce AI asistanıyla hazırlandı ve tek bir commit olarak eklendi. Bu taslak derleniyordu ama test edilmemiş ve deploy edilmemişti. Testler, deploy, backend, arayüz ve demo bu repoda etkinlik sırasında yapıldı, commit geçmişinde görülebilir.

## Teslim

- Teslim ve oylama: blitz.devnads.com (**teslim dondurma 16:30**, teslim sırası = demo sırası)
- Demo: en fazla **90 saniye**, projenin gerçekten çalıştığı ekran kaydı
