export interface CityWeather {
  code: string;
  city: string;
  tempC: number;
}

const METROS = [
  { code: "DEL", city: "New Delhi", lat: 28.6139, lon: 77.209, fallback: 22 },
  { code: "MUM", city: "Mumbai", lat: 19.076, lon: 72.8777, fallback: 29 },
  { code: "BLR", city: "Bengaluru", lat: 12.9716, lon: 77.5946, fallback: 24 },
  { code: "KOL", city: "Kolkata", lat: 22.5726, lon: 88.3639, fallback: 25 },
  { code: "CHE", city: "Chennai", lat: 13.0827, lon: 80.2707, fallback: 28 },
];

export async function fetchMetroWeather(): Promise<CityWeather[]> {
  try {
    const lats = METROS.map((m) => m.lat).join(",");
    const lons = METROS.map((m) => m.lon).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m&timezone=Asia%2FKolkata`;
    const res = await fetch(url, { next: { revalidate: 900 } });
    if (!res.ok) throw new Error("Weather fetch failed");
    const json = await res.json();
    const list = Array.isArray(json) ? json : [json];
    return METROS.map((m, idx) => ({
      code: m.code,
      city: m.city,
      tempC: Math.round(list[idx]?.current?.temperature_2m ?? m.fallback),
    }));
  } catch {
    return METROS.map((m) => ({
      code: m.code,
      city: m.city,
      tempC: m.fallback,
    }));
  }
}
