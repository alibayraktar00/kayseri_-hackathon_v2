"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Camera, type Capture } from "@/components/Camera";
import { ReportCard } from "@/components/ReportCard";
import { RewardTicker } from "@/components/RewardTicker";
import { Tx } from "@/components/Tx";
import { WalletButton } from "@/components/WalletButton";
import { api } from "@/lib/api";
import { txErrorMessage, useWallet, type TxStep } from "@/lib/wallet";
import { config } from "@/lib/config";
import { usdc } from "@/lib/format";
import { usePoll } from "@/lib/hooks";
import { DEMO_WITNESSES, seedDemoTask } from "@/lib/mock";
import type { ReportStatus } from "@/lib/types";

const STAKE = "500000"; // kontrattaki witnessStake (0,50 USDC)

/** Ekran 2: Tanık uygulaması. Görevi kabul et, fotoğraf çek, raporu gönder, ödemeyi gör. */
export default function WitnessPage() {
  const wallet = useWallet();
  const [demoWitness, setDemoWitness] = useState<string>(DEMO_WITNESSES[0].address);
  // Mock modda seçilen demo tanık, gerçek modda bağlı cüzdanın adresi
  const witness = config.useMock ? demoWitness : (wallet.address ?? "");
  const [steps, setSteps] = useState<TxStep[]>([]);
  const onStep = (s: TxStep) =>
    setSteps((prev) => {
      // Aynı işlemin ("Accept task: …") önceki satırını güncelle, yoksa ekle
      const key = s.label.split(":")[0];
      const i = prev.findIndex((p) => p.label.split(":")[0] === key);
      return i === -1 ? [...prev, s] : prev.map((p, j) => (j === i ? s : p));
    });
  const [selected, setSelected] = useState<number | null>(null);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);

  const { data: tasks, refresh } = usePoll(() => api.listOpenTasks(), 1000);
  const task = tasks?.find((t) => t.taskId === selected) ?? null;
  const myReport = (witness && task?.reports.find((r) => r.witness.toLowerCase() === witness.toLowerCase())) || null;

  // İlk açık görevi otomatik seç
  useEffect(() => {
    if (selected === null && tasks && tasks.length > 0) setSelected(tasks[0].taskId);
  }, [tasks, selected]);

  // Durum değişince bildirim göster ("+0,536 USDC kazandın")
  const lastStatus = useRef<ReportStatus | null>(null);
  useEffect(() => {
    const status = myReport?.status ?? null;
    if (lastStatus.current === "pending" && status === "approved" && myReport?.payout) {
      setToast({ text: `+${usdc(myReport.payout.paidToWitness)} USDC received` });
    }
    if (lastStatus.current === "pending" && status === "rejected") {
      setToast({ text: `Rejected: −${usdc(myReport!.stake)} USDC stake slashed`, bad: true });
    }
    lastStatus.current = status;
  }, [myReport]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Tanık değişince ekranı sıfırla
  useEffect(() => {
    setCapture(null);
    setNote("");
    setError(null);
    lastStatus.current = null;
  }, [witness]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setSteps([]);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(txErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const accept = () => run(() => api.acceptTask(task!.taskId, witness, onStep));
  const submit = () =>
    run(async () => {
      if (!capture) return;
      await api.submitReport(
        {
          taskId: task!.taskId,
          witness,
          photo: capture.photo,
          lat: capture.lat,
          lng: capture.lng,
          capturedAt: capture.capturedAt,
          captureSource: capture.captureSource,
          note: note || undefined,
        },
        onStep,
      );
      setCapture(null);
    });

  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}>
      <h1>Witness app</h1>
      <p className="lead">Get paid for what you can see right now.</p>

      {config.useMock && (
        <div className="card" style={{ marginBottom: 16 }}>
          <label className="muted small">Demo witness (mock mode; real mode uses your wallet)</label>
          <select value={demoWitness} onChange={(e) => setDemoWitness(e.target.value)} style={{ marginTop: 6 }}>
            {DEMO_WITNESSES.map((w) => (
              <option key={w.address} value={w.address}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {!config.useMock && !wallet.address && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ marginBottom: 10 }}>Connect your wallet to accept tasks and get paid.</div>
          <WalletButton />
        </div>
      )}

      {tasks && tasks.length === 0 && (
        <div className="card">
          <div className="muted">No open tasks nearby.</div>
          {config.useMock && (
            <button className="btn" style={{ marginTop: 12 }} onClick={() => run(async () => setSelected(seedDemoTask().taskId))}>
              Create a demo task
            </button>
          )}
        </div>
      )}

      {tasks && tasks.length > 1 && (
        <div className="grid" style={{ marginBottom: 16 }}>
          {tasks.map((t) => (
            <div
              key={t.taskId}
              className={`card task-pick ${t.taskId === selected ? "selected" : ""}`}
              onClick={() => setSelected(t.taskId)}
            >
              #{t.taskId} · {t.question}
            </div>
          ))}
        </div>
      )}

      {task && (
        <div className="grid">
          <div className="card">
            <div className="muted small">📍 {task.locationLabel}</div>
            <h2 style={{ margin: "4px 0 14px" }}>{task.question}</h2>
            {task.closed ? (
              <div className="muted">This task is closed.</div>
            ) : (
              <RewardTicker task={task} />
            )}
            <div className="kv" style={{ marginTop: 10 }}>
              <span>Witness slots</span>
              <b>
                {task.activeCount}/{task.witnessesNeeded} taken
              </b>
            </div>
            <div className="kv">
              <span>Stake to accept</span>
              <b>{usdc(STAKE)} USDC (returned if honest, burned if fake)</b>
            </div>
            <Link href={`/task/${task.taskId}`} className="muted small">
              Open verification board →
            </Link>
          </div>

          {!myReport && !task.closed && (
            <button
              className="btn primary"
              disabled={busy || !witness || task.activeCount >= task.witnessesNeeded}
              onClick={accept}
            >
              {task.activeCount >= task.witnessesNeeded ? "All slots taken" : "Accept & lock this reward"}
            </button>
          )}

          {myReport?.status === "accepted" && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Send your report</h2>
              {capture ? (
                <>
                  <img className="preview" src={capture.previewUrl} alt="Captured" />
                  <div className="muted small" style={{ marginBottom: 8 }}>
                    {capture.captureSource === "in-app-camera" ? "📸 in-app camera" : "🖼️ from gallery"} ·{" "}
                    {new Date(capture.capturedAt).toLocaleTimeString()}
                  </div>
                  <input
                    type="text"
                    placeholder="Optional note (e.g. about 80% full)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    style={{ marginBottom: 10 }}
                  />
                  <div className="row">
                    <button className="btn primary" disabled={busy} onClick={submit}>
                      {busy ? "Sending…" : "Submit report"}
                    </button>
                    <button className="btn ghost" onClick={() => setCapture(null)}>
                      Retake
                    </button>
                  </div>
                </>
              ) : (
                <Camera onCapture={setCapture} />
              )}
            </div>
          )}

          {steps.length > 0 && (
            <div className="steps">
              {steps.map((s) => (
                <div key={s.label.split(":")[0]}>
                  {s.confirmedMs !== undefined ? "✅" : "⏳"} {s.label} {s.hash && <Tx hash={s.hash} />}
                </div>
              ))}
            </div>
          )}
          {myReport && myReport.status !== "accepted" && <ReportCard report={myReport} />}
          {error && <div className="error">{error}</div>}
        </div>
      )}

      {toast && <div className={`toast ${toast.bad ? "bad" : ""}`}>{toast.text}</div>}
    </div>
  );
}
