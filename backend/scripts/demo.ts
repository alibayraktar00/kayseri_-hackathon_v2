// Uctan uca demo senaryosu (testnet ya da anvil). Her adimin tx hash'ini ve explorer linkini basar.
//
//   1) Ajan gorev acar (Erciyes otoparki, 2 tanik)
//   2) Hacer kabul eder, uygulama ici kamerayla rapor gonderir -> AI onaylar -> odeme
//   3) Husnu kabul eder, GALERIDEN gunesli foto -> AI reddeder -> teminati yanar (slash)
//   4) Murat kabul eder, rapor gonderir -> onay -> gorev kapanir, bonus dagitilir
//   5) Ajan, onaylanan bir raporu x402 ile tanigindan satin alir (onbellek satisi)
//
// Calistirma (backend AYRI bir terminalde calisiyor olmali, ayni .env ile):
//   npx tsx scripts/demo.ts                      testnet (.env)
//   ENV_FILE=.env.anvil npx tsx scripts/demo.ts  yerel anvil
//
// Tanik adimlari: .env'de HACER_PK / HUSNU_PK / MURAT_PK varsa script kendisi yapar.
// Yoksa (MetaMask cuzdanlari) ekrana ne yapilacagini yazar ve tanigin web'den yapmasini bekler.
// Gercek fotograf icin: DEMO_PHOTO_HACER, DEMO_PHOTO_HUSNU, DEMO_PHOTO_MURAT (dosya yolu).
// Gercek modelle 1x1 test fotografi reddedilir; AI_MOCK=true ya da gercek fotograf kullan.
import { readFileSync } from "node:fs";
import type { Hex } from "viem";
import { buyCache } from "../src/buyer";
import { chain, createTaskOnChain, explorerTx } from "../src/chain";
import { cfg } from "../src/config";
import { bySlug } from "../src/locations";
import { API, asWitness, waitFor } from "./witness-lib";

const loc = bySlug("erciyes-otopark")!;
const usdc = (x: bigint | string) => {
  const v = BigInt(x);
  return `${v / 1_000_000n},${(v % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0")} USDC`;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rows: { step: string; hash: string; extra?: string }[] = [];
function log(step: string, hash: string | null | undefined, extra?: string) {
  if (!hash) return console.log(`   ${step}: (tx yok) ${extra ?? ""}`);
  rows.push({ step, hash, extra });
  console.log(`   ${step}: ${hash}${extra ? `  ${extra}` : ""}\n     ${explorerTx(hash)}`);
}

interface ReportJson {
  witness: string; witnessName: string; status: string; lockedReward: string; contentHash: string | null;
  verification?: { approved: boolean; reasons: string[]; model: string; txHash: string };
  payout?: { paidToWitness: string; fee: string; txHash: string };
  slash?: { toTreasury: string; toHonestWitnesses: string; txHash: string };
  bonus?: { amount: string; txHash: string };
}
const getTask = async (id: number) =>
  (await (await fetch(`${API}/tasks/${id}`)).json()) as { closed: boolean; approvedCount: number; currentReward: string; reports: ReportJson[] };
const reportOf = async (id: number, addr: string) => (await getTask(id)).reports.find((r) => r.witness === addr.toLowerCase());

type Who = "HACER" | "HUSNU" | "MURAT";
const NAMES: Record<Who, string> = { HACER: "Hacer", HUSNU: "Hüsnü", MURAT: "Murat" };

async function witnessStep(who: Who, taskId: number, source: "in-app-camera" | "gallery", note: string) {
  const addr = (process.env[`${who}_ADDRESS`] ?? "").toLowerCase();
  const pk = process.env[`${who}_PK`] as Hex | undefined;
  const photoPath = process.env[`DEMO_PHOTO_${who}`];
  const photo = photoPath ? readFileSync(photoPath) : undefined;
  if (pk) {
    const w = await asWitness(pk);
    const before = await getTask(taskId);
    log(`${NAMES[who]} acceptTask`, await w.accept(taskId), `(odul o an ~${usdc(before.currentReward)})`);
    const r = await w.report(taskId, source, loc.lat, loc.lng, photo, note);
    log(`${NAMES[who]} submitReport`, r.txHash, `kaynak=${source}`);
    return w.addr;
  }
  if (!addr) throw new Error(`${who}_ADDRESS .env'de yok`);
  console.log(`   >>> ${NAMES[who]} (${addr}) web'den: gorev ${taskId}'i KABUL etsin ve ${source === "gallery" ? "GALERIDEN" : "uygulama ici KAMERAYLA"} rapor gondersin. Bekleniyor...`);
  await waitFor(`${NAMES[who]} raporu`, async () => {
    const r = await reportOf(taskId, addr);
    return r && r.status !== "accepted" ? r : undefined;
  }, 15 * 60_000);
  console.log(`   ${NAMES[who]} raporu zincirde (acceptTask / submitReport tarayicidan gitti)`);
  return addr;
}

async function decision(taskId: number, addr: string, name: string): Promise<ReportJson> {
  const r = await waitFor(`${name} karari`, async () => {
    const x = await reportOf(taskId, addr);
    return x && (x.status === "approved" || x.status === "rejected") && (x.payout || x.slash) ? x : undefined;
  }, 120_000);
  console.log(`   AI karari: ${r.status.toUpperCase()} (${r.verification?.model}) - ${r.verification?.reasons.join(" | ")}`);
  log(`${name} verifyReport`, r.verification?.txHash);
  if (r.payout) console.log(`     tanika ${usdc(r.payout.paidToWitness)} (teminat iadesi dahil), platform komisyonu ${usdc(r.payout.fee)}`);
  if (r.slash) console.log(`     teminat yandi: ${usdc(r.slash.toTreasury)} hazineye, ${usdc(r.slash.toHonestWitnesses)} durust taniklara`);
  return r;
}

async function main() {
  const health = await (await fetch(`${API}/health`)).json().catch(() => null);
  if (!health?.ok) throw new Error(`backend calismiyor: ${API}/health`);
  console.log(`Zincir ${chain.id}, kontrat ${cfg.contractAddress}, AI ${health.aiProvider}${health.aiMock ? " (AI_MOCK)" : ""}\n`);

  console.log("1) Ajan gorev aciyor");
  const t = cfg.task;
  const { taskId, tx, approveTx } = await createTaskOnChain({
    locationId: loc.locationId, question: "Erciyes otoparkı şu an ne kadar dolu?",
    startReward: t.startReward, rewardStepPerBlock: t.rewardStepPerBlock, maxReward: t.maxReward,
    witnessesNeeded: 2, durationSeconds: t.durationSeconds,
  });
  if (approveTx) log("USDC approve (butce)", approveTx.hash, `${approveTx.finalityMs} ms`);
  log(`createTask #${taskId}`, tx.hash, `${tx.finalityMs} ms, butce ${usdc(t.maxReward * 2n)} kilitlendi`);
  await waitFor("gorev indekslendi", async () => ((await fetch(`${API}/tasks/${taskId}`)).ok ? true : undefined));

  console.log("\n2) Hacer: uygulama ici kamera, gorev konumunda");
  await sleep(3000); // odul birkac blok artsin
  const hacer = await witnessStep("HACER", taskId, "in-app-camera", "Otopark dolu sayılır, girişte kuyruk var");
  await decision(taskId, hacer, "Hacer");

  console.log("\n3) Hüsnü: galeriden güneşli fotoğraf");
  const husnu = await witnessStep("HUSNU", taskId, "gallery", "Otopark bomboş, hava güneşli");
  await decision(taskId, husnu, "Hüsnü");

  console.log("\n4) Murat: uygulama ici kamera");
  await sleep(3000);
  const murat = await witnessStep("MURAT", taskId, "in-app-camera", "Otoparkın büyük kısmı dolu");
  await decision(taskId, murat, "Murat");
  const closed = await waitFor("gorev kapandi + bonus", async () => {
    const x = await getTask(taskId);
    return x.closed && x.reports.some((r) => r.bonus) ? x : undefined;
  }, 60_000).catch(() => undefined);
  if (closed) {
    for (const r of closed.reports.filter((r) => r.bonus)) log(`${r.witnessName} bonus`, r.bonus!.txHash, usdc(r.bonus!.amount));
  } else {
    console.log("   gorev kapanmadi ya da bonus yok (yeterli onay yoksa normal)");
  }

  console.log("\n5) x402: ajan onbellekten Hacer'in raporunu satin aliyor");
  try {
    const list = (await (await fetch(`${API}/now/${loc.slug}`)).json()) as { witnessName: string; url: string; price: string }[];
    const pick = list.find((x) => x.url.endsWith(hacer)) ?? list[0];
    if (!pick) throw new Error("vitrinde satilik rapor yok");
    const p = await buyCache<{ summary: string }>(API + pick.url);
    log(`x402 odeme -> ${pick.witnessName}`, p.paymentTxHash, `${usdc(p.price)}, ${p.finalityMs} ms`);
    console.log(`     satin alinan: "${p.data.summary}"`);
  } catch (e) {
    console.log(`   x402 alimi yapilamadi: ${(e as Error).message}`);
  }

  console.log("\nOZET");
  for (const r of rows) console.log(`  ${r.step.padEnd(28)} ${explorerTx(r.hash)}`);
  const s = await (await fetch(`${API}/stats`)).json();
  console.log(`\n/stats: ${s.payments.count} olculen islem, ort. ${s.payments.avgFinalityMs} ms, toplam ucret ${s.payments.totalFeeMon} MON, x402 ${s.x402.count}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("\nDEMO DURDU:", (e as Error).message);
    process.exit(1);
  },
);
