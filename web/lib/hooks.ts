"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { publicClient as chainClient } from "./chain";
import { BLOCK_MS, config } from "./config";
import { mockBlock } from "./mock";

/** Bir fonksiyonu belirli aralıkla çağırır (docs/arayuz.md: 1 sn'de bir polling). */
export function usePoll<T>(fn: () => Promise<T>, ms = 1000, enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const refresh = useCallback(async () => {
    try {
      setData(await fnRef.current());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    const id = setInterval(refresh, ms);
    return () => clearInterval(id);
  }, [enabled, ms, refresh]);

  return { data, error, refresh };
}

const publicClient = config.useMock ? null : chainClient;

/** Gerçek modda RPC'den blok numarasını bu aralıkla okuruz (genel RPC hız sınırı: 429). */
const BLOCK_SYNC_MS = 5000;

/**
 * Güncel blok numarası. Ödül sayacı bunu kullanır.
 * Gerçek modda RPC'yi 5 sn'de bir okur, aradaki blokları 300 ms/blok ile tahmin eder:
 * sayaç akıcı kalır, genel RPC'ye giden istek 10 kat azalır.
 */
export function useBlock(): number | null {
  const [block, setBlock] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    let anchor: { block: number; at: number } | null = null;
    const sync = async () => {
      if (!publicClient) return;
      try {
        anchor = { block: Number(await publicClient.getBlockNumber()), at: Date.now() };
      } catch {
        /* RPC geçici hata verirse bir sonraki turda tekrar denenir */
      }
    };
    const tick = () => {
      const b = publicClient
        ? anchor && anchor.block + Math.floor((Date.now() - anchor.at) / BLOCK_MS)
        : mockBlock();
      if (alive && b !== null) setBlock(b);
    };
    sync().then(tick);
    const syncId = setInterval(sync, BLOCK_SYNC_MS);
    const tickId = setInterval(tick, BLOCK_MS);
    return () => {
      alive = false;
      clearInterval(syncId);
      clearInterval(tickId);
    };
  }, []);
  return block;
}
