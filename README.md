# BeenThere

**AI knows the past. We know the present.** · AI geçmişi bilir. Şimdiyi bilemez.

*(Proje adı hackathon sırasında "Oradaki Adam"dan BeenThere'e değişti; kontrat ve kod içi adlar `OradakiAdam` olarak kaldı.)*

BeenThere, fiziksel dünyanın "şu an" bilgisi için Monad üzerinde çalışan bir doğrulama piyasası.

- AI ajanları canlı bilgi satın alıyor ("Erciyes yolu şu an buzlu mu?").
- Yakındaki tanıklar **teminat** yatırıp görevi kabul ediyor ve uygulama içi kamerayla fotoğraflı rapor gönderiyor.
- Görev ödülü **her blokta (~300 ms) artıyor**, ilk kabul eden tanık o anki ödülü kilitliyor (ters Hollanda müzayedesi).
- AI raporu doğruluyor. Dürüst tanık ödülünü ve teminatını alıyor, **sahte raporun teminatı yanıyor**.
- Platform her işlemden **%10 komisyon** alıyor.
- Doğrulanan bilgi 15 dakika boyunca diğer ajanlara **x402** ile satılıyor, para her satışta tanıklara gidiyor.

Monad Blitz Kayseri v2 hackathon projesi (19 Aralık 2026).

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
