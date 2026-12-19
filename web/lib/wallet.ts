"use client";

// Tanığın tarayıcı cüzdanı (MetaMask vb.) ile bağlantı ve kontrat işlemleri.
// React'ten bağımsız küçük bir "store": durum değişince abonelere haber verir,
// ekranlar useWallet() ile bu durumu okur.

import { useSyncExternalStore } from "react";
import {
  BaseError,
  ContractFunctionRevertedError,
  createWalletClient,
  custom,
  type Address,
  type Hash,
  type WalletClient,
} from "viem";
import { erc20Abi, oradakiAdamAbi } from "./abi";
import { chain, publicClient } from "./chain";
import { config } from "./config";

interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, fn: (...args: unknown[]) => void): void;
}
declare global {
  interface Window {
    ethereum?: Eip1193;
  }
}

interface WalletState {
  address: Address | null;
  wrongChain: boolean;
  connecting: boolean;
}

let state: WalletState = { address: null, wrongChain: false, connecting: false };
let client: WalletClient | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<WalletState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useWallet(): WalletState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

const CHAIN_HEX = `0x${chain.id.toString(16)}`;

/** Cüzdanı Monad testnet'e geçirir; ağ cüzdanda tanımlı değilse önce ekler. */
async function ensureChain(eth: Eip1193) {
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
  } catch (e) {
    if ((e as { code?: number }).code !== 4902) throw e; // 4902 = ağ tanımlı değil
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: CHAIN_HEX,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [config.rpcUrl || chain.rpcUrls.default.http[0]],
          blockExplorerUrls: [chain.blockExplorers.default.url],
        },
      ],
    });
  }
}

export async function connectWallet(): Promise<void> {
  const eth = window.ethereum;
  if (!eth) throw new Error("No browser wallet found. Install MetaMask (or another EVM wallet).");
  set({ connecting: true });
  try {
    const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
    await ensureChain(eth);
    client = createWalletClient({ chain, transport: custom(eth) });
    set({ address: accounts[0].toLowerCase() as Address, wrongChain: false });

    eth.on?.("accountsChanged", (...args) => {
      const list = args[0] as Address[];
      set({ address: list[0] ? (list[0].toLowerCase() as Address) : null });
    });
    eth.on?.("chainChanged", (...args) => {
      set({ wrongChain: Number(args[0]) !== chain.id });
    });
  } finally {
    set({ connecting: false });
  }
}

/** Kullanıcıya gösterilecek kısa hata mesajı (revert sebebi dahil). */
export function txErrorMessage(e: unknown): string {
  if (e instanceof BaseError) {
    const revert = e.walk((err) => err instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.reason) return `Contract: ${revert.reason}`;
    if (e.shortMessage.toLowerCase().includes("user rejected")) return "Transaction rejected in wallet";
    return e.shortMessage;
  }
  return e instanceof Error ? e.message : String(e);
}

export type TxStep = { label: string; hash?: Hash; confirmedMs?: number };

function requireReady(): { wallet: WalletClient; account: Address; contract: Address } {
  if (!client || !state.address) throw new Error("Connect your wallet first");
  if (state.wrongChain) throw new Error("Switch your wallet to Monad Testnet");
  if (!config.contractAddress) throw new Error("NEXT_PUBLIC_CONTRACT_ADDRESS is not set");
  return { wallet: client, account: state.address, contract: config.contractAddress as Address };
}

/**
 * `write` işlemi önce simüle eder (revert edecekse cüzdan hiç açılmadan sebebi görünür),
 * sonra imzalatır. Burada makbuz gelene kadar beklenir ve gönderimden makbuza geçen süre ölçülür.
 */
async function send(label: string, onStep: (s: TxStep) => void, write: () => Promise<Hash>): Promise<Hash> {
  onStep({ label: `${label}: confirm in wallet…` });
  const hash = await write();
  const t0 = performance.now();
  onStep({ label: `${label}: waiting for Monad…`, hash });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 100 });
  if (receipt.status !== "success") throw new Error(`${label} reverted`);
  const confirmedMs = Math.round(performance.now() - t0);
  onStep({ label: `${label}: confirmed in ${confirmedMs} ms`, hash, confirmedMs });
  return hash;
}

/** Teminat için USDC izni (gerekirse) + acceptTask. */
export async function acceptTaskOnChain(taskId: number, onStep: (s: TxStep) => void): Promise<Hash> {
  const { wallet, account, contract } = requireReady();
  const usdcAddr = config.usdcAddress as Address;
  if (!usdcAddr) throw new Error("NEXT_PUBLIC_USDC_ADDRESS is not set");

  const stake = await publicClient.readContract({ address: contract, abi: oradakiAdamAbi, functionName: "witnessStake" });
  const allowance = await publicClient.readContract({
    address: usdcAddr,
    abi: erc20Abi,
    functionName: "allowance",
    args: [account, contract],
  });
  if (allowance < stake) {
    await send("Approve stake", onStep, async () => {
      const { request } = await publicClient.simulateContract({
        account,
        address: usdcAddr,
        abi: erc20Abi,
        functionName: "approve",
        args: [contract, stake],
      });
      return wallet.writeContract(request);
    });
  }
  return send("Accept task", onStep, async () => {
    const { request } = await publicClient.simulateContract({
      account,
      address: contract,
      abi: oradakiAdamAbi,
      functionName: "acceptTask",
      args: [BigInt(taskId)],
    });
    return wallet.writeContract(request);
  });
}

export async function submitReportOnChain(
  taskId: number,
  contentHash: Hash,
  onStep: (s: TxStep) => void,
): Promise<Hash> {
  const { wallet, account, contract } = requireReady();
  return send("Submit report", onStep, async () => {
    const { request } = await publicClient.simulateContract({
      account,
      address: contract,
      abi: oradakiAdamAbi,
      functionName: "submitReport",
      args: [BigInt(taskId), contentHash],
    });
    return wallet.writeContract(request);
  });
}

export async function usdcBalance(address: Address): Promise<bigint> {
  if (!config.usdcAddress) return 0n;
  return publicClient.readContract({
    address: config.usdcAddress as Address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address],
  });
}
