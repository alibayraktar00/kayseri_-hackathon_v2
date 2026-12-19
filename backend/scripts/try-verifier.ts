// Dogrulayiciyi GERCEK modelle tek bir fotograf uzerinde dener (zincir ve cuzdan gerekmez).
//   npx tsx scripts/try-verifier.ts <foto.jpg> [in-app-camera|gallery] [not]
// GEMINI_API_KEY (ya da AI_PROVIDER=claude) backend/.env'de olmali. AI_MOCK=false olmali.
import path from "node:path";
import { decide, type ModelVerdict } from "../src/ai/verifier";
import { askJson, modelFor } from "../src/ai/provider";
import { cfg } from "../src/config";
import { bySlug } from "../src/locations";
import { scheduleLine } from "../src/schedule";
import { readFileSync } from "node:fs";

const [photo, source = "in-app-camera", note = ""] = process.argv.slice(2);
if (!photo) {
  console.error("kullanim: npx tsx scripts/try-verifier.ts <foto.jpg> [in-app-camera|gallery] [not]");
  process.exit(1);
}
const loc = bySlug("seminer-a")!;
const now = Math.floor(Date.now() / 1000);

const t0 = Date.now();
const d = await decide(
  {
    task: { taskId: 0, question: "Is Seminar Room A empty right now?", locationId: loc.locationId, createdAt: now - 60, deadline: now + 600 },
    upload: {
      contentHash: "0x", taskId: 0, witness: "0x0000000000000000000000000000000000000001",
      photoPath: path.resolve(photo), photoUrl: "", photoSha256: "",
      lat: loc.lat, lng: loc.lng, capturedAt: Date.now(),
      captureSource: source as "in-app-camera" | "gallery", note, receivedAt: Date.now(),
    },
    location: loc,
    otherApproved: [],
  },
  {
    ask: (req) => askJson<ModelVerdict>(req),
    context: (l) => scheduleLine(l.slug, l.label),
    readPhoto: (p) => readFileSync(p),
    aiMock: cfg.aiMock,
    gpsMaxMeters: cfg.gpsMaxMeters,
    clockSkewMs: cfg.clockSkewMs,
  },
);
console.log(`saglayici=${cfg.aiProvider} model=${modelFor("verifier")} sure=${Date.now() - t0} ms`);
console.log(JSON.stringify(d, null, 2));
