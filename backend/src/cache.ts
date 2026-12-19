// x402 onbellek satisi: onaylanmis bir tanik raporu, TTL dolana kadar baska ajanlara satilir.
// Odeme dogrudan TANIGIN cuzdanina gider (payTo = tanik). Gas'i facilitator oder; alici sadece imza atar.
//
//   GET /now/:locationSlug            ucretsiz vitrin: hangi tanigin taze raporu var, fiyat ne
//   GET /now/:locationSlug/:witness   x402 korumali: odemesiz 402, odemeli rapor ozeti
//
// Kurulum Monad x402 rehberine gore: ExactEvmScheme (sunucu) + Monad testnet USDC, EIP-712 alani
// "USDC" / "2" (zincirde dogrulandi). Fiyat AssetAmount olarak tam sayi verilir (float yok).
import type { Express, NextFunction, Request, Response } from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { createPublicClient, getAddress, http, isAddress, type Address, type Hex } from "viem";
import { cfg } from "./config";
import { bySlug } from "./locations";
import { saveState } from "./persist";
import { store, type ReportRec } from "./store";
import { witnessName } from "./views";

const x402Public = createPublicClient({ transport: http(cfg.x402RpcUrl) });

export interface CacheEntry {
  report: ReportRec;
  summary: string;
  expiresAt: number;
}

/** Bir konumdaki satilabilir (onayli, ozetli, suresi dolmamis) raporlar, en yeni basta. */
export function cacheEntries(slug: string, nowSec = Math.floor(Date.now() / 1000)): CacheEntry[] {
  const loc = bySlug(slug);
  if (!loc) return [];
  const out: CacheEntry[] = [];
  for (const t of store.tasks.values()) {
    if (t.locationId.toLowerCase() !== loc.locationId.toLowerCase()) continue;
    for (const r of store.reportsOf(t.taskId)) {
      if (r.status !== "approved" || !r.submittedAt) continue;
      const summary = store.summaries.get(`${r.taskId}:${r.witness.toLowerCase()}`);
      if (!summary) continue;
      const expiresAt = r.submittedAt + cfg.cacheTtlSeconds;
      if (expiresAt <= nowSec) continue;
      out.push({ report: r, summary, expiresAt });
    }
  }
  out.sort((a, b) => b.report.submittedAt! - a.report.submittedAt!);
  // Her tanigin sadece en taze raporu satilir (URL tanik adresiyle tekil)
  const seen = new Set<string>();
  return out.filter((e) => {
    const w = e.report.witness.toLowerCase();
    return seen.has(w) ? false : (seen.add(w), true);
  });
}

/** Tanigin o konumdaki en taze raporu. */
export const cacheEntry = (slug: string, witness: string) =>
  cacheEntries(slug).find((e) => e.report.witness.toLowerCase() === witness.toLowerCase());

const priceJson = () => cfg.cachePrice.toString();

/** Express'e /now uclarini baglar. */
export function mountCache(app: Express): void {
  // Ucretsiz vitrin
  app.get("/now/:locationSlug", (req: Request, res: Response) => {
    const slug = String(req.params.locationSlug);
    if (!bySlug(slug)) return res.status(404).json({ error: "location_not_found", message: "Bilinmeyen konum" });
    res.json(
      cacheEntries(slug).map((e) => ({
        witness: e.report.witness.toLowerCase(),
        witnessName: witnessName(e.report.witness),
        submittedAt: e.report.submittedAt,
        expiresAt: e.expiresAt,
        price: priceJson(),
        url: `/now/${slug}/${e.report.witness.toLowerCase()}`,
      })),
    );
  });

  // Satilacak bir sey yoksa odeme istemeden 404 (bos bir sey icin para alinmaz)
  app.use("/now/:locationSlug/:witness", (req: Request, res: Response, next: NextFunction) => {
    const { locationSlug, witness } = req.params as { locationSlug: string; witness: string };
    if (!isAddress(witness)) return res.status(400).json({ error: "invalid_field", message: "witness adres degil" });
    if (!cacheEntry(locationSlug, witness)) {
      return res.status(404).json({ error: "cache_not_found", message: "Bu tanigin taze raporu yok" });
    }
    next();
  });

  const scheme = new ExactEvmScheme();
  const settleStarted = new Map<string, number>(); // odeme imzasi -> settle baslangici (ms)
  const resourceServer = new x402ResourceServer(new HTTPFacilitatorClient({ url: cfg.facilitatorUrl }))
    .register(cfg.x402Network as `${string}:${string}`, scheme)
    .onBeforeSettle(async (ctx) => {
      settleStarted.set(JSON.stringify(ctx.paymentPayload.payload), Date.now());
    })
    .onAfterSettle(async (ctx) => {
      const key = JSON.stringify(ctx.paymentPayload.payload);
      const started = settleStarted.get(key) ?? Date.now();
      settleStarted.delete(key);
      const rec = {
        kind: "cache" as const,
        txHash: ctx.result.transaction as Hex,
        finalityMs: Date.now() - started, // facilitator'in islemi zincire yazip makbuzu almasi
        amount: BigInt(ctx.requirements.amount),
        at: Date.now(),
        payTo: ctx.requirements.payTo,
      };
      store.payments.push(rec);
      saveState();
      console.log(`[x402] ${rec.amount} -> ${witnessName(rec.payTo)} tx ${rec.txHash} (${rec.finalityMs} ms)`);
      // Ucret olcumu icin makbuz (facilitator odedi ama gercek ag ucreti)
      x402Public
        .getTransactionReceipt({ hash: rec.txHash })
        .then((r) => {
          Object.assign(rec, { gasUsed: r.gasUsed, effectiveGasPrice: r.effectiveGasPrice });
          saveState();
        })
        .catch(() => {});
    });

  app.use(
    paymentMiddleware(
      {
        "GET /now/:locationSlug/:witness": {
          accepts: {
            scheme: "exact",
            network: cfg.x402Network as `${string}:${string}`,
            // Odeme raporu ceken tanigin cuzdanina
            payTo: (ctx) => getAddress(ctx.path.split("/")[3] as Address),
            price: { amount: priceJson(), asset: cfg.x402Asset, extra: { name: "USDC", version: "2" } },
            maxTimeoutSeconds: 120,
          },
          description: "Oradaki Adam: dogrulanmis taze saha raporu",
          mimeType: "application/json",
        },
      },
      resourceServer,
    ),
  );

  app.get("/now/:locationSlug/:witness", (req: Request, res: Response) => {
    const { locationSlug, witness } = req.params as { locationSlug: string; witness: string };
    const e = cacheEntry(locationSlug, witness)!;
    const upload = e.report.contentHash ? store.uploadByHash(e.report.contentHash) : undefined;
    const verification = store.verifications.get(`${e.report.taskId}:${e.report.witness.toLowerCase()}`);
    res.json({
      locationSlug,
      witness: e.report.witness.toLowerCase(),
      witnessName: witnessName(e.report.witness),
      summary: e.summary,
      photoUrl: upload?.photoUrl ?? null,
      submittedAt: e.report.submittedAt,
      contentHash: e.report.contentHash,
      verifyTxHash: verification?.txHash ?? e.report.verification?.txHash ?? null,
    });
  });
}
