"use client";

import { useParams } from "next/navigation";
import { EventFeed } from "@/components/EventFeed";
import { ReportCard } from "@/components/ReportCard";
import { RewardTicker } from "@/components/RewardTicker";
import { Tx } from "@/components/Tx";
import { api } from "@/lib/api";
import { usdc } from "@/lib/format";
import { usePoll } from "@/lib/hooks";

/** Ekran 3: Görevin doğrulama panosu. Hangi tanık ne aldı, kim neden reddedildi. */
export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const taskId = Number(id);
  const { data: task, error } = usePoll(() => api.getTask(taskId), 1000);

  if (error) return <div className="error">{error}</div>;
  if (!task) return <div className="muted">Loading…</div>;

  return (
    <>
      <div className="muted small">
        Task #{task.taskId} · {task.locationLabel}
      </div>
      <h1>{task.question}</h1>
      <p className="lead">
        Budget locked in escrow: {usdc(BigInt(task.maxReward) * BigInt(task.witnessesNeeded))} USDC · {task.approvedCount}/
        {task.witnessesNeeded} witnesses verified · <Tx hash={task.createTxHash} />
      </p>

      <div className="grid two">
        <div>
          {task.closed ? (
            <div className="card answer" style={{ marginBottom: 16 }}>
              <strong>✅ Task closed.</strong>{" "}
              <span className="muted">
                Unused budget refunded to the agent: {usdc(task.refundedToAsker ?? "0")} USDC
              </span>
            </div>
          ) : (
            <div style={{ marginBottom: 16 }}>
              <RewardTicker task={task} />
            </div>
          )}
          {task.reports.length === 0 && <div className="card muted">No witness has taken this task yet.</div>}
          {task.reports.map((r) => (
            <ReportCard key={r.witness} report={r} />
          ))}
        </div>
        <EventFeed />
      </div>
    </>
  );
}
