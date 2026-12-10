export interface MarketQuote {
  symbol: string;
  label: string;
  exchange: string;
  price: number;
  change: number;
  changePercent: number;
}

export interface MarketFeed {
  quotes: MarketQuote[];
  updatedAt?: string;
}

const MARKETS_API = "https://www.dailynewspointers.in/api/markets";

export async function fetchMarketFeed(): Promise<MarketFeed> {
  try {
    const res = await fetch(MARKETS_API, {
      next: { revalidate: 120 },
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Markets API ${res.status}`);
    const data = (await res.json()) as MarketFeed;
    if (Array.isArray(data.quotes)) return data;
  } catch {
    // Graceful fallback if offline or API temporarily unavailable
  }
  return { quotes: [] };
}
