#!/usr/bin/env bash
# 4 yeni TEST cuzdani olusturur: deployer, agent, verifier, treasury.
# Ozel anahtarlar dogrudan .env dosyalarina yazilir; ekrana sadece adresler basilir.
# Anahtarlar terminale, sohbete ya da komut satirina dusmez.
#
#   cd contracts && bash script/cuzdan-olustur.sh
#
# Yazdigi dosyalar (ikisi de .gitignore'da):
#   contracts/.env : DEPLOYER_PK, TREASURY_PK, VERIFIER_ADDRESS, TREASURY_ADDRESS, USDC_ADDRESS, RPC
#   backend/.env   : AGENT_PK, VERIFIER_PK, TREASURY_ADDRESS, USDC_ADDRESS, RPC,
#                    bos HACER/HUSNU/MURAT_ADDRESS satirlari (tanik cuzdanlari MetaMask'te olusturulur)
# Mevcut bir .env'de anahtar varsa hicbir sey degistirmeden durur.
set -euo pipefail

cd "$(dirname "$0")/.."            # contracts/
C_ENV=".env"
B_ENV="../backend/.env"

RPC="https://testnet-rpc.monad.xyz"                      # docs.monad.xyz deploy rehberi
USDC="0x534b2f3a21130d7a60830c2df862319e593943a3"        # docs.monad.xyz x402 rehberi, zincirde dogrulandi

for f in "$C_ENV" "$B_ENV"; do
  if [ -f "$f" ] && grep -qE '^[A-Z0-9_]*_PK=.+' "$f"; then
    echo "HATA: $f icinde zaten bir ozel anahtar var. Uzerine yazmiyorum." >&2
    exit 1
  fi
done
[ -f "$C_ENV" ] || cp .env.example "$C_ENV"
[ -f "$B_ENV" ] || cp ../backend/.env.example "$B_ENV"

# Yeni anahtar cifti uret; "adres anahtar" satiri dondurur (ekrana degil, degiskene)
new_wallet() {
  cast wallet new --eoa --json | node -e '
    let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
      let j = JSON.parse(s); if (j && j.data !== undefined) j = j.data; if (Array.isArray(j)) j = j[0];
      const a = j.address, k = j.private_key || j.privateKey;
      if (!a || !k) { console.error("cast cikti bicimi beklenmedik"); process.exit(1); }
      process.stdout.write(a.toLowerCase() + " " + k + "\n");
    });'
}

# KEY=deger satirini dosyada degistirir, yoksa ekler (deger ekrana basilmaz)
set_var() {
  local file="$1" key="$2" val="$3"
  node -e '
    const fs = require("fs"); const [file, key, val] = process.argv.slice(1);
    let t = fs.readFileSync(file, "utf8"); const re = new RegExp("^" + key + "=.*$", "m");
    t = re.test(t) ? t.replace(re, key + "=" + val) : t.replace(/\n?$/, "\n") + key + "=" + val + "\n";
    fs.writeFileSync(file, t);' "$file" "$key" "$val"
}

declare -A ADDR
for role in DEPLOYER AGENT VERIFIER TREASURY; do
  read -r a k < <(new_wallet)
  ADDR[$role]="$a"
  case "$role" in
    DEPLOYER|TREASURY) set_var "$C_ENV" "${role}_PK" "$k" ;;   # kontrat tarafi
    AGENT|VERIFIER)    set_var "$B_ENV" "${role}_PK" "$k" ;;   # backend imzalar
  esac
  unset k
done

# contracts/.env
set_var "$C_ENV" MONAD_TESTNET_RPC "$RPC"
set_var "$C_ENV" USDC_ADDRESS "$USDC"
set_var "$C_ENV" VERIFIER_ADDRESS "${ADDR[VERIFIER]}"
set_var "$C_ENV" TREASURY_ADDRESS "${ADDR[TREASURY]}"

# backend/.env
set_var "$B_ENV" MONAD_TESTNET_RPC "$RPC"
set_var "$B_ENV" USDC_ADDRESS "$USDC"
set_var "$B_ENV" TREASURY_ADDRESS "${ADDR[TREASURY]}"
for w in HACER HUSNU MURAT; do
  grep -qE "^${w}_ADDRESS=" "$B_ENV" || set_var "$B_ENV" "${w}_ADDRESS" ""
done

echo "Olusturulan test cuzdanlari (sadece adresler):"
for role in DEPLOYER AGENT VERIFIER TREASURY; do
  printf '  %-9s %s\n' "$role" "${ADDR[$role]}"
done
echo "Tanik adreslerini (Hacer, Husnu, Murat) backend/.env'deki *_ADDRESS satirlarina yazin."
