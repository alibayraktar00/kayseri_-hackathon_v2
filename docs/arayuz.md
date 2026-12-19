# Arayüz sözleşmesi (web ↔ backend ↔ kontrat)

Bu dosya iki tarafın da uyduğu tek kaynak. **Bir şekil değişecekse önce bu dosya güncellenir ve diğer kişiye haber verilir.**

Kişi A: `contracts/` ve `backend/` · Kişi B: `web/`

---

## 0. Genel kurallar

- **Para birimleri:** Bütün USDC tutarları **6 ondalıklı tam sayı, string** olarak taşınır. Örnek: `"50000"` = 0,05 USDC. Float yok.
- **Adresler:** Küçük harfli `0x...`
- **Zaman:** Unix saniye (`number`). Sadece `capturedAt` milisaniye.
- **Konum kimliği:** `locationId = keccak256(toBytes(slug))`. Arayüzde `slug` ve `label` gösterilir.
- **Canlı güncelleme:** Web, ilgili endpoint'i **1 saniyede bir** sorgular (polling). Hackathon için yeterli.
- **Hata formatı:** `{ "error": "kisa_kod", "message": "insan okuyabilir açıklama" }`

### Demo konumları

| slug | label |
|---|---|
| `seminer-a` | Seminar Room A |
| `seminer-b` | Seminar Room B |

Demo etkinlik binasında çekiliyor: Görev "Seminer A şu an boş mu?" ve tanıklar salonu o anda fotoğraflıyor. Koordinatlar backend `.env`'de `LOCATION_SEMINER_A=lat,lng` ve `LOCATION_SEMINER_B=lat,lng` ile verilir (binanın gerçek konumu). Erciyes, videoda "sonraki adım" vizyonu.

---

## 1. Kontrat

- Kaynak: `contracts/src/OradakiAdam.sol`
- Adres: `0xcec3D2d659FB617AE59C30DfA87BAD9324C52a31` → `CONTRACT_ADDRESS` (deploy bloğu 89482193; event taraması buradan başlar)
- ABI: `docs/abi/OradakiAdam.json` (hazır, deploy'dan bağımsız)
- Ağ (docs.monad.xyz'den doğrulandı): RPC `https://testnet-rpc.monad.xyz`, chain ID `10143`, testnet USDC `0x534b2f3a21130d7a60830c2df862319e593943a3` (6 ondalık, EIP-712 adı "USDC", sürüm "2")
- Explorer: `https://testnet.monadvision.com` (Monad dokümanındaki adres. viem'in varsayılanı `testnet.monadexplorer.com` farklı, web `NEXT_PUBLIC_EXPLORER_URL` ile bunu kullanmalı)

### Kim hangi fonksiyonu çağırır?

| Fonksiyon | Çağıran | Nereden |
|---|---|---|
| `USDC.approve(kontrat, maxReward × witnessesNeeded)` + `createTask(...)` | AI ajanı cüzdanı (`AGENT_PK`) | backend |
| `USDC.approve(kontrat, witnessStake)` + `acceptTask(taskId)` | Tanık cüzdanı | **web** |
| `submitReport(taskId, contentHash)` | Tanık cüzdanı | **web** (hash'i `POST /reports` döner) |
| `verifyReport(taskId, witness, approved)` | Doğrulayıcı cüzdanı (`VERIFIER_PK`) | backend |
| `currentReward(taskId)`, `getTask(taskId)`, `reputationOf(addr)`, `witnessStake()` | Herkes (okuma) | web ve backend |

### Event'ler

```
TaskCreated(taskId, asker, locationId, question)
TaskPricing(taskId, startReward, rewardStepPerBlock, maxReward, witnessesNeeded, deadline)
TaskAccepted(taskId, witness, lockedReward, stake)
ReportSubmitted(taskId, witness, contentHash)
ReportApproved(taskId, witness, paidToWitness, fee)
StakeSlashed(taskId, witness, toTreasury, toHonestWitnesses)
BonusPaid(taskId, to, amount)
StakeReclaimed(taskId, witness, amount)
TaskClosed(taskId, refundedToAsker)
```

### Ödül sayacı (web'de canlı gösterim)

```
currentReward = min(startReward + rewardStepPerBlock × (güncelBlok − startBlock), maxReward)
```

Web, güncel blok numarasını RPC'den okuyup sayacı kendisi hesaplayabilir. Kabul anındaki kesin değer kontratın kilitlediği `lockedReward`'dur.

---

## 2. Veri şekilleri

### Task

```json
{
  "taskId": 3,
  "question": "Is Seminar Room A empty right now?",
  "locationId": "0x5f1c...",
  "locationSlug": "seminer-a",
  "locationLabel": "Seminar Room A",
  "asker": "0xagent...",
  "startReward": "20000",
  "rewardStepPerBlock": "500",
  "maxReward": "100000",
  "startBlock": 1834200,
  "currentBlock": 1834260,
  "currentReward": "50000",
  "deadline": 1797670000,
  "witnessesNeeded": 2,
  "activeCount": 1,
  "approvedCount": 0,
  "closed": false,
  "createTxHash": "0x..."
}
```

### Report

```json
{
  "taskId": 3,
  "witness": "0xhacer...",
  "witnessName": "Hacer Hanım",
  "status": "approved",
  "lockedReward": "40000",
  "stake": "500000",
  "contentHash": "0xabc...",
  "photoUrl": "http://localhost:4000/uploads/3-0xhacer.jpg",
  "submittedAt": 1797669400,
  "reputation": { "approved": 12, "rejected": 0 },
  "verification": {
    "approved": true,
    "confidence": 0.94,
    "reasons": ["Konum görevle eşleşiyor", "Hava durumu (kar) fotoğrafla uyumlu", "Diğer tanıkla tutarlı"],
    "model": "gemini-4-hydrogen",
    "txHash": "0x..."
  },
  "payout": { "paidToWitness": "536000", "fee": "4000", "txHash": "0x..." }
}
```

`status` değerleri: `accepted` (kabul etti, rapor yok) · `pending` (rapor gönderildi, doğrulanıyor) · `approved` · `rejected` · `noshow` · `released`

Reddedilen raporda `payout` yerine:
```json
"slash": { "toTreasury": "250000", "toHonestWitnesses": "250000", "txHash": "0x..." }
```

Görev kapanınca bonus alan dürüst tanığın raporunda:
```json
"bonus": { "amount": "125000", "txHash": "0x..." }
```

- `contentHash`, `photoUrl`, `submittedAt`: rapor gönderilmeden önce (`accepted`) `null`.
- `verification`: AI kararı verilene kadar yok. `payout`, `slash`, `bonus`: ilgili olay olmadıysa yok.
- Görev kapandıysa `Task`'ta ek olarak `"refundedToAsker": "80000"` (ajana dönen kullanılmayan bütçe).

---

## 3. Endpoint'ler (backend, varsayılan `http://localhost:4000`)

### Kullanıcı akışı

**`POST /ask`**
```json
// istek
{ "question": "I want to study. Is Seminar Room A empty right now?" }
// cevap
{
  "askId": "a1",
  "question": "I want to study. Is Seminar Room A empty right now?",
  "plan": [
    { "topic": "Room schedule: no classes booked on Saturday", "decision": "free", "status": "done" },
    { "topic": "Seminar Room B (verified 6 min ago)", "decision": "cache", "locationSlug": "seminer-b",
      "status": "done", "price": "5000", "paymentTxHash": "0x...", "finalityMs": 640 },
    { "topic": "Seminar Room A, right now", "decision": "task", "locationSlug": "seminer-a",
      "status": "waiting_witnesses", "taskId": 3 }
  ],
  "answer": null
}
```
`decision`: `free` (ücretsiz kaynak) · `cache` (x402 ile önbellekten satın alındı) · `task` (sahaya görev açıldı)

Gerçek davranış (backend):
- `POST /ask` sadece planı bekler (~1-3 sn) ve hemen döner; konular `"status": "running"` ile başlar. Web `GET /ask/:askId`'i ~1 sn arayla yoklar.
- `status`: `running` → `done` | `waiting_witnesses` (görev açıldı, tanık bekleniyor) | `failed` (`error` alanında sebep).
- Ek alanlar (hepsi isteğe bağlı): `result` (bu konudan çıkan kısa bulgu), `fieldQuestion` (tanığa sorulan soru), `taskId` + `createTxHash` (task), `finalityMs` (cache: x402 ödeme süresi, task: createTask süresi), `note` (örn. önbellek alımı başarısız olduysa görev açıldığı yazar; bu durumda `decision` `task`'a döner), `error`.
- En fazla 3 konu. `cache` sadece o konumda satılık taze rapor varsa seçilir; yoksa `task`. Taze raporu olan bir salon planda yoksa backend ekler. Sıra her zaman `free`, `cache`, `task`.
- `free` = salon takvimi (backend `data/schedule.json`, **demo takvimi**). `topic` `"Room schedule"`, bulgu `result`'ta: `"Seminar Room A schedule: no classes booked on Saturday"`. Ekranda `result`'ı göster.
- `cache` tamamlanınca `topic` `"Seminar Room B (verified 6 min ago)"` olur (dakika gerçek rapor yaşından hesaplanır).
- Model yoksa (`AI_MOCK`) plan kural tabanlıdır (sorulan salonun takvimi + diğer salonun taze raporu + sorulan salona görev); videoda "agent plan: rule-based" denmeli.
- Görev konusu, yeterli tanık onaylanınca ya da görev süresi bitip bekleyen doğrulama kalmayınca `done` olur. Bütün konular bitince `answer` dolar.
- Hatalar: `400 invalid_field` (`question` boş ya da 300 karakterden uzun), `404 ask_not_found`.

**`GET /ask/:askId`** → Aynı şekil. Bütün görevler bitince `answer` dolar:
```json
"answer": {
  "text": "Git ama zincir tak. Yol buzlu, otopark %80 dolu.",
  "sources": [
    { "witnessName": "Hacer Hanım", "submittedAt": 1797669400, "contentHash": "0x...", "txHash": "0x..." }
  ]
}
```

### Tanık akışı

**`GET /tasks?status=open`** → `(Task + "reports": Report[])[]`, en yeni görev başta. `open` = kapanmamış ve süresi dolmamış. `status` verilmezse bütün görevler.

**`GET /tasks/:taskId`** → `Task` + `"reports": Report[]` (yoksa `404 task_not_found`)

**`GET /health`** → `{ ok, chainId, contract, currentBlock, indexer: { running, lastBlock, lastError }, aiProvider, aiMock }` (hata ayıklama için)

**`POST /reports`** (multipart/form-data)

| Alan | Tip | Not |
|---|---|---|
| `taskId` | number | |
| `witness` | address | |
| `photo` | file (jpeg) | Web, göndermeden önce uzun kenarı ~1000 piksele küçültür |
| `lat`, `lng` | number | |
| `capturedAt` | number (ms) | |
| `captureSource` | `"in-app-camera"` \| `"gallery"` | Galeriden gelen rapor kod kontrolünde reddedilir (Hüsnü) |
| `note` | string | İsteğe bağlı kısa gözlem |

Cevap:
```json
{ "contentHash": "0x..." }
```
`contentHash = keccak256(JSON.stringify({ taskId, witness, photoSha256, lat, lng, capturedAt, note }))`

Kesin biçim (backend `src/reports.ts`): alan sırası yukarıdaki gibi. `witness` küçük harf. `photoSha256` yüklenen dosyanın sha256'sı, küçük harf hex, `0x`'siz. `note` gönderilmezse `""`. `taskId`, `lat`, `lng`, `capturedAt` sayı. Hatalı alanlarda `400` ve `{ error: "invalid_field" | "missing_photo" | "invalid_photo", message }`.

Doğrulama gerekçeleri (`verification.reasons`) **İngilizce**. Kod kontrolünde elenen raporlarda `verification.model` `"code-checks"` (Hüsnü: `"Not taken with the in-app camera (uploaded from the gallery)"`), mock'ta `"mock"`, model kararında modelin adı.

Sonra **web**, tanık cüzdanıyla `submitReport(taskId, contentHash)` çağırır. Backend `ReportSubmitted` event'ini görünce doğrulamayı başlatır. Web `GET /tasks/:taskId` ile sonucu izler.

### Önbellek (x402)

**`GET /now/:locationSlug`** (ücretsiz vitrin)
```json
[
  { "witness": "0xhacer...", "witnessName": "Hacer Hanım", "submittedAt": 1797669400,
    "expiresAt": 1797670300, "price": "5000", "url": "/now/seminer-a/0xhacer..." }
]
```

Vitrinde sadece onaylı, AI özeti olan ve süresi (`submittedAt + 900 sn`) dolmamış raporlar var; tanık başına en tazesi. Bilinmeyen konum: `404 location_not_found`.

**`GET /now/:locationSlug/:witness`** (x402 korumalı)
- Satılık taze rapor yoksa ödeme istenmeden `404 cache_not_found` (geçersiz adres: `400 invalid_field`).
- Ödemesiz istek: `402 Payment Required`, `PAYMENT-REQUIRED` başlığında x402 ödeme bilgisi: ağ `eip155:10143`, `amount` `"5000"`, testnet USDC, `payTo` = tanığın adresi.
- Ödemeli istek:
```json
{ "locationSlug": "erciyes-otopark", "witness": "0xhacer...", "witnessName": "Hacer Hanım",
  "summary": "Otopark yaklaşık %80 dolu", "photoUrl": "...", "submittedAt": 1797669400,
  "contentHash": "0x...", "verifyTxHash": "0x..." }
```
- Ödeme tx hash'i gövdede **değil**: x402, ödemeyi cevap gövdesi hazırlandıktan sonra zincire yazar. Hash `PAYMENT-RESPONSE` başlığında gelir (base64 JSON, alan `transaction`). Alıcı backend'in kendisi (agent) olduğu için web bunu `/ask` cevabındaki `plan[].paymentTxHash` ve `finalityMs` alanlarından okur.

### Video için ölçümler

**`GET /stats`**
```json
{
  "chainId": 10143,
  "payments": { "count": 20, "totalMs": 16400, "avgFinalityMs": 820, "minFinalityMs": 610, "maxFinalityMs": 990,
                "totalFeeMon": "0.0042", "gasUsed": "2073916" },
  "byKind": {
    "cache":      { "count": 1, "avgFinalityMs": 900, "...": "aynı alanlar" },
    "verify":     { "count": 4, "...": "..." },
    "createTask": { "count": 2, "...": "..." }
  },
  "x402": { "count": 1, "paidToWitnesses": "5000" },
  "ethereumComparison": null
}
```
*(Rakamlar örnek. Videoya sadece gerçek ölçülen değerler yazılacak.)*

- `payments`: backend'in ölçtüğü bütün zincir işlemleri (görev açma, doğrulama, x402 ödemesi). `finalityMs`: işlem gönderilip makbuz alınana kadar (`eth_sendRawTransactionSync`); x402'de facilitator'ın zincire yazma süresi. Ücret = makbuzdaki `gasUsed × effectiveGasPrice`, MON, string.
- Tanıkların kendi işlemleri (`acceptTask`, `submitReport`) tarayıcıdan gittiği için burada yok.
- `ethereumComparison`: backend'de `ETH_RPC_URL` verilirse `{ gasPriceGwei, sameGasFeeEth, note }` (aynı gas, Ethereum'un o anki gas fiyatıyla); verilmezse `null`. Tahmini dolar değeri üretilmez.

---

## 4. Mock veri (Kişi B, backend hazır olana kadar)

`NEXT_PUBLIC_USE_MOCK=true` iken web, yukarıdaki örnek JSON'ları kullanır. Demo senaryosunun mock'u:

1. Görev 3 açık. Ödül 0,02'den artıyor.
2. **Hacer Hanım** 0,04'te kabul ediyor → `pending` → `approved`
3. **Hüsnü** 0,05'te kabul ediyor, `captureSource: "gallery"` ile güneşli bir fotoğraf → `rejected`, sebepler:
   - "Fotoğraf uygulama içi kamerayla çekilmemiş"
   - "Hava uyuşmuyor: fotoğrafta güneş var, şu an kar yağışı var"
   - "Diğer tanıkla çelişiyor"
   → `slash`: 0,25 platforma, 0,25 dürüst tanıklara
4. **2. tanık** 0,08'de kabul ediyor → `approved`
5. Görev kapanıyor. Hacer ve 2. tanık 0,125'er bonus alıyor.
