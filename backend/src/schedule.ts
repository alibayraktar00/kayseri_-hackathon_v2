// Ucretsiz kaynak: salonlarin ders/rezervasyon takvimi (backend/data/schedule.json).
// Hikayedeki rolu: takvim "Cumartesi ders yok" der, ama salonda su an hackathon var.
// Yani takvim, AI gibi, dunun verisidir; sahadaki tanik bugunu gosterir.
// Dosya DEMO TAKVIMIDIR (gercek bir rezervasyon sistemine bagli degil); README'de ve videoda boyle anilir.
import { readFileSync } from "node:fs";
import path from "node:path";

/** gun (0 = Pazar ... 6 = Cumartesi) -> o gunun rezervasyonlari */
type Booking = { from: string; to: string; title: string };
type Schedule = Record<string, Record<string, Booking[]>>;

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_LABEL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FILE = path.resolve(process.cwd(), "data", "schedule.json");

let cached: Schedule | null | undefined;
function load(): Schedule | null {
  if (cached !== undefined) return cached;
  try {
    cached = JSON.parse(readFileSync(FILE, "utf8")) as Schedule;
  } catch {
    cached = null;
  }
  return cached;
}

/** Istanbul saatine gore gun ve saat (sunucu saat diliminden bagimsiz). */
function localNow(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul", weekday: "long", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")!.value.toLowerCase();
  const hh = parts.find((p) => p.type === "hour")!.value;
  const mm = parts.find((p) => p.type === "minute")!.value;
  return { day: DAYS.indexOf(weekday), time: `${hh}:${mm}` };
}

/** Takvime gore salonun bugunku durumu, tek satir. Takvim yoksa null. */
export function scheduleLine(slug: string, label: string, now = new Date()): string | null {
  const s = load();
  const room = s?.[slug];
  if (!room) return null;
  const { day, time } = localNow(now);
  const today = room[DAYS[day]] ?? [];
  if (!today.length) return `${label} schedule: no classes booked on ${DAY_LABEL[day]}`;
  const current = today.find((b) => b.from <= time && time < b.to);
  if (current) return `${label} schedule: booked now (${current.title}, ${current.from}-${current.to})`;
  const list = today.map((b) => `${b.from}-${b.to} ${b.title}`).join(", ");
  return `${label} schedule: free right now (${DAY_LABEL[day]} bookings: ${list})`;
}
