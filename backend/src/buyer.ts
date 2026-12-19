// x402 ALICI: agent cuzdani, baska bir tanigin onbellekteki raporunu satin alir.
// Rehberdeki gibi: imzaci (adres + signTypedData) -> ExactEvmScheme -> x402Client -> wrapFetchWithPayment.
// Agent sadece EIP-3009 imzasi atar; USDC transferini zincire facilitator yazar (agent'ta MON gerekmez).
import { x402Client } from "@x402/core/client";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { decodePaymentResponseHeader, wrapFetchWithPayment } from "@x402/fetch";
import { privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";
import { cfg } from "./config";

export interface Purchase<T> {
  data: T;
  paymentTxHash: Hex;
  /** Odeme imzasinin atilmasindan odenmis cevabin gelmesine kadar (dogrulama + zincire yazma) */
  finalityMs: number;
  price: string;
}

let payFetch: typeof fetch | undefined;
let signedAt = 0;

function client(): typeof fetch {
  if (payFetch) return payFetch;
  if (!cfg.agentPk) throw new Error("AGENT_PK yok: x402 alimi yapilamaz");
  const account = privateKeyToAccount(cfg.agentPk);
  const c = new x402Client()
    .register(cfg.x402Network as `${string}:${string}`, new ExactEvmScheme(account))
    .onAfterPaymentCreation(async () => {
      signedAt = Date.now();
    });
  payFetch = wrapFetchWithPayment(fetch, c);
  return payFetch;
}

/** url: backend uzerindeki /now/:slug/:witness adresi (tam URL). */
export async function buyCache<T = unknown>(url: string): Promise<Purchase<T>> {
  const res = await client()(url);
  const done = Date.now();
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`x402 alimi basarisiz (${res.status}): ${body.slice(0, 200)}`);
  }
  const header = res.headers.get("PAYMENT-RESPONSE");
  if (!header) throw new Error("PAYMENT-RESPONSE basligi yok");
  const settled = decodePaymentResponseHeader(header);
  if (!settled.success) throw new Error(`odeme kesinlesmedi: ${settled.errorReason ?? "bilinmiyor"}`);
  return {
    data: (await res.json()) as T,
    paymentTxHash: settled.transaction as Hex,
    finalityMs: done - signedAt,
    price: cfg.cachePrice.toString(),
  };
}
