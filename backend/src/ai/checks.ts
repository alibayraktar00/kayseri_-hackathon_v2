// Dogrulayicinin KOD kontrolleri: modele gitmeden once, ucuz ve kesin kurallar.
// Herhangi biri basarisizsa rapor modele hic gonderilmeden reddedilir.
//   1) captureSource "in-app-camera" mi?  (galeriden yuklenen eski foto -> Husnu)
//   2) GPS konumu gorev noktasina yakin mi? (GPS_MAX_METERS)
//   3) capturedAt gorev acildiktan sonra mi? (eski foto kullanilamaz)
import { distanceMeters, type Location } from "../locations";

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
  reasons: string[];           // kullaniciya gosterilecek Turkce gerekceler
  distanceM: number | null;
}

export function runCodeChecks(i: CheckInput, opts: { gpsMaxMeters: number; clockSkewMs: number }): CheckResult {
  const fails: string[] = [];
  const oks: string[] = [];

  // 1) Kaynak
  if (i.captureSource !== "in-app-camera") fails.push("Fotoğraf uygulama içi kamerayla çekilmemiş (galeriden yüklenmiş)");
  else oks.push("Fotoğraf uygulama içi kamerayla çekilmiş");

  // 2) Konum
  let distanceM: number | null = null;
  if (!i.location) {
    fails.push("Görevin konumu bilinmiyor, GPS doğrulanamadı");
  } else {
    distanceM = Math.round(distanceMeters({ lat: i.lat, lng: i.lng }, i.location));
    if (distanceM > opts.gpsMaxMeters)
      fails.push(`Konum görev noktasından ${formatDistance(distanceM)} uzakta (sınır ${formatDistance(opts.gpsMaxMeters)})`);
    else oks.push(`Konum görevle eşleşiyor (${formatDistance(distanceM)})`);
  }

  // 3) Zaman: gorev acilmadan cekilmis foto, ya da sure bittikten sonra
  if (i.taskCreatedAt !== null) {
    const startMs = i.taskCreatedAt * 1000;
    if (i.capturedAt < startMs - opts.clockSkewMs) fails.push("Fotoğraf görev açılmadan önce çekilmiş");
    else if (i.capturedAt > i.deadline * 1000 + opts.clockSkewMs) fails.push("Fotoğraf görev süresi bittikten sonra çekilmiş");
    else oks.push("Çekim zamanı görev süresi içinde");
  }

  return { passed: fails.length === 0, reasons: fails.length ? fails : oks, distanceM };
}

function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${m} m`;
}
