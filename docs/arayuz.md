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
| `erciyes-yolu` | Erciyes yolu |
| `erciyes-otopark` | Erciyes otoparkı |

*(Konum kararı netleşince güncellenecek. Etkinlik binasının yakınına taşınabilir.)*

---

## 1. Kontrat

- Kaynak: `contracts/src/OradakiAdam.sol`
- Adres: _deploy sonrası_ → `CONTRACT_ADDRESS`
- ABI: `docs/abi/OradakiAdam.json` (Kişi A deploy sonrası koyar)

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
  "question": "Erciyes otoparkı şu an ne kadar dolu?",
  "locationId": "0x5f1c...",
  "locationSlug": "erciyes-otopark",
  "locationLabel": "Erciyes otoparkı",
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

---

## 3. Endpoint'ler (backend, varsayılan `http://localhost:4000`)

### Kullanıcı akışı

**`POST /ask`**
```json
// istek
{ "question": "Bugün Erciyes'e gitsem mi?" }
// cevap
{
  "askId": "a1",
  "plan": [
    { "topic": "Hava durumu", "decision": "free", "status": "done" },
    { "topic": "Yol buz durumu", "decision": "cache", "locationSlug": "erciyes-yolu",
      "status": "done", "price": "5000", "paymentTxHash": "0x...", "finalityMs": 640 },
    { "topic": "Otopark doluluğu", "decision": "task", "locationSlug": "erciyes-otopark",
      "status": "waiting_witnesses", "taskId": 3 }
  ],
  "answer": null
}
```
`decision`: `free` (ücretsiz kaynak) · `cache` (x402 ile önbellekten satın alındı) · `task` (sahaya görev açıldı)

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

**`GET /tasks?status=open`** → `Task[]`

**`GET /tasks/:taskId`** → `Task` + `"reports": Report[]`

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

Sonra **web**, tanık cüzdanıyla `submitReport(taskId, contentHash)` çağırır. Backend `ReportSubmitted` event'ini görünce doğrulamayı başlatır. Web `GET /tasks/:taskId` ile sonucu izler.

### Önbellek (x402)

**`GET /now/:locationSlug`** (ücretsiz vitrin)
```json
[
  { "witness": "0xhacer...", "witnessName": "Hacer Hanım", "submittedAt": 1797669400,
    "expiresAt": 1797670300, "price": "5000", "url": "/now/erciyes-otopark/0xhacer..." }
]
```

**`GET /now/:locationSlug/:witness`** (x402 korumalı)
- Ödemesiz istek: `402 Payment Required` (x402 ödeme bilgisi, `payTo` = tanığın adresi)
- Ödemeli istek:
```json
{ "locationSlug": "erciyes-otopark", "witness": "0xhacer...", "summary": "Otopark yaklaşık %80 dolu",
  "photoUrl": "...", "submittedAt": 1797669400, "contentHash": "0x...",
  "verifyTxHash": "0x...", "paymentTxHash": "0x...", "finalityMs": 610 }
```

### Video için ölçümler

**`GET /stats`**
```json
{
  "payments": { "count": 20, "totalMs": 1450, "avgFinalityMs": 620, "totalFeeMon": "0.0042" },
  "ethereumComparison": { "gasPriceGwei": 0.0, "estimatedUsd": "0.00", "note": "o günkü gas fiyatıyla hesaplanır" }
}
```
*(Rakamlar örnek. Videoya sadece gerçek ölçülen değerler yazılacak.)*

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
