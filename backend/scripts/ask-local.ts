// Yerel anvil'de /ask akisini uctan uca dener:
//   soru -> plan -> (hava ucretsiz, sahaya gorev) -> Hacer ve Murat gorevleri cevaplar -> sentez -> /stats
//   ENV_FILE=.env.anvil npx tsx scripts/ask-local.ts "I want to study. Is Seminar Room A empty right now?"
import { bySlug } from "../src/locations";
import { API, asWitness, env, waitFor } from "./witness-lib";

const question = process.argv[2] ?? "I want to study. Is Seminar Room A empty right now?";

const res = await fetch(`${API}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }) });
const ask = await res.json();
console.log(`POST /ask -> ${res.status} ${ask.askId}`);
for (const p of ask.plan) console.log(`  ${p.topic}: ${p.decision} ${p.locationSlug ?? ""} (${p.status})`);

// Gorevler acilsin
const withTasks = await waitFor("gorevler", async () => {
  const a = await (await fetch(`${API}/ask/${ask.askId}`)).json();
  return a.plan.every((p: { status: string }) => p.status !== "running") ? a : undefined;
});
const tasks = withTasks.plan.filter((p: { taskId?: number }) => p.taskId !== undefined) as { taskId: number; locationSlug: string; finalityMs: number }[];
for (const p of withTasks.plan) console.log(`  ${p.topic}: ${p.status}${p.taskId !== undefined ? ` gorev ${p.taskId} (${p.finalityMs} ms)` : ""}${p.error ? ` HATA ${p.error}` : ""}`);

const hacer = await asWitness(env("HACER_PK"));
const murat = await asWitness(env("MURAT_PK"));
for (const t of tasks) {
  const loc = bySlug(t.locationSlug)!;
  for (const w of [hacer, murat]) {
    await w.accept(t.taskId);
    await w.report(t.taskId, "in-app-camera", loc.lat, loc.lng);
  }
  console.log(`  gorev ${t.taskId}: Hacer ve Murat rapor gonderdi`);
}

const done = await waitFor(
  "cevap",
  async () => {
    const a = await (await fetch(`${API}/ask/${ask.askId}`)).json();
    return a.answer ? a : undefined;
  },
  90_000,
);
console.log("\nCEVAP:", done.answer.text);
console.log("kaynaklar:", done.answer.sources);
console.log("\n/stats:", JSON.stringify(await (await fetch(`${API}/stats`)).json(), null, 2));
process.exit(0);
