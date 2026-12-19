// docs/arayuz.md §2 ve §3'teki şekiller. Tutarlar 6 ondalıklı USDC, string.

export type ReportStatus =
  | "accepted"
  | "pending"
  | "approved"
  | "rejected"
  | "noshow"
  | "released";

export interface Task {
  taskId: number;
  question: string;
  locationId: string;
  locationSlug: string;
  locationLabel: string;
  asker: string;
  startReward: string;
  rewardStepPerBlock: string;
  maxReward: string;
  startBlock: number;
  currentBlock: number;
  currentReward: string;
  deadline: number;
  witnessesNeeded: number;
  activeCount: number;
  approvedCount: number;
  closed: boolean;
  createTxHash: string;
}

export interface Verification {
  approved: boolean;
  confidence: number;
  reasons: string[];
  model: string;
  txHash: string;
}

export interface Report {
  taskId: number;
  witness: string;
  witnessName: string;
  status: ReportStatus;
  lockedReward: string;
  stake: string;
  contentHash: string | null;
  photoUrl: string | null;
  submittedAt: number | null;
  reputation: { approved: number; rejected: number };
  verification?: Verification;
  payout?: { paidToWitness: string; fee: string; txHash: string };
  slash?: { toTreasury: string; toHonestWitnesses: string; txHash: string };
  bonus?: { amount: string; txHash: string };
}

export interface TaskDetail extends Task {
  reports: Report[];
  refundedToAsker?: string;
}

export type PlanDecision = "free" | "cache" | "task";

export interface PlanItem {
  topic: string;
  decision: PlanDecision;
  /** docs/arayuz.md §3: running → done | waiting_witnesses | failed */
  status: "running" | "done" | "waiting_witnesses" | "failed";
  /** status "failed" ise sebep */
  error?: string;
  /** adımın kısa sonucu (backend doldurursa) */
  result?: string;
  locationSlug?: string;
  taskId?: number;
  price?: string;
  paymentTxHash?: string;
  finalityMs?: number;
}

export interface AskResponse {
  askId: string;
  question: string;
  plan: PlanItem[];
  answer: null | {
    text: string;
    sources: {
      witnessName: string;
      submittedAt: number;
      contentHash: string;
      txHash: string;
    }[];
  };
}

export interface ReportInput {
  taskId: number;
  witness: string;
  photo: Blob;
  lat: number;
  lng: number;
  capturedAt: number;
  captureSource: "in-app-camera" | "gallery";
  note?: string;
}
