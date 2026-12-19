// Dogrulayicinin KOD kontrolleri: modele gitmeden once, ucuz ve kesin kurallar.
// Herhangi biri basarisizsa rapor modele hic gonderilmeden reddedilir.
//   1) captureSource "in-app-camera" mi?  (galeriden yuklenen eski foto -> Husnu)
//   2) GPS konumu gorev noktasina yakin mi? (GPS_MAX_METERS)
//   3) capturedAt gorev acildiktan sonra mi? (eski foto kullanilamaz)
import { distanceMeters, envKey, type Location } from "../locations";

export interface CheckInput {
  captureSource: "in-app-camera" | "gallery";
  lat: number;
  lng: number;
  capturedAt: number;          // ms
  taskCreatedAt: number | null; // unix sn (gorevin acildigi blok)
  deadline: number;            // unix sn
  location: Location | undefined;
}

export interface CheckResult {
  passed: boolean;
  reasons: string[];           // kullaniciya gosterilecek gerekceler (Ingilizce: video ve web Ingilizce)
  distanceM: number | null;
}

export function runCodeChecks(i: CheckInput, opts: { gpsMaxMeters: number; clockSkewMs: number }): CheckResult {
  const fails: string[] = [];
  const oks: string[] = [];

  // 1) Kaynak
  if (i.captureSource !== "in-app-camera") fails.push("Not taken with the in-app camera (uploaded from the gallery)");
  else oks.push("Taken with the in-app camera");

  // 2) Konum
  let distanceM: number | null = null;
  if (!i.location) {
    fails.push("Unknown task location, GPS could not be checked");
  } else if (!i.location.configured) {
    fails.push(`Task location coordinates are not configured (${envKey(i.location.slug)}), GPS could not be checked`);
  } else if (!Number.isFinite(i.lat) || !Number.isFinite(i.lng)) {
    fails.push("Photo has no valid GPS position");
  } else {
    distanceM = Math.round(distanceMeters({ lat: i.lat, lng: i.lng }, i.location));
    if (distanceM > opts.gpsMaxMeters)
      fails.push(`Location is ${formatDistance(distanceM)} away from the task (limit ${formatDistance(opts.gpsMaxMeters)})`);
    else oks.push(`Location matches the task (${formatDistance(distanceM)} away)`);
  }

  // 3) Zaman: gorev acilmadan cekilmis foto, ya da sure bittikten sonra
  if (i.taskCreatedAt !== null) {
    const startMs = i.taskCreatedAt * 1000;
    if (i.capturedAt < startMs - opts.clockSkewMs) fails.push("Photo was captured before the task was opened");
    else if (i.capturedAt > i.deadline * 1000 + opts.clockSkewMs) fails.push("Photo was captured after the task deadline");
    else oks.push("Captured after the task opened, before the deadline");
  }

  return { passed: fails.length === 0, reasons: fails.length ? fails : oks, distanceM };
}

function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}
