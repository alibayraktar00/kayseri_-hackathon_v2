// Uctan uca demo senaryosu (testnet ya da anvil), videodaki akis. Her adimin tx hash'ini ve explorer linkini basar.
//
//   0) Hazirlik: Seminer B icin gorev acilir, Hacer fotograflar -> onay. (Ajanin x402 ile satin alacagi taze rapor.)
//   1) Kullanici ajana sorar: "I want to study. Is Seminar Room A empty right now?"
//      Plan: takvim (ucretsiz) -> Seminer B (x402 onbellek, odeme Hacer'e) -> Seminer A (zincirde gorev)
//   2) Hacer Seminer A'yi uygulama ici kamerayla ceker -> AI onaylar -> odeme
//   3) Husnu GALERIDEN eski bos sinif fotografi -> AI reddeder -> teminati yanar (slash)
//   4) Murat ceker -> onay -> gorev kapanir, bonus dagitilir
//   5) Ajan cevabi kaynaklariyla yazar
//
// Calistirma (backend AYRI bir terminalde calisiyor olmali, ayni .env ile):
//   npx tsx scripts/demo.ts                      testnet (.env)
//   ENV_FILE=.env.anvil npx tsx scripts/demo.ts  yerel anvil
//   SKIP_PREP=1 ...                              Seminer B'de zaten taze rapor varsa hazirligi atla
//
// Tanik adimlari: .env'de HACER_PK / HUSNU_PK / MURAT_PK varsa script kendisi yapar.
// Yoksa (MetaMask cuzdanlari) ekrana ne yapilacagini yazar ve tanigin web'den yapmasini bekler.
// Gercek fotograf icin: DEMO_PHOTO_HACER, DEMO_PHOTO_HUSNU, DEMO_PHOTO_MURAT (dosya yolu).
// Gercek modelle 1x1 test fotografi reddedilir; AI_MOCK=true ya da gercek fotograf kullan.
import { readFileSync } from "node:fs";
import type { Hex } from "viem";
import { chain, createTaskOnChain, explorerTx } from "../src/chain";
import { cfg } from "../src/config";
import { bySlug, type Location } from "../src/locations";
import { API, asWitness, waitFor } from "./witness-lib";

const ROOM_A = bySlug("seminer-a")!;
const ROOM_B = bySlug("seminer-b")!;
const QUESTION = "I want to study. Is Seminar Room A empty right now?";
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

async function witnessStep(who: Who, room: Location, taskId: number, source: "in-app-camera" | "gallery", note: string) {
  const addr = (process.env[`${who}_ADDRESS`] ?? "").toLowerCase();
  const pk = process.env[`${who}_PK`] as Hex | undefined;
  const photoPath = process.env[`DEMO_PHOTO_${who}`];
  const photo = photoPath ? readFileSync(photoPath) : undefined;
  if (pk) {
    const w = await asWitness(pk);
    const before = await getTask(taskId);
    log(`${NAMES[who]} acceptTask #${taskId}`, await w.accept(taskId), `(reward then ~${usdc(before.currentReward)})`);
    const r = await w.report(taskId, source, room.lat, room.lng, photo, note);
    log(`${NAMES[who]} submitReport #${taskId}`, r.txHash, `source=${source}`);
    return w.addr;
  }
  if (!addr) throw new Error(`${who}_ADDRESS .env'de yok`);
  console.log(`   >>> ${NAMES[who]} (${addr}) web'den: gorev #${taskId} (${room.label}) KABUL etsin ve ${source === "gallery" ? "GALERIDEN" : "uygulama ici KAMERAYLA"} rapor gondersin. Bekleniyor...`);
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
  console.log(`   AI verdict: ${r.status.toUpperCase()} (${r.verification?.model}) - ${r.verification?.reasons.join(" | ")}`);
  log(`${name} verifyReport #${taskId}`, r.verification?.txHash);
  if (r.payout) console.log(`     witness got ${usdc(r.payout.paidToWitness)} (incl. stake refund), platform fee ${usdc(r.payout.fee)}`);
  if (r.slash) console.log(`     stake slashed: ${usdc(r.slash.toTreasury)} to treasury, ${usdc(r.slash.toHonestWitnesses)} to honest witnesses`);
  return r;
}

interface AskJson {
  askId: string;
  plan: { topic: string; decision: string; locationSlug?: string; status: string; result?: string; note?: string; error?: string; taskId?: number;
    createTxHash?: string; paymentTxHash?: string; price?: string; finalityMs?: number }[];
  answer: { text: string; sources: { witnessName: string; txHash: string }[] } | null;
}
const getAsk = async (id: string) => (await (await fetch(`${API}/ask/${id}`)).json()) as AskJson;

async function main() {
  const health = await (await fetch(`${API}/health`)).json().catch(() => null);
  if (!health?.ok) throw new Error(`backend calismiyor: ${API}/health`);
  for (const l of [ROOM_A, ROOM_B]) if (!l.configured) throw new Error(`${l.label} koordinati yok: .env'e LOCATION_${l.slug.toUpperCase().replace("-", "_")}=lat,lng yaz`);
  console.log(`Chain ${chain.id}, contract ${cfg.contractAddress}, AI ${health.aiProvider}${health.aiMock ? " (AI_MOCK)" : ""}\n`);

  if (!process.env.SKIP_PREP) {
    console.log("0) Prep: a fresh verified report for Seminar Room B (what the agent will buy over x402)");
    const t = cfg.task;
    const { taskId, tx } = await createTaskOnChain({
      locationId: ROOM_B.locationId, question: ROOM_B.fieldQuestion,
      startReward: t.startReward, rewardStepPerBlock: t.rewardStepPerBlock, maxReward: t.maxReward,
      witnessesNeeded: 1, durationSeconds: t.durationSeconds,
    });
    log(`createTask #${taskId} (Room B)`, tx.hash, `${tx.finalityMs} ms`);
    await waitFor("gorev indekslendi", async () => ((await fetch(`${API}/tasks/${taskId}`)).ok ? true : undefined));
    const h = await witnessStep("HACER", ROOM_B, taskId, "in-app-camera", "Room B is full too, teams working");
    await decision(taskId, h, "Hacer");
  }

  console.log(`\n1) User asks the agent: "${QUESTION}"`);
  const posted = (await (await fetch(`${API}/ask`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: QUESTION }),
  })).json()) as AskJson;
  const ask = await waitFor("plan", async () => {
    const a = await getAsk(posted.askId);
    return a.plan.every((p) => p.status !== "running") ? a : undefined;
  }, 60_000);
  for (const p of ask.plan) {
    console.log(`   [${p.decision}] ${p.topic}: ${p.status}${p.result ? ` - ${p.result}` : ""}${p.note ? ` (${p.note})` : ""}${p.error ? ` ERROR ${p.error}` : ""}`);
    if (p.paymentTxHash) log("x402 payment (cache)", p.paymentTxHash, `${usdc(p.price ?? "0")}, ${p.finalityMs} ms`);
    if (p.createTxHash) log(`createTask #${p.taskId} (${bySlug(p.locationSlug ?? "")?.label ?? "?"})`, p.createTxHash, `${p.finalityMs} ms, ${usdc(cfg.task.maxReward * BigInt(cfg.task.witnessesNeeded))} locked`);
  }
  const taskId = ask.plan.find((p) => p.decision === "task" && p.locationSlug === ROOM_A.slug && p.taskId !== undefined)?.taskId;
  if (taskId === undefined) throw new Error("plan Seminer A icin gorev acmadi");

  console.log("\n2) Hacer: in-app camera, Seminar Room A");
  await sleep(3000); // odul birkac blok artsin
  const hacer = await witnessStep("HACER", ROOM_A, taskId, "in-app-camera", "Room A is packed, hackathon in progress");
  await decision(taskId, hacer, "Hacer");

  console.log("\n3) Hüsnü: old photo of an empty classroom, from the gallery");
  const husnu = await witnessStep("HUSNU", ROOM_A, taskId, "gallery", "Cumartesi, bombostur!");
  await decision(taskId, husnu, "Hüsnü");

  console.log("\n4) Murat: in-app camera");
  await sleep(3000);
  const murat = await witnessStep("MURAT", ROOM_A, taskId, "in-app-camera", "Full, no free seats");
  await decision(taskId, murat, "Murat");
  const closed = await waitFor("gorev kapandi + bonus", async () => {
    const x = await getTask(taskId);
    return x.closed && x.reports.some((r) => r.bonus) ? x : undefined;
  }, 60_000).catch(() => undefined);
  if (closed) for (const r of closed.reports.filter((r) => r.bonus)) log(`${r.witnessName} bonus`, r.bonus!.txHash, usdc(r.bonus!.amount));
  else console.log("   task not closed or no bonus (normal if not enough approvals)");

  console.log("\n5) Agent's answer");
  const done = await waitFor("cevap", async () => {
    const a = await getAsk(posted.askId);
    return a.answer ? a : undefined;
  }, 60_000).catch(() => undefined);
  if (!done) console.log("   (cevap henuz yok: bekleyen bir konu var, GET /ask/" + posted.askId + " ile izlenebilir)");
  else console.log(`   "${done.answer!.text}"`);
  for (const s of done?.answer?.sources ?? []) console.log(`     source: ${s.witnessName} ${s.txHash ? explorerTx(s.txHash) : ""}`);

  console.log("\nSUMMARY");
  for (const r of rows) console.log(`  ${r.step.padEnd(30)} ${explorerTx(r.hash)}`);
  const s = await (await fetch(`${API}/stats`)).json();
  console.log(`\n/stats: ${s.payments.count} measured txs, avg ${s.payments.avgFinalityMs} ms, total fee ${s.payments.totalFeeMon} MON, x402 ${s.x402.count}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("\nDEMO DURDU:", (e as Error).message);
    process.exit(1);
  },
);
