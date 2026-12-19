// Backend ve kontrat hazır olana kadar kullanılan sahte (mock) katman.
// Para hesapları contracts/src/OradakiAdam.sol ile birebir aynı: kabul, onay, ret,
// ceza (slashing), kapanış ve bonus dağıtımı aynı formüllerle yapılır.
// Böylece gerçek kontrata geçtiğimizde ekrandaki rakamlar değişmez.

import { keccak256, toHex } from "viem";
import { BLOCK_MS } from "./config";
import { rewardAt } from "./reward";
import type {
  AskResponse,
  PlanItem,
  Report,
  ReportInput,
  TaskDetail,
} from "./types";

// ---- Sabitler (docs/kontrat-tasarimi.md demo değerleri) ----
const FEE_BPS = 1000n; // %10
const WITNESS_STAKE = 500_000n; // 0,50 USDC
const AGENT = "0xa9e1000000000000000000000000000000a9e17";

export const DEMO_WITNESSES = [
  { address: "0x4ac3000000000000000000000000000000004ac3", name: "Hacer" },
  { address: "0x8f5e000000000000000000000000000000008f5e", name: "Hüsnü" },
  { address: "0x2b7d000000000000000000000000000000002b7d", name: "Murat" },
] as const;

const reputation: Record<string, { approved: number; rejected: number }> = {
  [DEMO_WITNESSES[0].address]: { approved: 12, rejected: 0 },
  [DEMO_WITNESSES[1].address]: { approved: 3, rejected: 5 },
  [DEMO_WITNESSES[2].address]: { approved: 7, rejected: 0 },
};

// ---- Sahte zincir: her 300 ms'de bir blok ----
const t0 = Date.now();
const BASE_BLOCK = 48_210_400;
export function mockBlock(): number {
  return BASE_BLOCK + Math.floor((Date.now() - t0) / BLOCK_MS);
}

function fakeTx(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

export interface ChainEvent {
  at: number; // ms
  name: string;
  detail: string;
  txHash: string;
}

// ---- Durum ----
interface TaskState {
  detail: TaskDetail;
  escrow: bigint;
  reserved: bigint;
  bonusPool: bigint;
  approvedList: string[];
  createdAt: number; // unix saniye
}

const state = {
  nextTaskId: 3,
  tasks: new Map<number, TaskState>(),
  asks: new Map<string, AskResponse>(),
  events: [] as ChainEvent[],
  platformEarned: 0n,
};

function emit(name: string, detail: string): string {
  const txHash = fakeTx();
  state.events.unshift({ at: Date.now(), name, detail, txHash });
  return txHash;
}

function nameOf(address: string): string {
  return DEMO_WITNESSES.find((w) => w.address === address)?.name ?? address;
}

// ---- Kontrat fonksiyonlarının taklidi ----

function createTask(question: string, slug: string, label: string): TaskState {
  const taskId = state.nextTaskId++;
  const startReward = 20_000n;
  const step = 500n;
  const maxReward = 100_000n;
  const needed = 2;
  const now = Math.floor(Date.now() / 1000);
  const txHash = emit("TaskCreated", `Task #${taskId}: ${question} · budget ${maxReward * BigInt(needed)} locked`);
  const t: TaskState = {
    detail: {
      taskId,
      question,
      locationId: keccak256(toHex(slug)),
      locationSlug: slug,
      locationLabel: label,
      asker: AGENT,
      startReward: startReward.toString(),
      rewardStepPerBlock: step.toString(),
      maxReward: maxReward.toString(),
      startBlock: mockBlock(),
      currentBlock: mockBlock(),
      currentReward: startReward.toString(),
      deadline: now + 600,
      witnessesNeeded: needed,
      activeCount: 0,
      approvedCount: 0,
      closed: false,
      createTxHash: txHash,
      reports: [],
    },
    escrow: maxReward * BigInt(needed),
    reserved: 0n,
    bonusPool: 0n,
    approvedList: [],
    createdAt: now,
  };
  state.tasks.set(taskId, t);
  return t;
}

function getState(taskId: number): TaskState {
  const t = state.tasks.get(taskId);
  if (!t) throw new Error("Task not found");
  return t;
}

function findReport(t: TaskState, witness: string): Report | undefined {
  return t.detail.reports.find((r) => r.witness === witness);
}

export function acceptTask(taskId: number, witness: string): Report {
  const t = getState(taskId);
  const d = t.detail;
  if (d.closed || Date.now() / 1000 > d.deadline) throw new Error("Task is closed");
  if (d.activeCount >= d.witnessesNeeded) throw new Error("All witness slots are taken");
  if (findReport(t, witness)) throw new Error("You already took this task");

  const reward = rewardAt(d, mockBlock());
  t.reserved += reward;
  d.activeCount += 1;
  const report: Report = {
    taskId,
    witness,
    witnessName: nameOf(witness),
    status: "accepted",
    lockedReward: reward.toString(),
    stake: WITNESS_STAKE.toString(),
    contentHash: null,
    photoUrl: null,
    submittedAt: null,
    reputation: reputation[witness] ?? { approved: 0, rejected: 0 },
  };
  d.reports.push(report);
  emit("TaskAccepted", `${report.witnessName} locked ${reward} reward, staked ${WITNESS_STAKE}`);
  return report;
}

async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return toHex(new Uint8Array(digest)).slice(2); // backend ile aynı: 0x'siz, küçük harf hex
}

/** POST /reports + submitReport() birlikte. Hash formülü docs/arayuz.md ile aynı. */
export async function submitReport(input: ReportInput): Promise<{ contentHash: string }> {
  const t = getState(input.taskId);
  const r = findReport(t, input.witness);
  if (!r || r.status !== "accepted") throw new Error("Accept the task first");

  const photoSha256 = await sha256Hex(input.photo);
  const contentHash = keccak256(
    toHex(
      JSON.stringify({
        taskId: input.taskId,
        witness: input.witness.toLowerCase(),
        photoSha256,
        lat: input.lat,
        lng: input.lng,
        capturedAt: input.capturedAt,
        note: input.note ?? "",
      }),
    ),
  );
  r.contentHash = contentHash;
  r.photoUrl = URL.createObjectURL(input.photo);
  r.submittedAt = Math.floor(Date.now() / 1000);
  r.status = "pending";
  emit("ReportSubmitted", `${r.witnessName} · hash ${contentHash.slice(0, 10)}…`);

  // Doğrulayıcı servisin yaptığı işi taklit et (gerçekte backend + AI modeli)
  setTimeout(() => verify(t, r, input), 2500);
  return { contentHash };
}

/** Backend'deki kod kontrollerinin aynısı; gerçek modelin yerine sabit sebepler. */
function verify(t: TaskState, r: Report, input: ReportInput) {
  const reasons: string[] = [];
  let ok = true;
  if (input.captureSource !== "in-app-camera") {
    ok = false;
    reasons.push("Photo was not taken with the in-app camera (uploaded from gallery)");
  }
  if (input.capturedAt / 1000 < t.createdAt) {
    ok = false;
    reasons.push("Photo was captured before the task was opened");
  }
  if (!ok) {
    reasons.push("Shows an empty room, but the other witnesses' fresh photos show it full");
  } else {
    reasons.push("Location matches the task (within 150 m)");
    reasons.push("Captured after the task opened, with the in-app camera");
    reasons.push("Scene is consistent with the other witness reports");
  }
  const txHash = verifyReport(t, r, ok);
  r.verification = {
    approved: ok,
    confidence: ok ? 0.93 : 0.97,
    reasons,
    model: "mock (AI_MOCK)",
    txHash,
  };
}

function verifyReport(t: TaskState, r: Report, approved: boolean): string {
  const d = t.detail;
  if (approved) {
    const reward = BigInt(r.lockedReward);
    const fee = (reward * FEE_BPS) / 10_000n;
    const payout = reward - fee + BigInt(r.stake);
    r.status = "approved";
    t.reserved -= reward;
    t.escrow -= reward;
    d.approvedCount += 1;
    t.approvedList.push(r.witness);
    r.reputation = { ...r.reputation, approved: r.reputation.approved + 1 };
    state.platformEarned += fee;
    const txHash = emit("ReportApproved", `${r.witnessName} paid ${payout} (reward − 10% fee + stake back) · fee ${fee}`);
    r.payout = { paidToWitness: payout.toString(), fee: fee.toString(), txHash };
    if (!d.closed && d.approvedCount === d.witnessesNeeded) close(t);
    return txHash;
  }
  r.status = "rejected";
  r.reputation = { ...r.reputation, rejected: r.reputation.rejected + 1 };
  freeSlot(t, BigInt(r.lockedReward));
  return slash(t, r);
}

function freeSlot(t: TaskState, locked: bigint) {
  t.reserved -= locked;
  t.detail.activeCount -= 1;
  if (t.detail.closed && locked > 0n) {
    t.escrow -= locked;
    emit("Refund", `${locked} returned to the agent`);
  }
}

function slash(t: TaskState, r: Report): string {
  const stake = BigInt(r.stake);
  const toTreasury = stake / 2n;
  const toHonest = stake - toTreasury;
  t.bonusPool += toHonest;
  state.platformEarned += toTreasury;
  const txHash = emit("StakeSlashed", `${r.witnessName} lost ${stake}: ${toTreasury} to platform, ${toHonest} to honest witnesses`);
  r.slash = { toTreasury: toTreasury.toString(), toHonestWitnesses: toHonest.toString(), txHash };
  if (t.detail.closed) distributeBonus(t);
  return txHash;
}

function close(t: TaskState) {
  t.detail.closed = true;
  const refund = t.escrow - t.reserved;
  t.escrow = t.reserved;
  t.detail.refundedToAsker = refund.toString();
  emit("TaskClosed", `Task #${t.detail.taskId} closed · ${refund} unused budget refunded to the agent`);
  distributeBonus(t);
}

function distributeBonus(t: TaskState) {
  const pool = t.bonusPool;
  if (pool === 0n) return;
  t.bonusPool = 0n;
  const list = t.approvedList;
  if (list.length === 0) {
    emit("BonusPaid", `${pool} returned to the agent`);
    return;
  }
  const n = BigInt(list.length);
  const share = pool / n;
  list.forEach((w, i) => {
    const amount = i === list.length - 1 ? pool - share * (n - 1n) : share;
    const txHash = emit("BonusPaid", `${nameOf(w)} received ${amount} bonus from the slashed stake`);
    const r = findReport(t, w);
    if (r) r.bonus = { amount: amount.toString(), txHash };
  });
}

// ---- Okuma (GET endpoint'lerinin taklidi) ----

function snapshot(t: TaskState): TaskDetail {
  const block = mockBlock();
  return {
    ...t.detail,
    currentBlock: block,
    currentReward: rewardAt(t.detail, block).toString(),
    reports: t.detail.reports.map((r) => ({ ...r })),
  };
}

export function listTasks(): TaskDetail[] {
  return [...state.tasks.values()].map(snapshot).reverse();
}

export function getTask(taskId: number): TaskDetail {
  return snapshot(getState(taskId));
}

export function getEvents(): ChainEvent[] {
  return state.events.slice(0, 30);
}

export function getPlatformEarned(): string {
  return state.platformEarned.toString();
}

export function seedDemoTask(): TaskDetail {
  const t = createTask("Is Seminar Room A empty right now?", "seminer-a", "Seminar Room A");
  return snapshot(t);
}

// ---- Kullanıcı akışı (POST /ask, GET /ask/:id) ----

export function ask(question: string): AskResponse {
  const task = createTask("Is Seminar Room A empty right now?", "seminer-a", "Seminar Room A");
  emit("x402 payment", `Agent bought cached "Seminar Room B" report · 5000 paid directly to Hacer`);
  const plan: PlanItem[] = [
    { topic: "Room schedule: no classes booked on Saturday", decision: "free", status: "done" },
    {
      topic: "Seminar Room B (verified 6 min ago)",
      decision: "cache",
      locationSlug: "seminer-b",
      status: "done",
      price: "5000",
      paymentTxHash: fakeTx(),
      finalityMs: 640,
    },
    {
      topic: "Seminar Room A, right now",
      decision: "task",
      locationSlug: "seminer-a",
      status: "waiting_witnesses",
      taskId: task.detail.taskId,
    },
  ];
  const askId = `a${state.asks.size + 1}`;
  const res: AskResponse = { askId, question, plan, answer: null };
  state.asks.set(askId, res);
  return res;
}

export function getAsk(askId: string): AskResponse {
  const a = state.asks.get(askId);
  if (!a) throw new Error("Ask not found");
  const plan = a.plan.map((p) => {
    if (p.decision !== "task" || p.taskId === undefined) return p;
    const closed = getState(p.taskId).detail.closed;
    return { ...p, status: closed ? ("done" as const) : ("waiting_witnesses" as const) };
  });
  const taskItem = plan.find((p) => p.decision === "task");
  let answer: AskResponse["answer"] = null;
  if (taskItem?.taskId !== undefined && taskItem.status === "done") {
    const t = getState(taskItem.taskId);
    const approved = t.detail.reports.filter((r) => r.status === "approved");
    answer = {
      text: "Don't go. The schedule says Seminar Room A is free on Saturday, but witnesses photographed it a few minutes ago: it's packed, a hackathon is running there. Seminar Room B is busy too. Find another place to study.",
      sources: approved.map((r) => ({
        witnessName: r.witnessName,
        submittedAt: r.submittedAt ?? 0,
        contentHash: r.contentHash ?? "",
        txHash: r.payout?.txHash ?? "",
      })),
    };
  }
  return { ...a, plan, answer };
}
