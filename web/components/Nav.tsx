"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { config } from "@/lib/config";
import { usdc } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { getPlatformEarned } from "@/lib/mock";
import { WalletButton } from "./WalletButton";

const LINKS = [
  { href: "/", label: "Ask the agent" },
  { href: "/witness", label: "Witness app" },
];

export function Nav() {
  const path = usePathname();
  const { data: earned } = usePoll(async () => getPlatformEarned(), 1000, config.useMock);
  return (
    <header className="nav">
      <Link href="/" className="brand">
        BeenThere <span className="brand-sub">AI knows the past. We know the present.</span>
      </Link>
      <nav>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={path === l.href ? "active" : ""}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="nav-right">
        {config.useMock ? (
          <>
            <span className="pill">platform earned {usdc(earned ?? "0")} USDC</span>
            <span className="pill warn" title="Data is simulated in the browser. Set NEXT_PUBLIC_USE_MOCK=false for testnet.">
              DEMO MODE · simulated data
            </span>
          </>
        ) : (
          <WalletButton />
        )}
      </div>
    </header>
  );
}
