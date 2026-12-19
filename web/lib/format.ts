import { explorerUrl } from "./chain";
import { config } from "./config";

/** "50000" (6 ondalık) -> "0.050" */
export function usdc(amount: string | bigint | number, digits = 3): string {
  const v = typeof amount === "bigint" ? amount : BigInt(amount);
  const negative = v < 0n;
  const abs = negative ? -v : v;
  const whole = abs / 1_000_000n;
  const frac = (abs % 1_000_000n).toString().padStart(6, "0").slice(0, digits);
  return `${negative ? "−" : ""}${whole}.${frac}`;
}

export function shortAddr(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export function shortHash(hash: string): string {
  return hash.length > 14 ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : hash;
}

/** Mock modda hash'ler sahte olduğu için link verilmez, sadece hash gösterilir. */
export function txUrl(hash: string): string | null {
  if (config.useMock) return null;
  return `${explorerUrl.replace(/\/$/, "")}/tx/${hash}`;
}

export function timeAgo(unixSeconds: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (s < 60) return `${s}s ago`;
  return `${Math.floor(s / 60)}m ago`;
}
