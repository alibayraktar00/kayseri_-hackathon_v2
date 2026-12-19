"use client";

import Link from "next/link";
import { useState } from "react";
import { EventFeed } from "@/components/EventFeed";
import { Tx } from "@/components/Tx";
import { api } from "@/lib/api";
import { timeAgo, usdc } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import type { AskResponse, PlanItem } from "@/lib/types";

/** Backend hatasının ilk satırı; RPC hız sınırını anlaşılır yaz. */
function failReason(error?: string): string {
  if (!error) return "This step failed.";
  if (error.includes("429")) return "Monad RPC rate limit (429). Try again in a few seconds.";
  return error.split("\n")[0].slice(0, 160);
}

const ICON: Record<PlanItem["decision"], string> = { free: "🌐", cache: "⚡", task: "📍" };
const TAG: Record<PlanItem["decision"], string> = {
  free: "free source",
  cache: "bought via x402",
  task: "task opened on-chain",
};

/** Ekran 1: Kullanıcı soruyu sorar, ajanın planını ve kanıtlı cevabı görür. */
export default function AskPage() {
  const [question, setQuestion] = useState("I want to study. Is Seminar Room A empty right now?");
  const [askId, setAskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const { data: ask } = usePoll<AskResponse | null>(
    async () => (askId ? api.getAsk(askId) : null),
    1000,
    askId !== null,
  );

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const res = await api.ask(question);
      setAskId(res.askId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <h1>AI knows the past. It can&apos;t know the present.</h1>
      <p className="lead">
        Your agent buys live, verified facts from people who are there right now, and pays them on Monad.
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            style={{ flex: 1, minWidth: 240 }}
          />
          <button className="btn primary" onClick={submit} disabled={sending || !question.trim()}>
            {sending ? "Planning…" : "Ask"}
          </button>
        </div>
        {error && <div className="error">{error}</div>}
      </div>

      {ask && (
        <div className="grid two" style={{ marginTop: 16 }}>
          <div className="grid">
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Agent&apos;s plan</h2>
              {ask.plan.map((p) => (
                <div key={p.topic} className="plan-item">
                  <div className="plan-icon">{ICON[p.decision]}</div>
                  <div style={{ flex: 1 }}>
                    <div>
                      <strong>{p.topic}</strong>
                      {p.status === "failed" ? (
                        <span className="pill bad">FAILED</span>
                      ) : p.status === "running" ? (
                        <span className="plan-tag">WORKING…</span>
                      ) : (
                        <span className={`plan-tag tag-${p.decision}`}>{TAG[p.decision]}</span>
                      )}
                    </div>
                    {p.status === "failed" && (
                      <div className="muted small">{failReason(p.error)}</div>
                    )}
                    {p.decision === "cache" && p.price && (
                      <div className="muted small">
                        paid {usdc(p.price)} USDC straight to the witness · settled in {p.finalityMs} ms{" "}
                        {p.paymentTxHash && <Tx hash={p.paymentTxHash} />}
                      </div>
                    )}
                    {p.decision === "task" && p.taskId !== undefined && (
                      <div className="muted small">
                        {p.status === "done" ? "✅ verified by 2 witnesses" : "⏳ waiting for nearby witnesses…"}{" "}
                        · <Link href={`/task/${p.taskId}`}>task #{p.taskId} →</Link>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {ask.answer ? (
              <div className="card answer">
                <h2 style={{ marginTop: 0 }}>Answer</h2>
                <p className="answer-text">{ask.answer.text}</p>
                <div className="muted small">Sources (verified on-chain):</div>
                {ask.answer.sources.map((s) => (
                  <div key={s.contentHash} className="kv">
                    <span>
                      📍 {s.witnessName}, {timeAgo(s.submittedAt)}
                    </span>
                    <Tx hash={s.txHash} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="card muted">The answer appears once the witnesses are verified.</div>
            )}
          </div>
          <EventFeed />
        </div>
      )}
    </>
  );
}
