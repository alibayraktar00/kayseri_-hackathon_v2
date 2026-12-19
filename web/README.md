# web/ (Kişi B)

Next.js arayüz. Backend ile konuşma şekli [`../docs/arayuz.md`](../docs/arayuz.md) dosyasında. Backend hazır olana kadar `NEXT_PUBLIC_USE_MOCK=true` ile oradaki örnek JSON'larla çalış.

## Ekranlar

1. **Kullanıcı:** Soru sorar, ajanın planını görür (önbellekten alındı / görev açıldı), kanıtlı cevabı ve tx linklerini görür.
2. **Tanık:** Yakındaki açık görevler. **Her blokta artan ödül sayacı**, teminatlı "Kabul et" butonu, uygulama içi kamera (galeriden yükleme yok), rapor gönderme, "+0,05 USDC kazandın" bildirimi.
3. **Doğrulama kartı:** Onay/ret, güven puanı, sebepler. Hüsnü'nün reddi ve teminatının yanması burada görünür.
4. **Önbellek paneli (vakit kalırsa):** 20 ajanın x402 ile paralel satın alımı, ölçülen süre ve ücret.

## Çalıştırma

```bash
cd web
npm install
cp .env.example .env.local   # mock için olduğu gibi bırakılabilir
npm run dev                  # http://localhost:3000
```

## Gerçek moda (testnet) geçiş

`.env.local` içinde:

```
NEXT_PUBLIC_USE_MOCK=false
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...   # Kişi A'nın deploy ettiği adres
NEXT_PUBLIC_USDC_ADDRESS=0x...       # Monad testnet USDC
NEXT_PUBLIC_MONAD_RPC=               # boş bırakılırsa https://testnet-rpc.monad.xyz
```

Tanık tarayıcıda bir EVM cüzdanı (MetaMask vb.) kullanır. "Connect wallet" cüzdanı Monad testnet'e geçirir, ağ cüzdanda yoksa ekler. Tanık cüzdanında teminat için USDC ve gas için biraz MON bulunmalı.

- Kabul: gerekirse `USDC.approve(kontrat, witnessStake)`, ardından `acceptTask(taskId)`
- Rapor: `POST /reports` (fotoğraf, contentHash döner), ardından `submitReport(taskId, contentHash)`
- Her işlem önce simüle edilir (revert sebebi cüzdan açılmadan görünür) ve gönderimden makbuza kadar geçen süre ekranda gösterilir.

Kodda yeri: `lib/wallet.ts` (cüzdan ve işlemler), `lib/abi.ts` (kontrattan elle çıkarılmış ABI: `docs/abi/OradakiAdam.json` gelince karşılaştırılmalı), `lib/chain.ts` (okuma bağlantısı).

## Yapılacaklar

- [x] Next.js iskeleti (TypeScript, App Router)
- [x] Mock veriyle 3 ana ekran
- [x] Ödül sayacı: `currentReward = start + step × (güncel blok − startBlock)`, tavanda durur
- [x] Cüzdan bağlantısı (Monad testnet) ve `approve`, `acceptTask`, `submitReport` çağrıları (testnet'te henüz denenmedi)
- [ ] Gerçek kontrat ve backend ile uçtan uca deneme
- [ ] Telefonda kamera için https (ör. `next dev --experimental-https`)
