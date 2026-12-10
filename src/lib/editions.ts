import { Edition } from "./types";

const EDITIONS_API = "https://www.dailynewspointers.in/api/editions";

export async function fetchEditions(): Promise<Edition[]> {
  try {
    const res = await fetch(EDITIONS_API, {
      next: { revalidate: 180 },
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Editions API ${res.status}`);
    const data = (await res.json()) as { editions?: Edition[] };
    if (Array.isArray(data.editions)) {
      return data.editions.map((ed) => ({
        ...ed,
        stories: (ed.stories ?? []).map((st) => ({
          ...st,
          publishedAt: st.publishedAt || ed.generatedAt || new Date().toISOString(),
          decodePoints: Array.isArray(st.decodePoints) ? st.decodePoints : [],
        })),
      }));
    }
  } catch {
    // Graceful fallback
  }
  return [];
}

export function getIstDateInfo(): { istDateKey: string; istDateLabel: string } {
  const now = new Date();
  const keyParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const label = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(now);

  return { istDateKey: keyParts, istDateLabel: label };
}
