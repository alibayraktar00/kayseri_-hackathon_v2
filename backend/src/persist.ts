// Zincirde olmayan durumu diske yazar: yuklenen rapor icerikleri, AI kararlari, ozetler.
// Neden: backend yeniden baslarsa bekleyen raporlarin icerigi kaybolmamali (yoksa durust bir
// tanik "icerik yok" diye haksiz yere cezalandirilabilir). Gorev/rapor durumu zaten zincirden
// yeniden okunur, burada tutulmaz. Dosya: backend/uploads/state.json (gitignore'da).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { store, type UploadRec, type Verification } from "./store";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const FILE = path.join(UPLOAD_DIR, "state.json");

interface Snapshot {
  uploads: UploadRec[];
  verifications: [string, Verification][];
  summaries: [string, string][];
}

export function loadState(): void {
  if (!existsSync(FILE)) return;
  try {
    const s = JSON.parse(readFileSync(FILE, "utf8")) as Snapshot;
    for (const u of s.uploads ?? []) store.uploads.set(u.contentHash.toLowerCase(), u);
    for (const [k, v] of s.verifications ?? []) store.verifications.set(k, v);
    for (const [k, v] of s.summaries ?? []) store.summaries.set(k, v);
    console.log(`[persist] ${store.uploads.size} rapor icerigi, ${store.verifications.size} karar geri yuklendi`);
  } catch (e) {
    console.error("[persist] state.json okunamadi:", (e as Error).message);
  }
}

let timer: NodeJS.Timeout | undefined;
/** Degisiklikten sonra cagir; yazma 200 ms toplanir, atomik (gecici dosya + rename). */
export function saveState(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const snap: Snapshot = {
      uploads: [...store.uploads.values()],
      verifications: [...store.verifications.entries()],
      summaries: [...store.summaries.entries()],
    };
    mkdirSync(UPLOAD_DIR, { recursive: true });
    writeFileSync(FILE + ".tmp", JSON.stringify(snap));
    renameSync(FILE + ".tmp", FILE);
  }, 200);
}
