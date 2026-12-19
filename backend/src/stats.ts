// GET /stats: video icin SADECE olculen degerler. Her satir bizim gonderdigimiz (ya da x402'de
// facilitator'in yazdigi) gercek bir islemden gelir; tahmin yok.
//   finalityMs: createTask / verifyReport icin eth_sendRawTransactionSync suresi (makbuz dahil),
//               x402 icin facilitator'in settle suresi (zincire yazma + makbuz)
//   ucret: makbuzdaki gasUsed * effectiveGasPrice (MON). Not: Monad gas LIMIT'e gore keser; makbuzdaki
//          gasUsed bunu yansitir.
// Ethereum karsilastirmasi sadece ETH_RPC_URL verilirse, o anki gercek eth_gasPrice ile yapilir.
import { createPublicClient, formatEther, formatGwei, http } from "viem";
import { cfg } from "./config";
import { chain } from "./chain";
import { store, type PaymentRec } from "./store";

const ethClient = cfg.ethRpcUrl ? createPublicClient({ transport: http(cfg.ethRpcUrl) }) : undefined;

function summarize(list: PaymentRec[]) {
  const totalMs = list.reduce((s, p) => s + p.finalityMs, 0);
  const withFee = list.filter((p) => p.gasUsed !== undefined && p.effectiveGasPrice !== undefined);
  const fee = withFee.reduce((s, p) => s + p.gasUsed! * p.effectiveGasPrice!, 0n);
  return {
    count: list.length,
    totalMs,
    avgFinalityMs: list.length ? Math.round(totalMs / list.length) : 0,
    minFinalityMs: list.length ? Math.min(...list.map((p) => p.finalityMs)) : 0,
    maxFinalityMs: list.length ? Math.max(...list.map((p) => p.finalityMs)) : 0,
    totalFeeMon: formatEther(fee),
    gasUsed: withFee.reduce((s, p) => s + p.gasUsed!, 0n).toString(),
  };
}

export async function statsJson() {
  const all = store.payments;
  const byKind = Object.fromEntries(
    (["cache", "verify", "createTask"] as const).map((k) => [k, summarize(all.filter((p) => p.kind === k))]),
  );
  const cachePaid = all.filter((p) => p.kind === "cache").reduce((s, p) => s + p.amount, 0n);

  let ethereumComparison: { gasPriceGwei: string; sameGasFeeEth: string; note: string } | null = null;
  if (ethClient) {
    try {
      const gasPrice = await ethClient.getGasPrice();
      const gas = all.reduce((s, p) => s + (p.gasUsed ?? 0n), 0n);
      ethereumComparison = {
        gasPriceGwei: formatGwei(gasPrice),
        sameGasFeeEth: formatEther(gas * gasPrice),
        note: "Ayni gasUsed, Ethereum'un su anki eth_gasPrice'i ile carpildi",
      };
    } catch {
      ethereumComparison = null;
    }
  }

  return {
    chainId: chain.id,
    payments: summarize(all),
    byKind,
    x402: { count: byKind.cache.count, paidToWitnesses: cachePaid.toString() },
    ethereumComparison,
  };
}
