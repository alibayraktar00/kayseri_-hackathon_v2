// Ucretsiz guncel hava durumu (Open-Meteo, anahtar gerektirmez). Iki yerde kullanilir:
//  - dogrulayici: fotograftaki hava, o anki gercek havayla celisiyor mu? (Husnu'nun gunesli fotosu)
//  - planlayici: "Hava durumu" konusu icin ucretsiz kaynak
// Sadece herkese acik gorev koordinati gonderilir; hata olursa null doner, akis durmaz.

export interface Weather {
  temperatureC: number;
  weatherCode: number;
  description: string;
  isDay: boolean;
  snowfallCm: number;
  observedAt: string; // ISO
}

// WMO hava kodlari (Open-Meteo dokumani) -> Turkce
const WMO: Record<number, string> = {
  0: "açık", 1: "çoğunlukla açık", 2: "parçalı bulutlu", 3: "kapalı",
  45: "sisli", 48: "kırağılı sis",
  51: "hafif çisenti", 53: "çisenti", 55: "yoğun çisenti",
  61: "hafif yağmur", 63: "yağmur", 65: "kuvvetli yağmur",
  66: "dondurucu yağmur", 67: "kuvvetli dondurucu yağmur",
  71: "hafif kar", 73: "kar", 75: "yoğun kar", 77: "kar taneleri",
  80: "sağanak", 81: "kuvvetli sağanak", 82: "şiddetli sağanak",
  85: "kar sağanağı", 86: "yoğun kar sağanağı",
  95: "gök gürültülü fırtına", 96: "dolulu fırtına", 99: "şiddetli dolulu fırtına",
};

const cache = new Map<string, { at: number; w: Weather }>();

export async function currentWeather(lat: number, lng: number): Promise<Weather | null> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.w;
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,weather_code,is_day,snowfall&timezone=auto`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      current?: { time: string; temperature_2m: number; weather_code: number; is_day: number; snowfall: number };
    };
    const c = j.current;
    if (!c) return null;
    const w: Weather = {
      temperatureC: c.temperature_2m,
      weatherCode: c.weather_code,
      description: WMO[c.weather_code] ?? `kod ${c.weather_code}`,
      isDay: c.is_day === 1,
      snowfallCm: c.snowfall,
      observedAt: c.time,
    };
    cache.set(key, { at: Date.now(), w });
    return w;
  } catch {
    return null;
  }
}

export const weatherLine = (w: Weather) =>
  `${w.description}, ${Math.round(w.temperatureC)}°C${w.snowfallCm > 0 ? `, kar yağışı ${w.snowfallCm} cm` : ""}, ${w.isDay ? "gündüz" : "gece"}`;
