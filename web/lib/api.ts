// Ekranların konuştuğu tek katman. NEXT_PUBLIC_USE_MOCK=true iken lib/mock.ts,
// false iken backend (docs/arayuz.md §3) kullanılır. Ekranlar farkı bilmez.

import type { Hash } from "viem";
import { config } from "./config";
import * as mock from "./mock";
import type { AskResponse, ReportInput, TaskDetail } from "./types";
import { acceptTaskOnChain, submitReportOnChain, type TxStep } from "./wallet";

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${config.backendUrl}${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  async ask(question: string): Promise<AskResponse> {
    if (config.useMock) return mock.ask(question);
    return http("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
  },

  async getAsk(askId: string): Promise<AskResponse> {
    if (config.useMock) return mock.getAsk(askId);
    return http(`/ask/${askId}`);
  },

  async listOpenTasks(): Promise<TaskDetail[]> {
    if (config.useMock) return mock.listTasks();
    return http("/tasks?status=open");
  },

  async getTask(taskId: number): Promise<TaskDetail> {
    if (config.useMock) return mock.getTask(taskId);
    return http(`/tasks/${taskId}`);
  },

  /**
   * Gerçek modda tanığın cüzdanıyla: gerekirse USDC.approve(teminat), sonra acceptTask.
   * Kontrat o anki ödülü kilitler; backend TaskAccepted event'ini görüp listeyi günceller.
   */
  async acceptTask(taskId: number, witness: string, onStep: (s: TxStep) => void = () => {}): Promise<void> {
    if (config.useMock) {
      mock.acceptTask(taskId, witness);
      return;
    }
    await acceptTaskOnChain(taskId, onStep);
  },

  /**
   * Gerçek modda: (1) POST /reports ile fotoğraf yüklenir ve contentHash alınır,
   * (2) submitReport(taskId, contentHash) tanığın cüzdanıyla imzalanır.
   * Backend ReportSubmitted event'ini görünce AI doğrulamasını başlatır.
   */
  async submitReport(input: ReportInput, onStep: (s: TxStep) => void = () => {}): Promise<{ contentHash: string }> {
    if (config.useMock) return mock.submitReport(input);
    onStep({ label: "Uploading photo…" });
    const form = new FormData();
    form.set("taskId", String(input.taskId));
    form.set("witness", input.witness);
    form.set("photo", input.photo, "photo.jpg");
    form.set("lat", String(input.lat));
    form.set("lng", String(input.lng));
    form.set("capturedAt", String(input.capturedAt));
    form.set("captureSource", input.captureSource);
    if (input.note) form.set("note", input.note);
    const { contentHash } = await http<{ contentHash: string }>("/reports", { method: "POST", body: form });
    await submitReportOnChain(input.taskId, contentHash as Hash, onStep);
    return { contentHash };
  },
};
