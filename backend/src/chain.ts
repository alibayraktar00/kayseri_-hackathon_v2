// Zincir katmani: viem client'lari, olculu islem gonderme, kontrat okuma ve event indeksleyici.
//
// Akis: indeksleyici her ~400 ms'de yeni bloklarin event'lerini ceker. Her event'te ilgili
// gorev/rapor kontrattan YENIDEN OKUNUR (tek gercek kaynak zincir), event'ten sadece zincirde
// saklanmayan bilgiler alinir: tx hash'leri ve odenen/yakilan tutarlar.
// ReportSubmitted gelince "reportSubmitted" olayi yayinlanir; dogrulayici (ai/verifier.ts) bunu dinler.
import { EventEmitter } from "node:events";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeFunctionData,
  http,
  type Account,
  type Address,
  type Hex,
  type TransactionReceipt,
  type WalletClient,
  type Chain,
  type Transport,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry, monadTestnet } from "viem/chains";
import { cfg } from "./config";
import { erc20Abi, oradakiAdamAbi } from "./abi";
import { saveState } from "./persist";
import { store, STATUS_BY_INDEX, type ReportRec } from "./store";

// ------------------------------------------------------------------
// Client'lar
// ------------------------------------------------------------------

export const chain: Chain =
  cfg.chainId === monadTestnet.id
    ? monadTestnet
    : cfg.chainId === foundry.id
      ? foundry
      : defineChain({
          id: cfg.chainId,
          name: `chain-${cfg.chainId}`,
          nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
          rpcUrls: { default: { http: [cfg.rpcUrl] } },
        });

export const publicClient = createPublicClient({ chain, transport: http(cfg.rpcUrl), pollingInterval: 250 });

type Wallet = WalletClient<Transport, Chain, Account>;
const makeWallet = (pk?: Hex): Wallet | undefined =>
  pk ? createWalletClient({ account: privateKeyToAccount(pk), chain, transport: http(cfg.rpcUrl) }) : undefined;

export const verifierWallet = makeWallet(cfg.verifierPk);
export const agentWallet = makeWallet(cfg.agentPk);

export const explorerTx = (hash: string) => `${cfg.explorerUrl}/tx/${hash}`;

const contract = () => {
  if (!cfg.contractAddress) throw new Error("CONTRACT_ADDRESS .env'de yok (deploy sonrasi doldurulacak)");
  return cfg.contractAddress;
};

// ------------------------------------------------------------------
// Olculu islem gonderme
// ------------------------------------------------------------------

export interface SentTx {
  hash: Hex;
  receipt: TransactionReceipt;
  /** Imzali islemin gonderilmesinden makbuzun gelmesine kadar gecen sure */
  finalityMs: number;
  /** eth_sendRawTransactionSync ile mi olculdu? */
  sync: boolean;
}

// Ayni cuzdandan paralel gonderim nonce cakismasina yol acar: her cuzdan icin sira.
const queues = new Map<string, Promise<unknown>>();
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(key, next.catch(() => undefined));
  return next;
}

let syncSupported: boolean | undefined; // ilk denemede ogrenilir

function isMethodMissing(e: unknown): boolean {
  const msg = String((e as { message?: string })?.message ?? e).toLowerCase();
  return /method not found|not supported|does not exist|unsupported method|-32601|not available/.test(msg);
}

/**
 * Kontrat fonksiyonunu cagirir ve gonderim -> makbuz suresini olcer.
 * Once simulate eder (revert sebebi erken ve okunur gelsin), sonra islemi hazirlayip imzalar,
 * saati SADECE ag gidis-donusu icin baslatir. eth_sendRawTransactionSync varsa onu kullanir.
 */
export async function writeTimed(
  wallet: Wallet,
  call: { address: Address; abi: readonly unknown[]; functionName: string; args?: readonly unknown[] },
): Promise<SentTx> {
  return serial(wallet.account.address, async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = call as any;
    await publicClient.simulateContract({ ...c, account: wallet.account });
    const data = encodeFunctionData({ abi: c.abi, functionName: c.functionName, args: c.args });
    const prepared = await wallet.prepareTransactionRequest({ to: call.address, data, chain, account: wallet.account });
    const serialized = await wallet.signTransaction(prepared as never);

    if (syncSupported !== false) {
      const t0 = performance.now();
      try {
        const receipt = await publicClient.sendRawTransactionSync({ serializedTransaction: serialized });
        const finalityMs = Math.round(performance.now() - t0);
        syncSupported = true;
        if (receipt.status !== "success") throw new Error(`islem revert etti: ${receipt.transactionHash}`);
        return { hash: receipt.transactionHash, receipt, finalityMs, sync: true };
      } catch (e) {
        if (!isMethodMissing(e)) throw e;
        syncSupported = false;
        console.warn("[chain] eth_sendRawTransactionSync yok, makbuz beklenerek olculecek");
      }
    }
    const t0 = performance.now();
    const hash = await publicClient.sendRawTransaction({ serializedTransaction: serialized });
    const receipt = await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 100 });
    const finalityMs = Math.round(performance.now() - t0);
    if (receipt.status !== "success") throw new Error(`islem revert etti: ${hash}`);
    return { hash, receipt, finalityMs, sync: false };
  });
}

// ------------------------------------------------------------------
// Kontrat yazma (backend'in kendi cuzdanlariyla)
// ------------------------------------------------------------------

/** Dogrulayici cuzdaniyla AI kararini zincire yazar. */
export async function verifyReportOnChain(taskId: number, witness: Address, approved: boolean): Promise<SentTx> {
  if (!verifierWallet) throw new Error("VERIFIER_PK .env'de yok");
  return writeTimed(verifierWallet, {
    address: contract(),
    abi: oradakiAdamAbi,
    functionName: "verifyReport",
    args: [BigInt(taskId), witness, approved],
  });
}

export interface CreateTaskParams {
  locationId: Hex;
  question: string;
  startReward: bigint;
  rewardStepPerBlock: bigint;
  maxReward: bigint;
  witnessesNeeded: number;
  durationSeconds: number;
}

/** Ajan cuzdaniyla gorev acar. Butce icin USDC izni yetmiyorsa once approve eder. */
// Gorev acma sirali: ayni anda iki gorev acilirsa (orn. /ask iki konu icin) allowance kontrolu
// ve approve birbiriyle yarisir, ikinci createTask "allowance yetersiz" ile duser.
let createQueue: Promise<unknown> = Promise.resolve();
export function createTaskOnChain(p: CreateTaskParams): Promise<{ taskId: number; tx: SentTx; approveTx?: SentTx }> {
  const run = createQueue.then(() => createTaskNow(p));
  createQueue = run.catch(() => {});
  return run;
}

async function createTaskNow(p: CreateTaskParams): Promise<{ taskId: number; tx: SentTx; approveTx?: SentTx }> {
  if (!agentWallet) throw new Error("AGENT_PK .env'de yok");
  if (!cfg.usdcAddress) throw new Error("USDC_ADDRESS .env'de yok");
  const budget = p.maxReward * BigInt(p.witnessesNeeded);
  const allowance = await publicClient.readContract({
    address: cfg.usdcAddress, abi: erc20Abi, functionName: "allowance",
    args: [agentWallet.account.address, contract()],
  });
  let approveTx: SentTx | undefined;
  if (allowance < budget) {
    approveTx = await writeTimed(agentWallet, {
      address: cfg.usdcAddress, abi: erc20Abi, functionName: "approve", args: [contract(), budget],
    });
  }
  const tx = await writeTimed(agentWallet, {
    address: contract(),
    abi: oradakiAdamAbi,
    functionName: "createTask",
    args: [p.locationId, p.question, p.startReward, p.rewardStepPerBlock, p.maxReward, p.witnessesNeeded, BigInt(p.durationSeconds)],
  });
  // taskId'yi makbuzdaki TaskCreated log'undan al
  const created = await publicClient.getContractEvents({
    address: contract(), abi: oradakiAdamAbi, eventName: "TaskCreated",
    fromBlock: tx.receipt.blockNumber, toBlock: tx.receipt.blockNumber,
  });
  const mine = created.find((l) => l.transactionHash === tx.hash);
  if (!mine) throw new Error("TaskCreated event'i bulunamadi");
  const taskId = Number(mine.args.taskId);
  await refreshTask(taskId, tx.hash);
  for (const t of approveTx ? [approveTx, tx] : [tx]) {
    store.payments.push({ kind: "createTask", txHash: t.hash, finalityMs: t.finalityMs, amount: 0n,
      gasUsed: t.receipt.gasUsed, effectiveGasPrice: t.receipt.effectiveGasPrice, at: Date.now() });
  }
  saveState();
  return { taskId, tx, approveTx };
}

// ------------------------------------------------------------------
// Kontrat okuma -> store
// ------------------------------------------------------------------

export async function refreshTask(taskId: number, createTxHash?: Hex, createdBlock?: bigint): Promise<void> {
  const t = await publicClient.readContract({
    address: contract(), abi: oradakiAdamAbi, functionName: "getTask", args: [BigInt(taskId)],
  });
  const prev = store.tasks.get(taskId);
  let createdAt = prev?.createdAt ?? null;
  if (createdAt === null) {
    const block = await publicClient.getBlock({ blockNumber: createdBlock ?? t.startBlock });
    createdAt = Number(block.timestamp);
  }
  store.tasks.set(taskId, {
    taskId,
    question: t.question,
    locationId: t.locationId,
    asker: t.asker.toLowerCase() as Address,
    startReward: t.startReward,
    rewardStepPerBlock: t.rewardStepPerBlock,
    maxReward: t.maxReward,
    startBlock: t.startBlock,
    deadline: Number(t.deadline),
    witnessesNeeded: t.witnessesNeeded,
    activeCount: t.activeCount,
    approvedCount: t.approvedCount,
    closed: t.closed,
    createTxHash: createTxHash ?? prev?.createTxHash ?? null,
    createdAt,
    refundedToAsker: prev?.refundedToAsker,
  });
}

export async function refreshReport(taskId: number, witness: Address, patch: Partial<ReportRec> = {}): Promise<ReportRec> {
  const w = witness.toLowerCase() as Address;
  const [r, rep] = await Promise.all([
    publicClient.readContract({ address: contract(), abi: oradakiAdamAbi, functionName: "reports", args: [BigInt(taskId), w] }),
    publicClient.readContract({ address: contract(), abi: oradakiAdamAbi, functionName: "reputationOf", args: [w] }),
  ]);
  const [contentHash, lockedReward, stake, submittedAt, statusIdx] = r;
  const prev = store.getReport(taskId, w);
  const rec: ReportRec = {
    ...prev,
    ...patch,
    taskId,
    witness: w,
    status: STATUS_BY_INDEX[statusIdx] ?? "accepted",
    lockedReward,
    stake,
    contentHash: /^0x0+$/.test(contentHash) ? null : contentHash,
    submittedAt: submittedAt > 0n ? Number(submittedAt) : null,
    reputation: { approved: rep[0], rejected: rep[1] },
  };
  store.setReport(rec);
  return rec;
}

// ------------------------------------------------------------------
// Event indeksleyici
// ------------------------------------------------------------------

export const chainEvents = new EventEmitter();
export const indexer = { running: false, lastBlock: 0n, lastError: null as string | null };

const LOG_RANGE = 100n; // RPC'nin eth_getLogs blok araligi siniri icin parca boyu
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type OaLog = Awaited<ReturnType<typeof fetchLogs>>[number];
function fetchLogs(fromBlock: bigint, toBlock: bigint) {
  return publicClient.getContractEvents({ address: contract(), abi: oradakiAdamAbi, fromBlock, toBlock });
}

async function handle(log: OaLog): Promise<void> {
  const tx = log.transactionHash as Hex;
  switch (log.eventName) {
    case "TaskCreated":
      await refreshTask(Number(log.args.taskId), tx, log.blockNumber ?? undefined);
      break;
    case "TaskPricing":
      break; // getTask zaten iceriyor
    case "TaskAccepted":
      await refreshReport(Number(log.args.taskId), log.args.witness!);
      await refreshTask(Number(log.args.taskId));
      break;
    case "ReportSubmitted": {
      const taskId = Number(log.args.taskId);
      const rec = await refreshReport(taskId, log.args.witness!);
      await refreshTask(taskId);
      chainEvents.emit("reportSubmitted", { taskId, witness: rec.witness, contentHash: log.args.contentHash! });
      break;
    }
    case "ReportApproved":
      await refreshReport(Number(log.args.taskId), log.args.witness!, {
        payout: { paidToWitness: log.args.paidToWitness!, fee: log.args.fee!, txHash: tx },
      });
      await refreshTask(Number(log.args.taskId));
      break;
    case "StakeSlashed":
      await refreshReport(Number(log.args.taskId), log.args.witness!, {
        slash: { toTreasury: log.args.toTreasury!, toHonestWitnesses: log.args.toHonestWitnesses!, txHash: tx },
      });
      await refreshTask(Number(log.args.taskId));
      break;
    case "BonusPaid": {
      const r = store.getReport(Number(log.args.taskId), log.args.to!);
      if (r) store.setReport({ ...r, bonus: { amount: (r.bonus?.amount ?? 0n) + log.args.amount!, txHash: tx } });
      break; // alici gorevi acan ise (onayli tanik yoksa) rapor yok, atlanir
    }
    case "StakeReclaimed":
      await refreshReport(Number(log.args.taskId), log.args.witness!);
      await refreshTask(Number(log.args.taskId));
      break;
    case "TaskClosed": {
      const taskId = Number(log.args.taskId);
      await refreshTask(taskId);
      const t = store.tasks.get(taskId);
      if (t) t.refundedToAsker = (t.refundedToAsker ?? 0n) + log.args.refundedToAsker!;
      break;
    }
  }
}

/** Arka planda calisir; hata olursa loglar ve devam eder. */
export async function startIndexer(): Promise<void> {
  if (!cfg.contractAddress) {
    console.warn("[indexer] CONTRACT_ADDRESS yok: zincir dinlenmiyor (sadece bos listeler donecek)");
    return;
  }
  indexer.running = true;
  const head0 = await publicClient.getBlockNumber();
  let from = cfg.startBlock ?? (head0 > 2000n ? head0 - 2000n : 0n);
  console.log(`[indexer] ${cfg.contractAddress} dinleniyor, blok ${from}'dan itibaren`);

  for (;;) {
    try {
      const head = await publicClient.getBlockNumber();
      store.currentBlock = head;
      while (from <= head) {
        const to = from + LOG_RANGE - 1n < head ? from + LOG_RANGE - 1n : head;
        const logs = await fetchLogs(from, to);
        for (const log of logs) await handle(log);
        indexer.lastBlock = to;
        from = to + 1n;
      }
      indexer.lastError = null;
    } catch (e) {
      indexer.lastError = String((e as Error).message ?? e).slice(0, 300);
      console.error("[indexer]", indexer.lastError);
      await sleep(3000); // genel RPC 429 verirse yavasla
    }
    await sleep(cfg.indexerPollMs);
  }
}
