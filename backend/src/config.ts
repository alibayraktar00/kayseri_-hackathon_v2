// Butun ayarlar tek yerden: .env okunur, tiplenir, eksikler erken soylenir.
// Varsayilan dosya backend/.env. Yerel anvil icin: ENV_FILE=.env.anvil npm run dev
// Ozel anahtarlar burada sadece okunur; hicbir yere loglanmaz.
import { config as loadEnv } from "dotenv";
import { getAddress, isAddress, type Address, type Hex } from "viem";

loadEnv({ path: process.env.ENV_FILE ?? ".env", quiet: true });

const env = (k: string, def = ""): string => (process.env[k] ?? def).trim();

function optAddress(k: string): Address | undefined {
  const v = env(k);
  if (!v) return undefined;
  if (!isAddress(v)) throw new Error(`${k} gecerli bir adres degil`);
  return getAddress(v);
}

function optPk(k: string): Hex | undefined {
  const v = env(k);
  if (!v) return undefined;
  if (!/^0x[0-9a-fA-F]{64}$/.test(v)) throw new Error(`${k} 0x ile baslayan 64 hex karakter olmali`);
  return v as Hex;
}

/** Tanik adresi -> ekranda gorunecek isim (HACER_ADDRESS, HUSNU_ADDRESS, MURAT_ADDRESS) */
function witnessNames(): Map<string, string> {
  const m = new Map<string, string>();
  const pairs: [string, string][] = [
    ["HACER_ADDRESS", "Hacer Hanım"],
    ["HUSNU_ADDRESS", "Hüsnü"],
    ["MURAT_ADDRESS", "Murat"],
  ];
  for (const [k, name] of pairs) {
    const a = optAddress(k);
    if (a) m.set(a.toLowerCase(), name);
  }
  return m;
}

export const cfg = {
  port: Number(env("PORT", "4000")),
  publicUrl: env("PUBLIC_URL", `http://localhost:${env("PORT", "4000")}`).replace(/\/$/, ""),

  // Zincir
  rpcUrl: env("MONAD_TESTNET_RPC", "https://testnet-rpc.monad.xyz"),
  chainId: Number(env("CHAIN_ID", "10143")),
  contractAddress: optAddress("CONTRACT_ADDRESS"),
  /** Event'leri bu bloktan itibaren tara (deploy blogu). Bos ise son ~2000 blok. */
  startBlock: env("CONTRACT_START_BLOCK") ? BigInt(env("CONTRACT_START_BLOCK")) : undefined,
  usdcAddress: optAddress("USDC_ADDRESS"),
  treasuryAddress: optAddress("TREASURY_ADDRESS"),
  agentPk: optPk("AGENT_PK"),
  verifierPk: optPk("VERIFIER_PK"),
  explorerUrl: env("EXPLORER_URL", "https://testnet.monadvision.com").replace(/\/$/, ""),

  // x402
  facilitatorUrl: env("X402_FACILITATOR_URL", "https://x402-facilitator.molandak.org"),
  x402Network: env("X402_NETWORK", "eip155:10143"),
  cachePrice: BigInt(env("CACHE_PRICE", "5000")), // 0,005 USDC
  /** x402 odemesi her zaman Monad testnet USDC ile (kontrat anvil'de olsa bile). Rehber + zincirde dogrulandi. */
  x402Asset: (env("X402_USDC_ADDRESS", "0x534b2f3A21130d7a60830c2Df862319e593943A3")) as `0x${string}`,
  x402RpcUrl: env("X402_RPC_URL", "https://testnet-rpc.monad.xyz"),
  cacheTtlSeconds: Number(env("CACHE_TTL_SECONDS", "900")),

  // /ask'in actigi gorev (USDC 6 ondalik tam sayi). Varsayilan: 0,02'den baslar, blok basina +0,0005,
  // en fazla 0,10; 2 tanik -> 0,20 USDC kilitlenir; 10 dakika.
  task: {
    startReward: BigInt(env("TASK_START_REWARD", "20000")),
    rewardStepPerBlock: BigInt(env("TASK_REWARD_STEP", "500")),
    maxReward: BigInt(env("TASK_MAX_REWARD", "100000")),
    witnessesNeeded: Number(env("TASK_WITNESSES", "2")),
    durationSeconds: Number(env("TASK_DURATION_SECONDS", "600")),
  },
  /** /stats'ta Ethereum karsilastirmasi icin (bos ise karsilastirma yapilmaz, tahmin uretilmez) */
  ethRpcUrl: env("ETH_RPC_URL"),

  // AI
  aiProvider: (env("AI_PROVIDER", "gemini") === "claude" ? "claude" : "gemini") as "gemini" | "claude",
  geminiApiKey: env("GEMINI_API_KEY"),
  anthropicApiKey: env("ANTHROPIC_API_KEY"),
  verifierModel: env("VERIFIER_MODEL"),
  lightModel: env("LIGHT_MODEL"),
  aiMock: env("AI_MOCK", "false") === "true",

  // Dogrulayici kod kontrolleri
  gpsMaxMeters: Number(env("GPS_MAX_METERS", "1500")),
  /** Fotograf cekilis zamani ile gorev baslangici arasinda izin verilen saat kaymasi (ms) */
  clockSkewMs: Number(env("CLOCK_SKEW_MS", "120000")),

  witnessNames: witnessNames(),
  /** genel testnet RPC hiz siniri (429) icin: tur basina 2 istek */
  indexerPollMs: Number(env("INDEXER_POLL_MS", "1000")),
};

export type Config = typeof cfg;
