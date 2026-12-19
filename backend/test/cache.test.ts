// Onbellek vitrini: sadece onayli, ozetli, suresi dolmamis raporlar; tanik basina en taze olan.
import { describe, expect, it } from "vitest";
import { cacheEntries } from "../src/cache";
import { cfg } from "../src/config";
import { bySlug } from "../src/locations";
import { store, type ReportRec, type TaskRec } from "../src/store";

const loc = bySlug("erciyes-otopark")!;
const now = 1_797_670_000;
const HACER = "0x00000000000000000000000000000000000000aa";
const HUSNU = "0x00000000000000000000000000000000000000bb";

function task(taskId: number, locationId = loc.locationId) {
  store.tasks.set(taskId, { taskId, locationId } as unknown as TaskRec);
}
function report(taskId: number, witness: string, status: ReportRec["status"], submittedAt: number, summary?: string) {
  store.setReport({ taskId, witness, status, submittedAt, lockedReward: 0n, stake: 0n, contentHash: null,
    reputation: { approved: 0, rejected: 0 } } as unknown as ReportRec);
  if (summary) store.summaries.set(`${taskId}:${witness}`, summary);
}

describe("cacheEntries", () => {
  it("onayli + ozetli + taze raporlari, tanik basina en yenisini doner", () => {
    task(10);
    task(11);
    task(12, bySlug("erciyes-yolu")!.locationId);
    report(10, HACER, "approved", now - 600, "eski");
    report(11, HACER, "approved", now - 60, "yeni");
    report(11, HUSNU, "rejected", now - 50, "galeri");
    report(12, HUSNU, "approved", now - 30, "baska konum");
    report(10, HUSNU, "approved", now - cfg.cacheTtlSeconds - 1, "suresi dolmus");

    const e = cacheEntries("erciyes-otopark", now);
    expect(e.map((x) => x.summary)).toEqual(["yeni"]);
    expect(e[0].expiresAt).toBe(now - 60 + cfg.cacheTtlSeconds);
  });

  it("bilinmeyen konumda bos", () => {
    expect(cacheEntries("yok", now)).toEqual([]);
  });
});
