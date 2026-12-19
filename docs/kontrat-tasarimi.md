# Oradaki Adam: Kontrat Tasarımı (v2: doğrulama piyasası)

Kontrat kodu: `contracts/src/OradakiAdam.sol`. solc 0.8.24 ile hatasız derleniyor. **Henüz test yazılmadı ve deploy edilmedi.**

---

## 1. v1'den farkı

| | v1 | v2 |
|---|---|---|
| Ödül | Sabit | **Her blokta artıyor** (ters Hollanda müzayedesi). Tanık kabul ettiği andaki ödülü kilitliyor. |
| Tanığın riski | Yok | **Teminat** yatırıyor. Sahte rapor ya da gelmeme durumunda teminat **yanıyor** (slashing). |
| Yanan teminat | — | Yarısı platform kasasına, yarısı aynı görevin **dürüst tanıklarına**. |
| Platform | Bir şey kazanmıyor | Her ödülden **%10 komisyon** (`FEE_BPS = 1000`). |
| Takılan para | Sadece iade | Gelmeyen tanığa ceza (`slashNoShow`), doğrulayıcı karar vermezse teminat iadesi (`reclaimUnverified`). |

Doğrulanan bilginin sonraki satışları hâlâ **zincir dışında x402 ile** yapılıyor. Komisyon orada backend'de uygulanıyor. Kontrat ilk saha görevini ve tanıkların dürüstlüğünü yönetiyor.

---

## 2. Bir görevin hayatı

```
Ajan            createTask      -> tavan × tanık sayısı kadar bütçe kilitlenir, ödül sayacı başlar
Tanık           acceptTask      -> o anki ödül kilitlenir + teminat yatırılır
Tanık           submitReport    -> fotoğraf/metin/GPS/zaman hash'i zincire
Doğrulayıcı (AI) verifyReport
   onay  -> tanığa: ödül - %10 + teminatı geri | platforma: %10 | itibar +1
   ret   -> teminat yanar: %50 platform, %50 dürüst tanıklara | itibar -1 | yer başka tanığa açılır
Kontenjan dolunca -> görev kapanır, kullanılmayan bütçe ajana döner, bonus havuzu dağıtılır
Süre dolunca    -> refund (ajan), slashNoShow (gelmeyen tanık), reclaimUnverified (karar verilmezse tanık)
```

---

## 3. Fonksiyonlar

| Fonksiyon | Kim | Ne yapar |
|---|---|---|
| `createTask(locationId, soru, başlangıçÖdülü, blokBaşıArtış, tavan, tanıkSayısı, süre)` | AI ajanı | Görev açar, `tavan × tanıkSayısı` kadar USDC kilitler |
| `currentReward(taskId)` | Herkes (okuma) | O anki ödül: `başlangıç + artış × geçen blok`, tavanda durur |
| `acceptTask(taskId)` | Tanık | Ödülü kilitler, teminatı yatırır. Kontenjan sınırlı. Aynı kişi aynı görevi bir kez alabilir. |
| `submitReport(taskId, hash)` | Tanık | Rapor hash'ini zincire yazar |
| `verifyReport(taskId, tanık, onay)` | AI doğrulayıcı | Onayda ödeme ve komisyon, retde ceza |
| `slashNoShow(taskId, tanık)` | Herkes | Süre doldu, tanık kabul edip rapor göndermediyse teminatı yakar |
| `reclaimUnverified(taskId)` | Tanık | Süre + 1 saat geçti ve doğrulayıcı karar vermediyse teminatını geri alır |
| `refund(taskId)` | Ajan | Süre doldu, kontenjan dolmadıysa kullanılmayan bütçeyi geri alır |
| `getTask`, `reputationOf`, `approvedWitnessesOf` | Herkes (okuma) | Arayüz için okuma fonksiyonları |
| `setVerifier`, `setTreasury`, `setWitnessStake` | Sahip | Ayarlar |

---

## 4. Önemli tasarım kararları

- **Önce durum, sonra para.** Her fonksiyon durumu güncelledikten sonra transfer yapıyor (kontrol → güncelle → transfer). Yeniden giriş (reentrancy) saldırılarına karşı standart önlem.
- **Para muhasebesi:** `escrow` görevin kontrattaki toplam bütçesi, `reserved` kabul etmiş tanıklara ayrılan ödüller. Görev kapanırken `escrow - reserved` kadar para ajana geri dönüyor. Teminatlar ve bonus havuzu bunlardan ayrı tutuluyor.
- **Ret edilen tanığın yeri boşalıyor.** Hüsnü reddedilince kontenjan yeniden açılıyor ve başka bir tanık, o an daha yüksek olan ödülle görevi alabiliyor. Reddedilen kişi aynı görevi tekrar alamıyor.
- **Monad'a uygun depolama:** Raporlar `reports[görev][tanık]` şeklinde tutuluyor. Farklı görevlerin işlemleri aynı depolama alanına yazmadığı için paralel işlenebiliyor.
- **Büyük struct için otomatik getter yok.** `tasks` internal. Okumak için `getTask` kullanılıyor (solc'nin "stack too deep" hatasını önlemek için).

---

## 5. Demo değerleri (USDC 6 ondalıklı)

| Parametre | Değer | Ham değer |
|---|---|---|
| Başlangıç ödülü | 0,02 USDC | `20000` |
| Blok başı artış | 0,0005 USDC | `500` (~300 ms bloklarla yaklaşık 1 dakikada tavana ulaşır) |
| Tavan | 0,10 USDC | `100000` |
| Tanık sayısı | 2 | `2` |
| Süre | 10 dk | `600` |
| Tanık teminatı | 0,50 USDC | `500000` (constructor) |
| Önbellek satışı (x402, kontrat dışı) | 0,005 USDC | `5000`, %10'u platforma |

---

## 6. Demo senaryosu (kontrat açısından)

1. Ajan görev açıyor. 0,20 USDC kilitleniyor, ödül 0,02'den yükselmeye başlıyor.
2. **Hacer Hanım** ödül 0,04 iken kabul ediyor ve 0,50 teminat yatırıyor.
3. **Hüsnü** ödül 0,05 iken kabul ediyor ve teminat yatırıyor. Kontenjan doldu.
4. İkisi de rapor gönderiyor.
5. AI Hacer'i onaylıyor: Hacer 0,036 ödül + 0,50 teminatını alıyor, platform 0,004 komisyon alıyor.
6. AI Hüsnü'yü reddediyor: 0,50 teminatı yanıyor. 0,25 platforma, 0,25 bonus havuzuna gidiyor. Yer yeniden açılıyor.
7. Ödül artmaya devam ediyor. **İkinci tanık** 0,08'de kabul ediyor, rapor gönderiyor, onaylanıyor.
8. Görev kapanıyor:
   - Kullanılmayan bütçe ajana dönüyor.
   - 0,25'lik bonus havuzu iki dürüst tanığa bölünüyor (kişi başı 0,125).

---

## 7. Deploy

```bash
forge create src/OradakiAdam.sol:OradakiAdam \
  --rpc-url $MONAD_TESTNET_RPC --private-key $DEPLOYER_PK --broadcast \
  --constructor-args <USDC_ADRESI> <VERIFIER_ADRESI> <TREASURY_ADRESI> 500000
```

- **Ağ:** Monad testnet, chain ID `10143`.
- **Testnet USDC:** Adresi Monad'ın x402 rehberinden doğrula.
- **Özel anahtarı komuta yazma**, ortam değişkeninden oku.
- **Monad farkları:**
  - Gas, kullanılan miktara göre değil limite göre kesiliyor. Gas limitini makul tut.
  - Cüzdanlarda biraz fazla MON bulundur (reserve balance kuralı).
- **Explorer'da verify et.**
- **Tanıklar `acceptTask`'tan önce, ajan `createTask`'tan önce `approve` çağırmalı.**

## 8. Test edilmesi gerekenler (Foundry)

- [ ] Ödülün bloklarla artması ve tavanda durması
- [ ] Onay: ödeme, komisyon, teminat iadesi ve kontenjan dolunca kapanış/iade
- [ ] Ret: teminatın yanması, yarı yarıya bölünmesi, yerin yeniden açılması, aynı kişinin tekrar alamaması
- [ ] Bonus havuzunun kapanışta dürüst tanıklara bölünmesi
- [ ] Süre dolunca `refund`, `slashNoShow`, `reclaimUnverified`
- [ ] Muhasebe: bütün akışların sonunda kontratta ödenmemiş para kalmaması

## 9. Bilinçli eksikler ve jüriye cevaplar

| Eksik | Cevap |
|---|---|
| Doğrulayıcı tek adres | "MVP'de AI doğrulama servisimiz. Sonraki adım birden fazla bağımsız doğrulayıcı ve itiraz süresi." |
| GPS sahteciliği | "Tek katmana güvenmiyoruz: AI görsel kontrol, iki bağımsız tanık ve teminat. Sahtekarlık imkansız değil, kârsız." |
| Fotoğraf zincir dışında | "Gizlilik ve maliyet için. Hash, sonradan değiştirilmediğini kanıtlıyor." |
