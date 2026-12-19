# web/ (Kişi B)

Next.js arayüz. Backend ile konuşma şekli [`../docs/arayuz.md`](../docs/arayuz.md) dosyasında. Backend hazır olana kadar `NEXT_PUBLIC_USE_MOCK=true` ile oradaki örnek JSON'larla çalış.

## Ekranlar

1. **Kullanıcı:** Soru sorar, ajanın planını görür (önbellekten alındı / görev açıldı), kanıtlı cevabı ve tx linklerini görür.
2. **Tanık:** Yakındaki açık görevler. **Her blokta artan ödül sayacı**, teminatlı "Kabul et" butonu, uygulama içi kamera (galeriden yükleme yok), rapor gönderme, "+0,05 USDC kazandın" bildirimi.
3. **Doğrulama kartı:** Onay/ret, güven puanı, sebepler. Hüsnü'nün reddi ve teminatının yanması burada görünür.
4. **Önbellek paneli (vakit kalırsa):** 20 ajanın x402 ile paralel satın alımı, ölçülen süre ve ücret.

## Yapılacaklar

- [ ] Next.js iskeleti (TypeScript, App Router)
- [ ] Mock veriyle 3 ana ekran
- [ ] Ödül sayacı: `currentReward = start + step × (güncel blok − startBlock)`, tavanda durur
- [ ] Cüzdan bağlantısı (Monad testnet) ve `approve`, `acceptTask`, `submitReport` çağrıları
- [ ] Mock'tan gerçek backend'e geçiş
