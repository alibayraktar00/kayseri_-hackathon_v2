// Monad x402 rehberindeki ornegin (https://docs.monad.xyz/guides/x402-guide) Express hali.
// Tek surecte: $0.001 isteyen bir sunucu (payTo = treasury) + agent cuzdaniyla odeyen alici.
//   npx tsx scripts/x402-ornek.ts
// Gerekli: backend/.env'de AGENT_PK ve TREASURY_ADDRESS; agent'ta testnet USDC (gas facilitator'dan).
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { x402Client } from "@x402/core/client";
import { ExactEvmScheme as ServerScheme } from "@x402/evm/exact/server";
import { ExactEvmScheme as ClientScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment, decodePaymentResponseHeader } from "@x402/fetch";
import { privateKeyToAccount } from "viem/accounts";
import { cfg } from "../src/config";

const MONAD = "eip155:10143";
const USDC = "0x534b2f3A21130d7a60830c2Df862319e593943A3"; // rehberdeki ve zincirde dogruladigimiz adres

// --- sunucu (rehber: ExactEvmScheme + registerMoneyParser, USDC EIP-712 alani "USDC"/"2") ---
const scheme = new ServerScheme();
scheme.registerMoneyParser(async (amount, network) => {
  if (network !== MONAD) return null;
  const atomic = BigInt(Math.round(Number(amount) * 1e6)).toString(); // rehberdeki donusum; sadece bu ornekte
  return { amount: atomic, asset: USDC, extra: { name: "USDC", version: "2" } };
});
const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: cfg.facilitatorUrl })).register(MONAD, scheme);

const app = express();
app.use(
  paymentMiddleware(
    { "GET /premium": { accepts: { scheme: "exact", network: MONAD, payTo: cfg.treasuryAddress!, price: "$0.001" }, description: "x402 ornek" } },
    server,
  ),
);
app.get("/premium", (_req, res) => res.json({ mesaj: "odeme alindi, icerik burada" }));
const srv = app.listen(4021);
await new Promise((r) => setTimeout(r, 1500));

// --- alici ---
const account = privateKeyToAccount(cfg.agentPk!);
const client = new x402Client().register(MONAD, new ClientScheme(account));
const payFetch = wrapFetchWithPayment(fetch, client);

const first = await fetch("http://localhost:4021/premium");
console.log("odemesiz istek:", first.status);
const t0 = Date.now();
const res = await payFetch("http://localhost:4021/premium");
const ms = Date.now() - t0;
console.log("odemeli istek:", res.status, `${ms} ms`, await res.text());
const pr = res.headers.get("PAYMENT-RESPONSE");
if (pr) console.log("odeme sonucu:", decodePaymentResponseHeader(pr));
srv.close();
process.exit(0);
