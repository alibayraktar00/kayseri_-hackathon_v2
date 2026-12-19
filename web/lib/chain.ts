// Zincirden okuma bağlantısı (cüzdan gerekmez). RPC adresi .env'de yoksa
// viem'in Monad testnet tanımındaki varsayılan RPC kullanılır.
import { createPublicClient, http } from "viem";
import { monadTestnet } from "viem/chains";
import { config } from "./config";

export const chain = monadTestnet;

export const publicClient = createPublicClient({
  chain,
  transport: http(config.rpcUrl || undefined),
});

export const explorerUrl = config.explorerUrl || chain.blockExplorers.default.url;
