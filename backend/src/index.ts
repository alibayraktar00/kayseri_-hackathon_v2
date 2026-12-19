// HTTP sunucu. Endpoint sekilleri: docs/arayuz.md §3. Hata bicimi: { error, message }.
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { cfg } from "./config";
import { chain, indexer, startIndexer, startRefunder } from "./chain";
import { startVerifier } from "./ai/verifier";
import { BadRequest, saveReport } from "./reports";
import { loadState, UPLOAD_DIR } from "./persist";
import { store } from "./store";
import { mountCache } from "./cache";
import { askView, startAsk, startAskWatcher } from "./ask";
import { statsJson } from "./stats";
import { isOpen, taskDetailJson } from "./views";

export const app = express();
app.use(cors()); // web localhost:3000'den cagiriyor
app.use(express.json({ limit: "100kb" }));
// Sadece fotograflar sunulur; uploads/state-*.json (tanik konumlari) disariya acilmaz
app.use("/uploads", (req, res, next) =>
  /^\/[\w.-]+\.(jpe?g|png|webp)$/i.test(req.path) ? next() : res.status(404).json({ error: "not_found", message: "Bulunamadi" }),
);
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "1h", dotfiles: "deny" }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

const fail = (res: Response, status: number, error: string, message: string) => res.status(status).json({ error, message });

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    chainId: chain.id,
    contract: cfg.contractAddress?.toLowerCase() ?? null,
    currentBlock: Number(store.currentBlock),
    indexer: { running: indexer.running, lastBlock: Number(indexer.lastBlock), lastError: indexer.lastError },
    aiProvider: cfg.aiProvider,
    aiMock: cfg.aiMock,
  });
});

// --- Tanik akisi ---

app.get("/tasks", (req, res) => {
  const status = req.query.status;
  const list = [...store.tasks.values()]
    .filter((t) => (status === "open" ? isOpen(t) : true))
    .sort((a, b) => b.taskId - a.taskId)
    .map(taskDetailJson);
  res.json(list);
});

app.get("/tasks/:taskId", (req, res) => {
  const id = Number(req.params.taskId);
  const t = Number.isInteger(id) ? store.tasks.get(id) : undefined;
  if (!t) return fail(res, 404, "task_not_found", `Gorev ${req.params.taskId} bulunamadi`);
  res.json(taskDetailJson(t));
});

app.post("/reports", upload.single("photo"), (req, res) => {
  try {
    const rec = saveReport(req.body ?? {}, req.file);
    console.log(`[reports] gorev ${rec.taskId} tanik ${rec.witness} kaynak=${rec.captureSource} hash=${rec.contentHash}`);
    res.json({ contentHash: rec.contentHash });
  } catch (e) {
    if (e instanceof BadRequest) return fail(res, 400, e.code, e.message);
    throw e;
  }
});

// --- Hata yakalayici (multer boyut hatasi dahil) ---
// Kullanici sorusu -> plan -> (ucretsiz | x402 onbellek | gorev) -> sentez
app.post("/ask", async (req, res, next) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question || question.length > 300) return fail(res, 400, "invalid_field", "question 1-300 karakter olmali");
  try {
    res.json(askView(await startAsk(question)));
  } catch (e) {
    next(e);
  }
});

app.get("/ask/:askId", (req, res) => {
  const a = store.asks.get(String(req.params.askId));
  if (!a) return fail(res, 404, "ask_not_found", "Boyle bir soru yok");
  res.json(askView(a));
});

app.get("/stats", async (_req, res, next) => {
  try {
    res.json(await statsJson());
  } catch (e) {
    next(e);
  }
});

// x402 onbellek satisi (GET /now/...)
mountCache(app);

app.use((err: Error & { code?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.code === "LIMIT_FILE_SIZE") return fail(res, 413, "photo_too_large", "Fotograf en fazla 8 MB olabilir");
  console.error("[http]", err);
  fail(res, 500, "internal", err.message ?? "Beklenmeyen hata");
});

// Test ortaminda (vitest) sunucu ve indeksleyici otomatik baslamaz
if (!process.env.VITEST) {
  app.listen(cfg.port, () => console.log(`[http] http://localhost:${cfg.port} (chain ${chain.id})`));
  loadState(); // yuklenen raporlar ve AI kararlari (yeniden baslatmaya dayanikli)
  startAskWatcher();
  startVerifier(); // indeksleyiciden once: ilk ReportSubmitted kacmasin
  startIndexer().catch((e) => console.error("[indexer] baslatilamadi:", e));
  startRefunder();
}
