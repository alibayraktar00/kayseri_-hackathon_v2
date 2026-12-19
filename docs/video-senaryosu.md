# Oradaki Adam: 90 saniyelik demo videosu

**Kurallar (etkinlik sunumu):** En fazla 90 sn, **çalışan projenin ekran kaydı**. Demo asıl olan şey.
**Puanlama:** Execution %24 · On-chain gereklilik %20 · Topluluk oyu %20 · Problem ve vaat %16 · Özgünlük %12 · Sunum %8

**Bu yüzden:**
- Videonun ~75 saniyesi gerçek ürün (ekran kaydı ve gerçek dış çekim). Hüsnü toplam ~13 saniye.
- Her rakam gerçek bir testnet işleminden gelir. `[ÖLÇÜLEN]` yazan yerler çekimde ölçülüp doldurulur.
- Anlatıcı **İngilizce** konuşur (jüri). Hüsnü **Türkçe** konuşur, İngilizce altyazılı (salondaki topluluk oyu için mizah).

**Ana cümle:** *"AI knows the past. It can't know the present."*

> ⚠️ **Konum kararı (çekimden önce):** Tanıkların fotoğrafladığı yer, görevdeki soruyla **aynı yer** olmalı. Ekip Erciyes'e gidemiyorsa görevi etkinlik yerine yürüme mesafesinde bir yere taşı (örnek: *"How full is the parking lot at [yer] right now?"*) ve `[KONUM]` geçen yerleri değiştir. Erciyes'i videonun sonunda "2 ay sonra" vizyonu olarak söyleriz.

---

## Senaryo

| Süre | Görüntü | Ses | Ekrandaki yazı |
|---|---|---|---|
| **0:00–0:06** | *(AI klip)* Kahvehanede Hüsnü, çay bardağıyla el sallıyor | **Hüsnü (TR):** "[KONUM] mu? Bomboş yeğenim, git git!" | Altyazı: *"[Place]? Totally empty, kiddo. Just go!"* |
| **0:06–0:13** | Ekran kaydı: Genel bir AI sohbet botuna *"Is [place] crowded right now?"* soruluyor. **Gerçek cevabı kaydedilir, uydurulmaz.** | **Anlatıcı:** "Ask an AI and you get yesterday's guess." | **AI knows the past. It can't know the present.** |
| **0:13–0:25** | Ekran kaydı (**Ask the agent**): Soru yazılıyor, ajanın planı beliriyor: free source ✓ · bought via x402 ✓ · task opened on-chain | **Anlatıcı:** "Our agent splits the question. A fresh verified fact? It buys it instantly over x402. Nothing fresh? It opens a task on Monad and locks the budget in escrow." | "x402: 0.005 USDC paid straight to the witness · settled in **[ÖLÇÜLEN] ms**" · "0.20 USDC locked in escrow" |
| **0:25–0:35** | Ekran kaydı (**Witness app**, Hacer'in profili): Ödül sayacı her blokta artıyor. 0,04 civarında "Accept" → MetaMask (approve + accept) | **Anlatıcı:** "Nearby people see the reward rise every block. To accept, they put down a stake." | "Reward rises every block (0.3 s)" · "Stake: 0.50 USDC" · "✅ confirmed in **[ÖLÇÜLEN] ms**" |
| **0:35–0:43** | **Gerçek dış çekim:** Hacer [KONUM]'da telefonla uygulama içi kamerayla fotoğraf çekiyor. Kısa ekran kaydı: "Submit report" | *(ortam sesi)* **Anlatıcı:** "In-app camera only. Location and time are recorded, and only the evidence hash goes on-chain." | "No gallery uploads · GPS + timestamp" |
| **0:43–0:57** | *(AI klip, 2 sn)* Hüsnü sırıtarak telefondan eski bir fotoğraf yüklüyor → ekran kaydı (Hüsnü'nün profili): 0,05'te kabul, "Upload from gallery", **AI verdict: rejected** kartı ve sebepleri | **Hüsnü (TR):** "Para paradır!" **Anlatıcı:** "Hüsnü tries an old photo. The AI checks it, and the contract slashes his stake." | **❌ Rejected** · "−0.50 USDC stake slashed: 0.25 to the platform, 0.25 to honest witnesses" |
| **0:57–1:07** | Ekran kaydı: Hacer'in "+0.536 USDC received" bildirimi → Murat da onaylanıyor (hızlı geçiş) → **Task closed**, bonuslar, explorer'da işlemler | **Anlatıcı:** "Honest witnesses get paid in seconds, plus a share of the cheater's stake. Unused budget goes back to the agent." | "+0.125 bonus each" · explorer linkleri |
| **1:07–1:14** | Ekran kaydı: Ana sayfada cevap ve kaynakları | **Anlatıcı:** "And the user gets an answer with proof." | Cevap metni · "Sources: 2 witnesses · on-chain [tx]" |
| **1:14–1:24** | Özet kartı (kurguda hazırlanır): Kim kazandı? | **Anlatıcı:** "Witnesses earn, the platform earns, cheating costs money. The contract holds the funds, prices the task and punishes fraud. That's why it lives on Monad: [ÖLÇÜLEN] transactions, under [ÖLÇÜLEN] cents in fees." | Hacer **+0.161** · Murat **+0.197** · Platform **+0.262** · Hüsnü **−0.50** |
| **1:24–1:30** | *(AI klip)* Hüsnü boş kahvehanede telefonuna bakıp kollarını kaldırıyor → kapanış kartı | **Hüsnü (TR):** "Monad'dan şikayetçiyim!" | Altyazı: *"I'm filing a complaint against Monad!"* · **Oradaki Adam** · repo · kontrat adresi · "Next: Erciyes ski season pilot" |

Toplam: 90 saniye. Hüsnü: ~13 sn. Gerçek ürün: ~75 sn.

---

## Dürüstlük kuralları (kapı: "ana iddia gerçekten çalışıyor")

1. **Mock görünmesin.** Çekim `NEXT_PUBLIC_USE_MOCK=false` ile, gerçek kontrat ve backend'e karşı yapılır. Bir parça mock kalırsa (örneğin AI cevabı `AI_MOCK`), ekranda ve README'de açıkça yazılır.
2. **Bekleme sürelerini kurguda kısaltabilirsin,** ama ekrandaki ölçüm rakamları gerçek kalır. Kısaltılan yere küçük bir "⏩" koy.
3. **"Tanıklar ekip üyelerimiz"** bilgisini kapanış kartına küçük harfle yaz.
4. **Planlayıcı sabit bir plan döndürüyorsa** bunu söyle ("agent plan: scripted for demo").
5. Hüsnü'nün yüklediği "eski fotoğraf" stok görsel (Pexels) olabilir: AI'ın reddetmesi gereken şey tam olarak bu. **Hacer ve Murat'ın fotoğrafları stok olamaz,** uygulamanın gerçekten çektiği fotoğraflar olmalı.

---

## Çekim düzeni

- **Üç ayrı Chrome profili:** Hacer, Hüsnü, Murat. Her profilde kendi MetaMask hesabı. Profil değiştirmek MetaMask'te hesap değiştirmekten çok daha temiz görünür.
- **Ekran kaydı:** OBS ya da Windows'ta `Win + Alt + R`. 1080p, tarayıcı yakınlaştırma %125 (yazılar videoda okunsun).
- **Telefon çekimi:** Kamera https gerektirir (web README'deki not). Olmazsa dış çekimi telefonla video olarak çek, fotoğrafı bilgisayardaki uygulama kamerasından o anda çek.
- **Explorer:** Her önemli işlemde explorer sekmesini aç, işlemin göründüğü 1-2 saniyeyi kaydet.

## Çekim sırası (zaman kazandırır)

1. Önce **tek bir tam prova** (kayıt yok). Bir yerde takılırsa düzelt.
2. Sonra gerçek akış, **baştan sona tek seferde**, her şey kayıttayken. Görev 10 dakikada kapanıyor (deadline): Hacer, Hüsnü ve Murat bu süre içinde bitirmeli.
3. Genel AI'a sorulan soru ve Hüsnü klipleri ayrı çekilir, kurguda eklenir.
4. Seslendirme en son, kurgu üzerine.

## Ölçümler (videoya yazılacak, uydurma yok)

- [ ] x402 ödemesinin kesinleşme süresi (`/stats` ya da ajan çıktısı)
- [ ] Kabul işleminin "confirmed in … ms" değeri (tanık ekranında yazıyor)
- [ ] Akıştaki toplam işlem sayısı ve toplam gas ücreti (explorer'dan topla, MON → USD o günkü fiyatla)

## Hüsnü için AI video promptları

Üç klipte de aynı karakter tarifini kullan:

> *Character:* A friendly, cartoonish anthropomorphic cockroach, brown, with a thick mustache, a flat cap and a vest, middle-aged and over-confident. Cute and funny, not creepy. Pixar-style 3D animation.

1. **Kahvehane (0:00):** "[character] sits in a traditional Turkish coffeehouse with a tulip-shaped tea glass, waving his hand confidently while talking. Warm light, people playing backgammon in the background."
2. **Sahte fotoğraf (0:43):** "[character] at a table, grinning slyly, uploading a photo from his smartphone, then winks."
3. **Final (1:24):** "[character] alone in an empty coffeehouse, staring at his phone, throwing his arms up in frustration."

Başka bir yapımın karakterine benzetme. Hüsnü bizim karakterimiz. Seslendirmeyi ekipten biri yapsın, Kayseri ağzı topluluk oyunda artı.
