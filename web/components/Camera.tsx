"use client";

import { useEffect, useRef, useState } from "react";
import { config } from "../lib/config";

export interface Capture {
  photo: Blob;
  previewUrl: string;
  capturedAt: number; // ms
  captureSource: "in-app-camera" | "gallery";
  lat: number;
  lng: number;
}

const MAX_SIDE = 1000; // AI'a giden fotoğrafın uzun kenarı (maliyet ve hız için)

/** Görseli uzun kenarı en fazla 1000 px olacak şekilde küçültüp JPEG'e çevirir. */
async function toResizedJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode photo"))), "image/jpeg", 0.85),
  );
}

/**
 * Tanığın konumu. Mock modda izin yoksa sabit bir demo konumuna düşer.
 * Gerçek modda düşmez, null döner: uydurma koordinat göndermek hem dürüst olmaz
 * hem de backend'in GPS kontrolünde dürüst tanığı reddettirir.
 */
function getPosition(): Promise<{ lat: number; lng: number } | null> {
  const fallback = config.useMock ? { lat: 38.7225, lng: 35.4875 } : null; // mock: Kayseri merkez
  if (!("geolocation" in navigator)) return Promise.resolve(fallback);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(fallback),
      { timeout: 8000, maximumAge: 60_000 },
    ),
  );
}

const NO_LOCATION = "Location is required. Allow location access in the browser and try again.";

export function Camera({ onCapture }: { onCapture: (c: Capture) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          setReady(true);
        }
      })
      .catch(() => setError("Camera not available. Allow camera access (needs localhost or https)."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  async function snap() {
    const v = videoRef.current;
    if (!v) return;
    setBusy(true);
    const capturedAt = Date.now();
    const [photo, pos] = await Promise.all([toResizedJpeg(v, v.videoWidth, v.videoHeight), getPosition()]);
    setNote(pos ? null : NO_LOCATION);
    if (!pos) return setBusy(false);
    onCapture({ photo, previewUrl: URL.createObjectURL(photo), capturedAt, captureSource: "in-app-camera", lat: pos.lat, lng: pos.lng });
    setBusy(false);
  }

  async function fromGallery(file: File) {
    setBusy(true);
    const img = await createImageBitmap(file);
    const [photo, pos] = await Promise.all([toResizedJpeg(img, img.width, img.height), getPosition()]);
    setNote(pos ? null : NO_LOCATION);
    if (!pos) return setBusy(false);
    // Galeriden gelen fotoğrafın zamanı: dosyanın son değiştirilme zamanı
    onCapture({ photo, previewUrl: URL.createObjectURL(photo), capturedAt: file.lastModified, captureSource: "gallery", lat: pos.lat, lng: pos.lng });
    setBusy(false);
  }

  return (
    <div className="camera">
      {error ? <div className="camera-error">{error}</div> : <video ref={videoRef} autoPlay playsInline muted />}
      <div className="row">
        <button className="btn primary" disabled={!ready || busy} onClick={snap}>
          {busy ? "Processing…" : "📸 Take photo"}
        </button>
        <label className="btn ghost">
          Upload from gallery
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => e.target.files?.[0] && fromGallery(e.target.files[0])}
          />
        </label>
      </div>
      {note && <div className="camera-error">{note}</div>}
    </div>
  );
}
