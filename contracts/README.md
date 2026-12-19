# contracts/ (Kişi A)

Foundry projesi. Kontratın ayrıntılı tasarımı: [`../docs/kontrat-tasarimi.md`](../docs/kontrat-tasarimi.md)

## Kurulum

Organizatörlerin önerdiği **Monad Foundry** (Monad'a özel Foundry sürümü). Windows'ta Git Bash veya WSL içinde:

```bash
curl -L https://foundry.category.xyz | bash
# sonra çıktıda yazan kurulum komutunu çalıştır, terminali yeniden aç
forge --version
```

Rehber: docs.monad.xyz → Guides → Deploy a Contract (Monad Foundry)

```bash
cd contracts
forge install foundry-rs/forge-std --no-git   # test kütüphanesi
cp .env.example .env                          # ve doldur
forge build
forge test -vv
```

## Yapılacaklar

- [ ] `test/OradakiAdam.t.sol`: test listesi `docs/kontrat-tasarimi.md` §8'de (sahte bir ERC-20 USDC ile)
- [ ] `script/Deploy.s.sol`: `.env`'den USDC, verifier, treasury ve teminatı okuyup deploy eden script
- [ ] Testnet deploy, ardından explorer'da verify
- [ ] Kontrat adresini kök `README.md`'ye ve `docs/arayuz.md`'ye yaz
- [ ] ABI'yi `docs/abi/OradakiAdam.json` olarak dışa aktar (web ve backend buradan okuyacak):
      `jq .abi out/OradakiAdam.sol/OradakiAdam.json > ../docs/abi/OradakiAdam.json`

## Deploy

```bash
source .env
forge create src/OradakiAdam.sol:OradakiAdam \
  --rpc-url $MONAD_TESTNET_RPC --private-key $DEPLOYER_PK --broadcast \
  --constructor-args $USDC_ADDRESS $VERIFIER_ADDRESS $TREASURY_ADDRESS $WITNESS_STAKE
```

Monad notları:
- Gas, kullanılan miktara göre değil **gas limitine** göre kesilir. Gas limitini makul tut.
- Cüzdanda biraz fazla MON bulundur (reserve balance kuralı).
