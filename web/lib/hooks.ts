"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPublicClient, http } from "viem";
import { monadTestnet } from "viem/chains";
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

const publicClient =
  !config.useMock && config.rpcUrl
    ? createPublicClient({ chain: monadTestnet, transport: http(config.rpcUrl) })
    : null;

/** Güncel blok numarası. Ödül sayacı bunu kullanır. */
export function useBlock(): number | null {
  const [block, setBlock] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const b = publicClient ? Number(await publicClient.getBlockNumber()) : mockBlock();
        if (alive) setBlock(b);
      } catch {
        /* RPC geçici hata verirse bir sonraki turda tekrar denenir */
      }
    };
    tick();
    const id = setInterval(tick, publicClient ? 500 : BLOCK_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return block;
}
