# Oradaki Adam: 90 saniyelik demo videosu

**Kurallar (etkinlik sunumu):** En fazla 90 sn, **çalışan projenin ekran kaydı**. Demo asıl olan şey.
**Puanlama:** Execution %24 · On-chain gereklilik %20 · Topluluk oyu %20 · Problem ve vaat %16 · Özgünlük %12 · Sunum %8

**Bu yüzden:**
- Videonun ~75 saniyesi gerçek ürün (ekran kaydı ve gerçek dış çekim). Hüsnü toplam ~15 saniye.
- Her rakam gerçek bir testnet işleminden gelir. `[ÖLÇÜLEN]` yazan yerler çekimde ölçülüp doldurulur.
- Anlatıcı **İngilizce** konuşur (jüri). Hüsnü **Türkçe** konuşur, İngilizce altyazılı (salondaki topluluk oyu için mizah).

**Ana cümle:** *"AI knows the past. It can't know the present."*

**Kurgu:** Etkinlik günü Cumartesi. Biri ders çalışmak için Hüsnü'ye "Seminer A boş mudur dayı sence?" diye soruyor. Hüsnü "Bugün Cumartesi olum, ne dolu? Bomboştur orası!" diyor. Oysa Seminer A'da şu an hackathon var. Hüsnü'nün hatası, AI'ın ve takvimin hatasıyla aynı: **dünün verisiyle bugünü tahmin etmek.**

**Konum:** Etkinlik binası, Seminer A. x402 sahnesi için ayrı bir salon gerekmez: Aynı soru akışın sonunda tekrar sorulunca ajan taze raporu önbellekten satın alır. Tanıklar salonu o anda, uygulama içi kamerayla fotoğraflıyor. Bilgisayar kamerası `localhost`'ta https olmadan çalıştığı için telefon gerekmez. Erciyes, kapanışta "sonraki adım" vizyonu.

---

## Senaryo

| Süre | Görüntü | Ses | Ekrandaki yazı |
|---|---|---|---|
| **0:00–0:07** | *(AI klip)* Kahvehanede Hüsnü, çay bardağıyla el sallıyor | **Öğrenci (TR, ekran dışı):** "Seminer A boş mudur dayı sence? Ders çalışacağım." **Hüsnü (TR):** "Bugün Cumartesi olum, ne dolu? Bomboştur orası!" | Altyazı: *"Is Seminar Room A empty? I need to study."* / *"It's Saturday, kid. Who'd be there? Totally empty!"* |
| **0:07–0:10** | **Gerçek görüntü:** Telefonla Seminer A'nın kapısından içeri bakış, salon hackathon ekipleriyle dolu | *(salon uğultusu)* | "Seminar Room A · Saturday · right now" |
| **0:10–0:16** | Ekran kaydı: Genel bir AI sohbet botuna *"Is Seminar Room A at [bina] empty right now?"* soruluyor. **Gerçek cevabı kaydedilir, uydurulmaz.** | **Anlatıcı:** "Ask an AI and you get yesterday's guess." | **AI knows the past. It can't know the present.** |
| **0:16–0:27** | Ekran kaydı (**Ask the agent**): Soru yazılıyor, plan beliriyor: schedule (free) ✓ · Seminar Room A → task on-chain | **Anlatıcı:** "Our agent checks the schedule: no classes on Saturday. That's what Hüsnü thought too. So it asks people who are there, and opens a task on Monad with the budget locked in escrow." | "0.20 USDC locked in escrow" (2 tanık × en fazla 0,10) · "task opened in **[ÖLÇÜLEN] ms**" |
| **0:27–0:36** | Ekran kaydı (**Witness app**, Hacer'in profili): Ödül sayacı her blokta artıyor. 0,04 civarında "Accept" → MetaMask (approve + accept) | **Anlatıcı:** "People nearby see the reward rise every block. To accept, they put down a stake." | "Reward rises every block (0.3 s)" · "Stake: 0.50 USDC" · "✅ confirmed in **[ÖLÇÜLEN] ms**" |
| **0:36–0:43** | Ekran kaydı: Hacer uygulama içi kamerayla Seminer A'yı çekiyor (kamera önizlemesinde dolu salon) → "Submit report" → **AI onaylıyor, ödemesi geliyor** | **Anlatıcı:** "In-app camera only. Location and time are recorded, and only the evidence hash goes on-chain. Approved, and paid in seconds." | "No gallery uploads · GPS + timestamp" · "✅ Approved · paid **[ÖLÇÜLEN]** USDC" |
| **0:43–0:57** | *(AI klip, 2 sn)* Hüsnü sırıtarak telefondan **boş bir sınıfın eski fotoğrafını** yüklüyor → ekran kaydı (Hüsnü'nün profili): 0,05'te kabul, "Upload from gallery", **AI verdict: rejected** kartı | **Hüsnü (TR):** "Boş dedim, boş! Para paradır!" **Anlatıcı:** "Hüsnü sends an old photo of an empty room. The AI rejects it, and the contract slashes his stake." | **❌ Rejected** · "−0.50 USDC stake slashed: 0.25 to the platform, 0.25 to honest witnesses" |
| **0:57–1:07** | Ekran kaydı (Murat'ın profili): Hüsnü'nün boşalan yerine kabul → kamera → onay (hızlı geçiş, ⏩) → **Task closed**, bonuslar, explorer'da işlemler | **Anlatıcı:** "Hüsnü's spot opens up, and Murat takes it. When the task closes, honest witnesses get a share of the cheater's stake. Unused budget goes back to the agent." | "+0.125 bonus each" · explorer linkleri |
| **1:07–1:11** | Ekran kaydı: Ana sayfada cevap ve kaynakları | **Anlatıcı:** "The answer: don't go, it's packed. With proof." | Cevap metni · "Sources: 2 witnesses · on-chain [tx]" |
| **1:11–1:17** | Ekran kaydı: **Aynı soru tekrar soruluyor** → plan: "Seminar Room A (verified 1 min ago) · bought via x402" → cevap anında | **Anlatıcı:** "Another agent asks a minute later. No new task: it buys the verified fact over x402, and the witness gets paid again." | "x402: 0.005 USDC straight to the witness · settled in **[ÖLÇÜLEN] ms**" |
| **1:17–1:24** | Özet kartı (kurguda hazırlanır): Kim kazandı? | **Anlatıcı:** "Witnesses earn, the platform earns, cheating costs money. The contract holds the funds, prices the task and punishes fraud. That's why it lives on Monad: [ÖLÇÜLEN] transactions, under [ÖLÇÜLEN] cents in fees." | Hacer **+[ÖLÇÜLEN]** · Murat **+[ÖLÇÜLEN]** · Platform **+[ÖLÇÜLEN]** · Hüsnü **−0.50** (hesap: aşağıda) |
| **1:24–1:30** | *(AI klip)* Hüsnü boş kahvehanede telefonuna bakıp kollarını kaldırıyor → kapanış kartı | **Hüsnü (TR):** "Monad'dan şikayetçiyim!" | Altyazı: *"I'm filing a complaint against Monad!"* · **Oradaki Adam** · repo · kontrat `0xcec3D2d659FB617AE59C30DfA87BAD9324C52a31` (Monad testnet) · "Next: Erciyes ski season pilot" |

Toplam: 90 saniye. Hüsnü: ~15 sn. Gerçek ürün ve gerçek görüntü: ~75 sn.

---

## Dürüstlük kuralları (kapı: "ana iddia gerçekten çalışıyor")

1. **Mock görünmesin.** Çekim `NEXT_PUBLIC_USE_MOCK=false` ile, gerçek kontrat ve backend'e karşı yapılır. Bir parça mock kalırsa (örneğin AI cevabı `AI_MOCK`), ekranda ve README'de açıkça yazılır.
2. **Bekleme sürelerini kurguda kısaltabilirsin,** ama ekrandaki ölçüm rakamları gerçek kalır. Kısaltılan yere küçük bir "⏩" koy.
3. **"Tanıklar ekip üyelerimiz"** bilgisini kapanış kartına küçük harfle yaz.
4. **Planlayıcı sabit bir plan döndürüyorsa** bunu söyle ("agent plan: scripted for demo").
5. Hüsnü'nün yüklediği "boş sınıf" fotoğrafı stok görsel (Pexels) olabilir: AI'ın reddetmesi gereken şey tam olarak bu. **Hacer ve Murat'ın fotoğrafları stok olamaz,** uygulamanın gerçekten çektiği fotoğraflar olmalı.

---

## Çekim düzeni

- **Üç ayrı Chrome profili:** Hacer, Hüsnü, Murat. Her profilde kendi MetaMask hesabı. Profil değiştirmek MetaMask'te hesap değiştirmekten çok daha temiz görünür.
- **Ekran kaydı:** OBS ya da Windows'ta `Win + Alt + R`. 1080p, tarayıcı yakınlaştırma %125 (yazılar videoda okunsun).
- **Tanık fotoğrafları:** Bilgisayarın kamerasıyla, `http://localhost:3000`'de (https gerekmez). Tarayıcı konum izni de istenecek: **izin ver**, yoksa uygulama fotoğrafı göndermez. 0:07'deki dolu salon görüntüsü telefonla çekilen ayrı bir videodur.
- **Explorer:** Her önemli işlemde explorer sekmesini aç, işlemin göründüğü 1-2 saniyeyi kaydet.

## Çekim sırası (zaman kazandırır)

1. Önce **tek bir tam prova** (kayıt yok). Bir yerde takılırsa düzelt.
2. **Önbellek kontrolü (kayıttan önce):** Seminer A için 15 dakikadan taze onaylı bir rapor varsa ajan görev açmaz, önbellekten satın alır. Ana kayıt, son onaylı Seminer A raporundan **15 dakika sonra** başlamalı (`GET /now/seminer-a` boş dönmeli). x402 sahnesi akışın sonunda aynı soru tekrar sorularak çekilir.
3. Sonra gerçek akış, **baştan sona tek seferde**, her şey kayıttayken. Görev 10 dakikada kapanıyor (deadline). **Sıra kontrat gereği sabit:**
   1. Hacer kabul eder → kamerayla rapor → AI onaylar
   2. Hüsnü kabul eder → galeriden rapor → AI reddeder, teminat yanar, **yeri boşalır**
   3. Murat ancak şimdi kabul edebilir (görev 2 kişilik; önce denerse "kontenjan dolu" hatası alır) → kamerayla rapor → onay → görev kapanır, bonus dağıtılır
4. Genel AI'a sorulan soru ve Hüsnü klipleri ayrı çekilir, kurguda eklenir.
5. Seslendirme en son, kurgu üzerine.

## Ölçümler (videoya yazılacak, uydurma yok)

- [ ] x402 ödemesinin kesinleşme süresi (`/stats` ya da ajan çıktısı)
- [ ] Kabul işleminin "confirmed in … ms" değeri (tanık ekranında yazıyor)
- [ ] Akıştaki toplam işlem sayısı ve toplam gas ücreti (explorer'dan topla, MON → USD o günkü fiyatla)
- [ ] Özet kartı (1:14), kayıttaki gerçek tutarlarla:
  - Tanık net kazancı = kabul anında kilitlenen ödül × 0,9 (komisyon %10) + 0,125 bonus. Teminat (0,50) zaten geri döner, kazanç sayılmaz.
  - Platform = iki tanığın komisyonu + Hüsnü'nün cezasının yarısı (0,25)
  - Hüsnü = −0,50
  - Örnek (mock): Hacer 0,04'te → +0,161 · Murat 0,08'de → +0,197 · Platform +0,262

## Hüsnü için AI video promptları

Üç klipte de aynı karakter tarifini kullan:

> *Character:* A friendly, cartoonish anthropomorphic cockroach, brown, with a thick mustache, a flat cap and a vest, middle-aged and over-confident. Cute and funny, not creepy. Pixar-style 3D animation.

1. **Kahvehane (0:00):** "[character] sits in a traditional Turkish coffeehouse with a tulip-shaped tea glass, waving his hand confidently while talking. Warm light, people playing backgammon in the background."
2. **Sahte fotoğraf (0:43):** "[character] at a table, grinning slyly, uploading a photo from his smartphone, then winks."
3. **Final (1:24):** "[character] alone in an empty coffeehouse, staring at his phone, throwing his arms up in frustration."

Başka bir yapımın karakterine benzetme. Hüsnü bizim karakterimiz. Seslendirmeyi ekipten biri yapsın, Kayseri ağzı topluluk oyunda artı.
