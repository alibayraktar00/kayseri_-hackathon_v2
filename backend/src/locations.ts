// Demo konumlari (docs/arayuz.md §0): etkinlik binasindaki iki salon. locationId = keccak256(toBytes(slug)).
// Koordinat KODDA YOK, tahmin edilmez: binanin gercek konumu .env'den verilir:
//   LOCATION_SEMINER_A=lat,lng   LOCATION_SEMINER_B=lat,lng
// Verilmezse konum "ayarlanmamis" sayilir ve GPS kontrolu raporu reddeder (yanlis bir noktaya gore onay vermemek icin).
import { keccak256, toBytes, type Hex } from "viem";
import "./config"; // .env'in LOCATION_* okunmadan once yuklenmesi icin

export interface Location {
  slug: string;
  label: string;
  /** Tanikya sorulan varsayilan saha sorusu */
  fieldQuestion: string;
  lat: number;
  lng: number;
  /** .env'de koordinat verildi mi */
  configured: boolean;
  locationId: Hex;
}

const DEFAULTS: { slug: string; label: string; fieldQuestion: string }[] = [
  { slug: "seminer-a", label: "Seminar Room A", fieldQuestion: "Is Seminar Room A empty right now?" },
  { slug: "seminer-b", label: "Seminar Room B", fieldQuestion: "Is Seminar Room B empty right now?" },
];

export const envKey = (slug: string) => `LOCATION_${slug.toUpperCase().replace(/-/g, "_")}`;

function coords(slug: string): { lat: number; lng: number; configured: boolean } {
  const raw = process.env[envKey(slug)];
  if (!raw) return { lat: 0, lng: 0, configured: false };
  const [lat, lng] = raw.split(",").map((s) => Number(s.trim()));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error(`${envKey(slug)} "lat,lng" biciminde olmali`);
  return { lat, lng, configured: true };
}

export const LOCATIONS: Location[] = DEFAULTS.map((d) => ({
  ...d,
  ...coords(d.slug),
  locationId: keccak256(toBytes(d.slug)),
}));

export const bySlug = (slug: string) => LOCATIONS.find((l) => l.slug === slug);
export const byId = (id: string) => LOCATIONS.find((l) => l.locationId.toLowerCase() === id.toLowerCase());

/** Iki koordinat arasi kus ucusu mesafe (metre, haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
