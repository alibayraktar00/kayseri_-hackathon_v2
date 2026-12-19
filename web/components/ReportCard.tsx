import { usdc } from "@/lib/format";
import type { Report } from "@/lib/types";
import { Tx } from "./Tx";

const STATUS: Record<Report["status"], { label: string; cls: string }> = {
  accepted: { label: "On the way", cls: "s-wait" },
  pending: { label: "AI verifying…", cls: "s-pending" },
  approved: { label: "Approved", cls: "s-ok" },
  rejected: { label: "Rejected · stake slashed", cls: "s-bad" },
  noshow: { label: "No-show · stake slashed", cls: "s-bad" },
  released: { label: "Stake returned", cls: "s-wait" },
};

export function ReportCard({ report }: { report: Report }) {
  const s = STATUS[report.status];
  const v = report.verification;
  return (
    <div className={`card report ${s.cls}`}>
      <div className="report-head">
        <div>
          <strong>{report.witnessName}</strong>
          <span className="muted">
            {" "}
            · reputation {report.reputation.approved}✓ {report.reputation.rejected}✗
          </span>
        </div>
        <span className={`badge ${s.cls}`}>{s.label}</span>
      </div>

      <div className="report-body">
        {report.photoUrl && <img className="photo" src={report.photoUrl} alt="Witness photo" />}
        <div className="report-info">
          <div className="kv">
            <span>Locked reward</span>
            <b>{usdc(report.lockedReward)} USDC</b>
          </div>
          <div className="kv">
            <span>Stake</span>
            <b>{usdc(report.stake)} USDC</b>
          </div>

          {v && (
            <div className="verdict">
              <div className="verdict-title">
                AI verdict: {v.approved ? "✅ approved" : "❌ rejected"}{" "}
                <span className="muted">({Math.round(v.confidence * 100)}% · {v.model})</span>
              </div>
              <ul>
                {v.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {report.payout && (
            <div className="money ok">
              +{usdc(report.payout.paidToWitness)} USDC to {report.witnessName}{" "}
              <span className="muted">(fee {usdc(report.payout.fee)} to platform)</span> <Tx hash={report.payout.txHash} />
            </div>
          )}
          {report.bonus && (
            <div className="money ok">
              +{usdc(report.bonus.amount)} USDC bonus from the slashed stake <Tx hash={report.bonus.txHash} />
            </div>
          )}
          {report.slash && (
            <div className="money bad">
              −{usdc(report.stake)} USDC stake burned: {usdc(report.slash.toTreasury)} to platform,{" "}
              {usdc(report.slash.toHonestWitnesses)} to honest witnesses <Tx hash={report.slash.txHash} />
            </div>
          )}
          {report.contentHash && (
            <div className="muted small">
              on-chain evidence hash <code>{report.contentHash.slice(0, 18)}…</code>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
