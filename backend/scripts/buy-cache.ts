// Agent cuzdaniyla bir konumdaki en taze onayli raporu x402 ile satin alir ve sureyi olcer.
//   npx tsx scripts/buy-cache.ts [locationSlug]      (backend calisiyor olmali)
import { buyCache } from "../src/buyer";
import { cfg } from "../src/config";

const slug = process.argv[2] ?? "erciyes-otopark";
const base = cfg.publicUrl;

const list = (await (await fetch(`${base}/now/${slug}`)).json()) as { witnessName: string; url: string; price: string }[];
console.log(`vitrin /now/${slug}:`, list);
if (!list.length) {
  console.log("satilik taze rapor yok");
  process.exit(0);
}
const unpaid = await fetch(base + list[0].url);
const req = unpaid.headers.get("PAYMENT-REQUIRED");
console.log("odemesiz istek:", unpaid.status);
if (req) {
  const accepts = JSON.parse(Buffer.from(req, "base64").toString()).accepts[0];
  console.log("  istenen:", { network: accepts.network, amount: accepts.amount, asset: accepts.asset, payTo: accepts.payTo });
}
try {
  const p = await buyCache(base + list[0].url);
  console.log(`satin alindi: ${p.finalityMs} ms, tx ${p.paymentTxHash}`);
  console.log(`  https://testnet.monadvision.com/tx/${p.paymentTxHash}`);
  console.log(p.data);
} catch (e) {
  console.log("alim:", (e as Error).message);
}
process.exit(0);
