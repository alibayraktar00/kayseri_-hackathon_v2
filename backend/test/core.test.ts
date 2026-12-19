// Zincir gerektirmeyen temel testler: ABI uyumu, contentHash formulu, odul formulu.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toEventSelector, toFunctionSelector, type AbiEvent, type AbiFunction } from "viem";
import { oradakiAdamAbi } from "../src/abi";
import { computeContentHash } from "../src/reports";
import { rewardAt } from "../src/views";
import { LOCATIONS, distanceMeters } from "../src/locations";

describe("ABI", () => {
  it("src/abi.ts, docs/abi/OradakiAdam.json ile ayni imzalari kullaniyor", () => {
    const json = JSON.parse(readFileSync(path.resolve(__dirname, "../../docs/abi/OradakiAdam.json"), "utf8"));
    const sel = (x: AbiFunction | AbiEvent) => (x.type === "event" ? toEventSelector(x) : toFunctionSelector(x));
    const official = new Set(json.filter((x: { type: string }) => x.type === "function" || x.type === "event").map(sel));
    for (const item of oradakiAdamAbi) {
      if (item.type !== "function" && item.type !== "event") continue;
      expect(official.has(sel(item)), `${item.name} imzasi resmi ABI'de yok`).toBe(true);
    }
  });
});

describe("contentHash", () => {
  const base = {
    taskId: 3,
    witness: "0xABCDEF0000000000000000000000000000000001" as const,
    photoSha256: "aa".repeat(32),
    lat: 38.5306,
    lng: 35.4806,
    capturedAt: 1797669400000,
    note: "",
  };

  it("arayuz.md formulunu birebir uyguluyor (alan sirasi, kucuk harf adres)", async () => {
    const { keccak256, toBytes } = await import("viem");
    const expected = keccak256(toBytes(JSON.stringify({ ...base, witness: base.witness.toLowerCase() })));
    expect(computeContentHash(base)).toBe(expected);
  });

  it("adresin buyuk/kucuk harfi hash'i degistirmiyor", () => {
    expect(computeContentHash(base)).toBe(computeContentHash({ ...base, witness: base.witness.toLowerCase() as `0x${string}` }));
  });

  it("konum, zaman ya da fotograf degisirse hash degisiyor", () => {
    const h = computeContentHash(base);
    expect(computeContentHash({ ...base, lat: 38.5307 })).not.toBe(h);
    expect(computeContentHash({ ...base, capturedAt: base.capturedAt + 1 })).not.toBe(h);
    expect(computeContentHash({ ...base, photoSha256: "bb".repeat(32) })).not.toBe(h);
  });
});

describe("odul formulu (kontrattaki currentReward ile ayni)", () => {
  const t = { startReward: 20_000n, rewardStepPerBlock: 500n, maxReward: 100_000n, startBlock: 1000n };
  it("blok basina artiyor", () => {
    expect(rewardAt(t, 1000n)).toBe(20_000n);
    expect(rewardAt(t, 1040n)).toBe(40_000n);
  });
  it("tavanda duruyor", () => {
    expect(rewardAt(t, 1160n)).toBe(100_000n);
    expect(rewardAt(t, 99_999n)).toBe(100_000n);
  });
  it("baslangictan onceki blokta baslangic odulu", () => {
    expect(rewardAt(t, 900n)).toBe(20_000n);
  });
});

describe("konumlar", () => {
  it("locationId = keccak256(slug)", async () => {
    const { keccak256, toBytes } = await import("viem");
    for (const l of LOCATIONS) expect(l.locationId).toBe(keccak256(toBytes(l.slug)));
  });
  it("mesafe hesabi makul (1 derece enlem ~111 km)", () => {
    const d = distanceMeters({ lat: 38, lng: 35 }, { lat: 39, lng: 35 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
  });
});
