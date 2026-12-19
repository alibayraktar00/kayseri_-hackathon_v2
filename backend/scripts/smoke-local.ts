// Yerel anvil'de backend'i gercek islemlerle dener (MON gerektirmez).
//   1) anvil --block-time 1   2) forge script script/DeployLocal.s.sol ... --broadcast
//   3) ENV_FILE=.env.anvil npm start   4) ENV_FILE=.env.anvil npx tsx scripts/smoke-local.ts
// Akis: ajan gorev acar -> Hacer kabul eder -> POST /reports -> submitReport -> backend event'i gorur.
// Dogrulama adimini (verifyReport) AI_MOCK ile backend'in kendisi yapar; script sonucu izler.
import { createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { cfg } from "../src/config";
import { erc20Abi, oradakiAdamAbi } from "../src/abi";
import { chain, createTaskOnChain, publicClient } from "../src/chain";
import { bySlug } from "../src/locations";

const API = cfg.publicUrl;
const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} yok`);
  return v as Hex;
};

// 1x1 piksel gecerli bir JPEG (sadece yukleme hattini denemek icin)
const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

async function waitFor<T>(label: string, fn: () => Promise<T | undefined>, timeoutMs = 30_000): Promise<T> {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`zaman asimi: ${label}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}

const getTask = async (id: number) => (await fetch(`${API}/tasks/${id}`)).json();

async function asWitness(pk: Hex) {
  const wallet = createWalletClient({ account: privateKeyToAccount(pk), chain, transport: http(cfg.rpcUrl) });
  const addr = wallet.account.address.toLowerCase();
  const send = async (fn: () => Promise<Hex>) => publicClient.waitForTransactionReceipt({ hash: await fn() });
  return {
    addr,
    async accept(taskId: number) {
      await send(() => wallet.writeContract({ address: cfg.usdcAddress!, abi: erc20Abi, functionName: "approve", args: [cfg.contractAddress!, 10n ** 12n] }));
      await send(() => wallet.writeContract({ address: cfg.contractAddress!, abi: oradakiAdamAbi, functionName: "acceptTask", args: [BigInt(taskId)] }));
    },
    async report(taskId: number, source: "in-app-camera" | "gallery", lat: number, lng: number) {
      const form = new FormData();
      form.set("taskId", String(taskId));
      form.set("witness", addr);
      form.set("photo", new Blob([TINY_JPEG], { type: "image/jpeg" }), "photo.jpg");
      form.set("lat", String(lat));
      form.set("lng", String(lng));
      form.set("capturedAt", String(Date.now()));
      form.set("captureSource", source);
      form.set("note", "duman testi");
      const res = await fetch(`${API}/reports`, { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(JSON.stringify(body));
      await send(() => wallet.writeContract({ address: cfg.contractAddress!, abi: oradakiAdamAbi, functionName: "submitReport", args: [BigInt(taskId), body.contentHash] }));
      return body.contentHash as Hex;
    },
  };
}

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
  const h1 = await hacer.report(taskId, "in-app-camera", loc.lat, loc.lng);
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
