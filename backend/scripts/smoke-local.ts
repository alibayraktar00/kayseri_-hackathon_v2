// Yerel anvil'de backend'i gercek islemlerle dener (MON gerektirmez).
//   1) anvil --block-time 1   2) forge script script/DeployLocal.s.sol ... --broadcast
//   3) ENV_FILE=.env.anvil npm start   4) ENV_FILE=.env.anvil npx tsx scripts/smoke-local.ts
// Akis: ajan gorev acar -> Hacer kabul eder -> POST /reports -> submitReport -> backend event'i gorur.
// Dogrulama adimini (verifyReport) AI_MOCK ile backend'in kendisi yapar; script sonucu izler.
import { createTaskOnChain } from "../src/chain";
import { bySlug } from "../src/locations";
import { API, asWitness, env, getTask, waitFor } from "./witness-lib";

async function main() {
  const loc = bySlug("erciyes-otopark")!;
  console.log("1) Gorev aciliyor...");
  const { taskId, tx } = await createTaskOnChain({
    locationId: loc.locationId, question: "Erciyes otoparki su an ne kadar dolu?",
    startReward: 20_000n, rewardStepPerBlock: 500n, maxReward: 100_000n, witnessesNeeded: 2, durationSeconds: 600,
  });
  console.log(`   gorev ${taskId}, tx ${tx.hash}, ${tx.finalityMs} ms (sync=${tx.sync})`);

  const t = await waitFor("gorev listede", async () => {
    const list = await (await fetch(`${API}/tasks?status=open`)).json();
    return list.find((x: { taskId: number }) => x.taskId === taskId);
  });
  console.log(`   /tasks?status=open: ${t.locationLabel}, odul ${t.currentReward}, blok ${t.currentBlock}`);

  const hacer = await asWitness(env("HACER_PK"));
  const husnu = await asWitness(env("HUSNU_PK"));

  await new Promise((r) => setTimeout(r, 3000)); // odul birkac blok artsin
  console.log("2) Hacer kabul ediyor...");
  await hacer.accept(taskId);
  const afterAccept = await waitFor("Hacer accepted", async () => {
    const d = await getTask(taskId);
    return d.reports.find((r: { witness: string; status: string }) => r.witness === hacer.addr && r.status === "accepted") ? d : undefined;
  });
  const hr = afterAccept.reports.find((r: { witness: string }) => r.witness === hacer.addr);
  console.log(`   kilitlenen odul ${hr.lockedReward}, teminat ${hr.stake}, isim "${hr.witnessName}"`);

  console.log("3) Husnu kabul ediyor...");
  await husnu.accept(taskId);

  console.log("4) Hacer rapor gonderiyor (uygulama ici kamera, gorev konumunda)...");
  const { contentHash: h1 } = await hacer.report(taskId, "in-app-camera", loc.lat, loc.lng);
  console.log(`   contentHash ${h1}`);
  console.log("5) Husnu rapor gonderiyor (galeri)...");
  await husnu.report(taskId, "gallery", loc.lat, loc.lng);

  const pending = await waitFor("iki rapor da pending", async () => {
    const d = await getTask(taskId);
    const st = d.reports.map((r: { status: string }) => r.status);
    return st.length === 2 && !st.includes("accepted") ? d : undefined;
  });
  console.log("   backend ReportSubmitted'i gordu:", pending.reports.map((r: { witnessName: string; status: string }) => `${r.witnessName}=${r.status}`).join(", "));

  console.log("6) Dogrulayici karari bekleniyor...");
  const done = await waitFor("iki rapor da karara baglandi", async () => {
    const d = await getTask(taskId);
    const st = d.reports.map((r: { status: string }) => r.status);
    return st.length === 2 && !st.includes("pending") && !st.includes("accepted") ? d : undefined;
  }, 60_000).catch(async () => {
    console.log("   (60 sn icinde karar gelmedi: dogrulayici calismiyor olabilir)");
    return getTask(taskId);
  });
  for (const r of done.reports) {
    console.log(`   ${r.witnessName}: ${r.status}`, r.verification?.reasons ?? "", r.payout ?? r.slash ?? "", `photo=${r.photoUrl}`);
  }
  console.log(JSON.stringify(done, null, 2));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
