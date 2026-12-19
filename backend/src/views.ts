// Store kayitlarini docs/arayuz.md §2'deki JSON sekillerine cevirir.
// Kural: USDC tutarlari string, adresler kucuk harf, zaman unix saniye.
import { cfg } from "./config";
import { byId } from "./locations";
import { store, type ReportRec, type TaskRec } from "./store";

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const witnessName = (addr: string) => cfg.witnessNames.get(addr.toLowerCase()) ?? short(addr);

/** Kontrattaki currentReward ile ayni formul: min(start + step x (blok - startBlock), max) */
export function rewardAt(t: Pick<TaskRec, "startReward" | "rewardStepPerBlock" | "maxReward" | "startBlock">, block: bigint): bigint {
  const elapsed = block > t.startBlock ? block - t.startBlock : 0n;
  const r = t.startReward + t.rewardStepPerBlock * elapsed;
  return r > t.maxReward ? t.maxReward : r;
}

export function taskJson(t: TaskRec) {
  const loc = byId(t.locationId);
  const block = store.currentBlock > t.startBlock ? store.currentBlock : t.startBlock;
  return {
    taskId: t.taskId,
    question: t.question,
    locationId: t.locationId.toLowerCase(),
    locationSlug: loc?.slug ?? "",
    locationLabel: loc?.label ?? "Bilinmeyen konum",
    asker: t.asker.toLowerCase(),
    startReward: t.startReward.toString(),
    rewardStepPerBlock: t.rewardStepPerBlock.toString(),
    maxReward: t.maxReward.toString(),
    startBlock: Number(t.startBlock),
    currentBlock: Number(block),
    currentReward: rewardAt(t, block).toString(),
    deadline: t.deadline,
    witnessesNeeded: t.witnessesNeeded,
    activeCount: t.activeCount,
    approvedCount: t.approvedCount,
    closed: t.closed,
    createTxHash: t.createTxHash ?? "",
  };
}

export function reportJson(r: ReportRec) {
  const upload = r.contentHash ? store.uploadByHash(r.contentHash) : undefined;
  const verification = r.verification ?? store.verifications.get(`${r.taskId}:${r.witness.toLowerCase()}`);
  return {
    taskId: r.taskId,
    witness: r.witness.toLowerCase(),
    witnessName: witnessName(r.witness),
    status: r.status,
    lockedReward: r.lockedReward.toString(),
    stake: r.stake.toString(),
    contentHash: r.contentHash,
    photoUrl: upload?.photoUrl ?? null,
    submittedAt: r.submittedAt,
    reputation: r.reputation,
    ...(verification && { verification: { ...verification, txHash: verification.txHash ?? "" } }),
    ...(r.payout && {
      payout: { paidToWitness: r.payout.paidToWitness.toString(), fee: r.payout.fee.toString(), txHash: r.payout.txHash },
    }),
    ...(r.slash && {
      slash: { toTreasury: r.slash.toTreasury.toString(), toHonestWitnesses: r.slash.toHonestWitnesses.toString(), txHash: r.slash.txHash },
    }),
    ...(r.bonus && { bonus: { amount: r.bonus.amount.toString(), txHash: r.bonus.txHash } }),
  };
}

export function taskDetailJson(t: TaskRec) {
  const reports = store
    .reportsOf(t.taskId)
    .sort((a, b) => (a.submittedAt ?? Infinity) - (b.submittedAt ?? Infinity))
    .map(reportJson);
  return {
    ...taskJson(t),
    reports,
    ...(t.refundedToAsker !== undefined && { refundedToAsker: t.refundedToAsker.toString() }),
  };
}

/** status=open: kapanmamis ve suresi dolmamis gorevler */
export function isOpen(t: TaskRec, nowSec = Math.floor(Date.now() / 1000)): boolean {
  return !t.closed && nowSec <= t.deadline;
}
