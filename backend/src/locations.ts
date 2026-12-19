// Demo konumlari (docs/arayuz.md §0). locationId = keccak256(toBytes(slug)).
// Koordinatlar YAKLASIK; demo nerede cekilecekse .env'den ezilmeli:
//   LOCATION_ERCIYES_OTOPARK=38.5306,35.4806
// GPS kontrolu tanigin konumunu buradaki noktaya gore olcer (GPS_MAX_METERS).
import { keccak256, toBytes, type Hex } from "viem";
import "./config"; // .env'in LOCATION_* okunmadan once yuklenmesi icin

export interface Location {
  slug: string;
  label: string;
  lat: number;
  lng: number;
  locationId: Hex;
}

const DEFAULTS: { slug: string; label: string; lat: number; lng: number }[] = [
  { slug: "erciyes-yolu", label: "Erciyes yolu", lat: 38.585, lng: 35.47 },
  { slug: "erciyes-otopark", label: "Erciyes otoparkı", lat: 38.5306, lng: 35.4806 },
];

function override(slug: string): { lat: number; lng: number } | undefined {
  const raw = process.env[`LOCATION_${slug.toUpperCase().replace(/-/g, "_")}`];
  if (!raw) return undefined;
  const [lat, lng] = raw.split(",").map((s) => Number(s.trim()));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error(`LOCATION_${slug} "lat,lng" biciminde olmali`);
  return { lat, lng };
}

export const LOCATIONS: Location[] = DEFAULTS.map((d) => ({
  ...d,
  ...override(d.slug),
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
