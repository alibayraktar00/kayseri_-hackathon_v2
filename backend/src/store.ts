// Bellek ici durum (hackathon icin yeterli). Gercek kaynak zincir: gorev ve rapor
// alanlari event geldikce kontrattan yeniden okunur. Burada sadece zincirde olmayanlar
// tutulur: tx hash'leri, yuklenen fotograflar, AI kararlari, odeme olcumleri.
import type { Address, Hex } from "viem";

export type ReportStatus = "accepted" | "pending" | "approved" | "rejected" | "noshow" | "released";
export const STATUS_BY_INDEX: (ReportStatus | null)[] = [
  null, "accepted", "pending", "approved", "rejected", "noshow", "released",
]; // kontrattaki enum Status { None, Accepted, Pending, Approved, Rejected, NoShow, Released }

export interface TaskRec {
  taskId: number;
  question: string;
  locationId: Hex;
  asker: Address;
  startReward: bigint;
  rewardStepPerBlock: bigint;
  maxReward: bigint;
  startBlock: bigint;
  deadline: number;
  witnessesNeeded: number;
  activeCount: number;
  approvedCount: number;
  closed: boolean;
  createTxHash: Hex | null;
  createdAt: number | null;          // gorevin acildigi blogun zamani (unix sn)
  refundedToAsker?: bigint;
}

export interface Verification {
  approved: boolean;
  confidence: number;
  reasons: string[];
  model: string;
  txHash: Hex | null;
}

export interface ReportRec {
  taskId: number;
  witness: Address;                  // kucuk harf
  status: ReportStatus;
  lockedReward: bigint;
  stake: bigint;
  contentHash: Hex | null;
  submittedAt: number | null;
  reputation: { approved: number; rejected: number };
  verification?: Verification;
  verifying?: boolean;               // AI su an calisiyor
  payout?: { paidToWitness: bigint; fee: bigint; txHash: Hex };
  slash?: { toTreasury: bigint; toHonestWitnesses: bigint; txHash: Hex };
  bonus?: { amount: bigint; txHash: Hex };
}

/** POST /reports ile gelen, zincir disinda tutulan rapor icerigi. Anahtar: contentHash. */
export interface UploadRec {
  contentHash: Hex;
  taskId: number;
  witness: Address;
  photoPath: string;                 // diskteki dosya
  photoUrl: string;
  photoSha256: string;
  lat: number;
  lng: number;
  capturedAt: number;                // ms
  captureSource: "in-app-camera" | "gallery";
  note: string;
  receivedAt: number;                // ms
}

/** Bir zincir isleminin olcumu (/stats icin): x402 odemesi, dogrulama ya da gorev acma. */
export interface PaymentRec {
  kind: "cache" | "verify" | "createTask";
  txHash: Hex | null;
  finalityMs: number;
  amount: bigint;
  gasUsed?: bigint;
  effectiveGasPrice?: bigint;
  at: number;
  payTo?: string;                    // x402: odemeyi alan tanik
}

/** /ask kaynagi: cevaba katkida bulunan onayli tanik raporu */
export interface AskSource {
  witnessName: string;
  submittedAt: number;
  contentHash: string;
  txHash: string;                    // dogrulama (verifyReport) tx'i
}

export interface PlanItem {
  topic: string;
  decision: "free" | "cache" | "task";
  locationSlug?: string;
  fieldQuestion?: string;            // task: tanıga sorulan soru
  status: "running" | "done" | "waiting_witnesses" | "failed";
  result?: string;                   // bu konudan cikan bulgu (kisa metin)
  error?: string;
  note?: string;                     // orn. onbellek alimi basarisiz oldu, goreve gecildi
  price?: string;                    // cache: odenen tutar
  paymentTxHash?: string;            // cache: x402 odeme tx'i
  finalityMs?: number;               // cache: odeme suresi; task: createTask suresi
  taskId?: number;
  createTxHash?: string;
  sources?: AskSource[];
}

export interface AskRec {
  askId: string;
  question: string;
  createdAt: number;
  planner: string;                   // plani ureten model ya da "kural"
  plan: PlanItem[];
  answer: { text: string; sources: AskSource[] } | null;
}

const reportKey = (taskId: number, witness: string) => `${taskId}:${witness.toLowerCase()}`;

export const store = {
  tasks: new Map<number, TaskRec>(),
  reports: new Map<string, ReportRec>(),
  uploads: new Map<string, UploadRec>(), // contentHash (kucuk harf) -> upload
  // Zincirde olmayan ve yeniden baslatmada kaybolmamasi gerekenler (persist.ts diske yazar):
  verifications: new Map<string, Verification>(), // `${taskId}:${witness}` -> AI karari
  summaries: new Map<string, string>(),
  asks: new Map<string, AskRec>(),           // `${taskId}:${witness}` -> fotograftan cikan kisa cevap
  payments: [] as PaymentRec[],
  currentBlock: 0n,

  getReport(taskId: number, witness: string) {
    return this.reports.get(reportKey(taskId, witness));
  },
  setReport(r: ReportRec) {
    this.reports.set(reportKey(r.taskId, r.witness), r);
  },
  reportsOf(taskId: number): ReportRec[] {
    return [...this.reports.values()].filter((r) => r.taskId === taskId);
  },
  uploadByHash(hash: string) {
    return this.uploads.get(hash.toLowerCase());
  },
};
