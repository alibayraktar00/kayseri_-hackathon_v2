"use client";

import { config } from "@/lib/config";
import { usePoll } from "@/lib/hooks";
import { getEvents } from "@/lib/mock";
import { Tx } from "./Tx";

/** Zincirdeki olayların canlı akışı. Şimdilik sadece mock modda; gerçek modda backend'den gelecek. */
export function EventFeed() {
  const { data } = usePoll(async () => getEvents(), 700, config.useMock);
  if (!config.useMock) return null;
  return (
    <div className="card feed">
      <div className="feed-title">On-chain activity</div>
      {(data ?? []).length === 0 && <div className="muted small">No transactions yet.</div>}
      {(data ?? []).map((e) => (
        <div key={e.txHash} className="feed-row">
          <span className="feed-name">{e.name}</span>
          <span className="feed-detail">{e.detail}</span>
          <Tx hash={e.txHash} />
        </div>
      ))}
    </div>
  );
}
