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

// Monad dokümanındaki testnet explorer'ı (viem'in varsayılanı farklı: docs/arayuz.md §1)
export const explorerUrl = config.explorerUrl || "https://testnet.monadvision.com";
