// Yerel anvil scriptleri icin tanik yardimcilari (kabul, rapor yukleme, submitReport).
import { createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { cfg } from "../src/config";
import { erc20Abi, oradakiAdamAbi } from "../src/abi";
import { chain, createTaskOnChain, publicClient } from "../src/chain";
import { bySlug } from "../src/locations";

export const API = cfg.publicUrl;
export const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} yok`);
  return v as Hex;
};

// 1x1 piksel gecerli bir JPEG (sadece yukleme hattini denemek icin)
const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

export async function waitFor<T>(label: string, fn: () => Promise<T | undefined>, timeoutMs = 30_000): Promise<T> {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`zaman asimi: ${label}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}

export const getTask = async (id: number) => (await fetch(`${API}/tasks/${id}`)).json();

export async function asWitness(pk: Hex) {
  const wallet = createWalletClient({ account: privateKeyToAccount(pk), chain, transport: http(cfg.rpcUrl) });
  const addr = wallet.account.address.toLowerCase();
  const send = async (fn: () => Promise<Hex>) => publicClient.waitForTransactionReceipt({ hash: await fn() });
  return {
    addr,
    async accept(taskId: number) {
      await send(() => wallet.writeContract({ address: cfg.usdcAddress!, abi: erc20Abi, functionName: "approve", args: [cfg.contractAddress!, 10n ** 12n] }));
      await send(() => wallet.writeContract({ address: cfg.contractAddress!, abi: oradakiAdamAbi, functionName: "acceptTask", args: [BigInt(taskId)] }));
    },
    async report(taskId: number, source: "in-app-camera" | "gallery", lat: number, lng: number) {
      const form = new FormData();
      form.set("taskId", String(taskId));
      form.set("witness", addr);
      form.set("photo", new Blob([TINY_JPEG], { type: "image/jpeg" }), "photo.jpg");
      form.set("lat", String(lat));
      form.set("lng", String(lng));
      form.set("capturedAt", String(Date.now()));
      form.set("captureSource", source);
      form.set("note", "duman testi");
      const res = await fetch(`${API}/reports`, { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(JSON.stringify(body));
      await send(() => wallet.writeContract({ address: cfg.contractAddress!, abi: oradakiAdamAbi, functionName: "submitReport", args: [BigInt(taskId), body.contentHash] }));
      return body.contentHash as Hex;
    },
  };
}
