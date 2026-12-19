// POST /reports: tanigin fotografini ve metadata'sini kaydeder, zincire yazilacak hash'i uretir.
//
// contentHash = keccak256(JSON.stringify({ taskId, witness, photoSha256, lat, lng, capturedAt, note }))
//   - alan sirasi tam olarak bu (JSON.stringify sirayi korur)
//   - witness kucuk harf, photoSha256 fotografin sha256'si (kucuk harf hex, 0x'siz), note yoksa ""
// Hash zincire yazildigi icin, fotograf ya da konum sonradan degistirilirse uyusmaz.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isAddress, keccak256, toBytes, type Address, type Hex } from "viem";
import { cfg } from "./config";
import { store, type UploadRec } from "./store";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

export interface ReportFields {
  taskId: number;
  witness: Address;
  photoSha256: string;
  lat: number;
  lng: number;
  capturedAt: number;
  note: string;
}

export function computeContentHash(f: ReportFields): Hex {
  const canonical = JSON.stringify({
    taskId: f.taskId,
    witness: f.witness.toLowerCase(),
    photoSha256: f.photoSha256,
    lat: f.lat,
    lng: f.lng,
    capturedAt: f.capturedAt,
    note: f.note,
  });
  return keccak256(toBytes(canonical));
}

export class BadRequest extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

/** multipart alanlarini dogrular, fotografi diske yazar, store'a ekler. */
export function saveReport(body: Record<string, unknown>, photo: { buffer: Buffer; mimetype: string } | undefined): UploadRec {
  const num = (k: string) => {
    const v = Number(body[k]);
    if (body[k] === undefined || body[k] === "" || !Number.isFinite(v)) throw new BadRequest("invalid_field", `${k} sayi olmali`);
    return v;
  };
  const taskId = num("taskId");
  if (!Number.isInteger(taskId) || taskId < 0) throw new BadRequest("invalid_field", "taskId tam sayi olmali");
  const witness = String(body.witness ?? "");
  if (!isAddress(witness)) throw new BadRequest("invalid_field", "witness gecerli bir adres olmali");
  const lat = num("lat");
  const lng = num("lng");
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new BadRequest("invalid_field", "lat/lng aralik disi");
  const capturedAt = num("capturedAt");
  if (!Number.isInteger(capturedAt) || capturedAt < 1e12) throw new BadRequest("invalid_field", "capturedAt milisaniye cinsinden olmali");
  const captureSource = String(body.captureSource ?? "");
  if (captureSource !== "in-app-camera" && captureSource !== "gallery")
    throw new BadRequest("invalid_field", 'captureSource "in-app-camera" ya da "gallery" olmali');
  const note = String(body.note ?? "").slice(0, 500);
  if (!photo) throw new BadRequest("missing_photo", "photo dosyasi gerekli");
  if (!/^image\/(jpeg|jpg|png|webp)$/.test(photo.mimetype)) throw new BadRequest("invalid_photo", "photo jpeg olmali");

  const photoSha256 = createHash("sha256").update(photo.buffer).digest("hex");
  const w = witness.toLowerCase() as Address;
  const contentHash = computeContentHash({ taskId, witness: w, photoSha256, lat, lng, capturedAt, note });

  mkdirSync(UPLOAD_DIR, { recursive: true });
  const ext = photo.mimetype.includes("png") ? "png" : photo.mimetype.includes("webp") ? "webp" : "jpg";
  const file = `${taskId}-${w}-${photoSha256.slice(0, 8)}.${ext}`;
  const photoPath = path.join(UPLOAD_DIR, file);
  writeFileSync(photoPath, photo.buffer);

  const rec: UploadRec = {
    contentHash,
    taskId,
    witness: w,
    photoPath,
    photoUrl: `${cfg.publicUrl}/uploads/${file}`,
    photoSha256,
    lat,
    lng,
    capturedAt,
    captureSource,
    note,
    receivedAt: Date.now(),
  };
  store.uploads.set(contentHash.toLowerCase(), rec);
  return rec;
}
