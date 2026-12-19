"use client";

import { useState } from "react";
import { shortAddr, usdc } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { connectWallet, txErrorMessage, usdcBalance, useWallet } from "@/lib/wallet";

/** Cüzdan bağla butonu + bağlıysa adres ve canlı USDC bakiyesi (videoda bakiyenin artışı görünsün). */
export function WalletButton() {
  const { address, wrongChain, connecting } = useWallet();
  const [error, setError] = useState<string | null>(null);
  const { data: balance } = usePoll(async () => (address ? usdcBalance(address) : null), 4000, address !== null);

  if (!address) {
    return (
      <>
        <button
          className="btn primary small-btn"
          disabled={connecting}
          onClick={() => connectWallet().then(() => setError(null), (e) => setError(txErrorMessage(e)))}
        >
          {connecting ? "Connecting…" : "Connect wallet"}
        </button>
        {error && <span className="pill bad" title={error}>{error}</span>}
      </>
    );
  }
  return (
    <>
      {wrongChain && <span className="pill bad">Switch to Monad Testnet</span>}
      <span className="pill">{balance !== null && balance !== undefined ? `${usdc(balance)} USDC` : "…"}</span>
      <span className="pill">{shortAddr(address)}</span>
    </>
  );
}
