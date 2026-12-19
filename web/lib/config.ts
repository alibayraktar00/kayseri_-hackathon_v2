// Tarayıcıya giden ayarlar. NEXT_PUBLIC_ ile başlayanlar herkese açıktır: buraya gizli bilgi koyma.

export const config = {
  useMock: process.env.NEXT_PUBLIC_USE_MOCK !== "false",
  backendUrl: process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000",
  rpcUrl: process.env.NEXT_PUBLIC_MONAD_RPC ?? "",
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 10143),
  contractAddress: process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "",
  usdcAddress: process.env.NEXT_PUBLIC_USDC_ADDRESS ?? "",
  explorerUrl: process.env.NEXT_PUBLIC_EXPLORER_URL ?? "",
};

/** Monad'da blok süresi yaklaşık 0,3 saniye. */
export const BLOCK_MS = 300;
