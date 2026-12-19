# CLAUDE.md: Oradaki Adam (Monad Blitz Kayseri v2)

Bu repoda iki kişi, iki ayrı Claude Code oturumuyla paralel çalışıyor. Her oturum işe başlamadan önce `README.md` ve `docs/arayuz.md` dosyalarını okumalı.

## Sahiplik (çakışmayı önlemek için)

- Kişi A: `contracts/` ve `backend/`
- Kişi B: `web/`
- `docs/arayuz.md` ortak sözleşmedir. Bir endpoint, JSON şekli veya event değişecekse önce bu dosya güncellenir, sonra diğer kişiye haber verilir. Kendi klasörün dışındaki dosyaları değiştirme.

## Kurallar

- **Gizli bilgi yok:** Özel anahtar, API anahtarı veya `.env` asla commit'lenmez. Değerler `.env` dosyalarından okunur, komut satırına yazılmaz. Repo public.
- **Küçük ve sık commit:** Jüri commit geçmişine bakıyor, iş etkinlikte yapılmış görünmeli. Her anlamlı adım ayrı commit. Push'tan önce `git pull --rebase`.
- **Tutarlar tam sayı:** USDC 6 ondalık, `bigint`/string olarak taşınır. Float yok.
- **Dürüst demo:** Videoda gösterilen her şey gerçekten çalışmalı. Mock'lanan bir şey varsa videoda ve README'de söylenir.

## Monad notları

- Testnet chain ID 10143, x402 ağı `eip155:10143`, facilitator `https://x402-facilitator.molandak.org`, rehber https://docs.monad.xyz/guides/x402-guide
- Araçlar: Monad Foundry, viem 2.40+ (Monad testnet desteği yerleşik)
- Gas, kullanılan miktara göre değil gas limitine göre kesilir.
- `eth_sendRawTransactionSync` işlem makbuzunu senkron döner: kesinleşme süresini ölçmek için kullanılabilir.

## Teslim

- blitz.devnads.com, **dondurma 16:30**
- En fazla 90 saniyelik, çalışan projenin ekran kaydı
- Puanlama: Execution %24, On-chain gereklilik %20, Topluluk oyu %20, Problem ve vaat %16, Özgünlük %12, Sunum %8
