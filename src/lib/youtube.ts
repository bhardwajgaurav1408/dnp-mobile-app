// Latest videos from the DNP YouTube channel (no API key, no quota, ₹0).
// First choice is the website's synced list, then YouTube's public RSS feed
// (which often fails from servers), then a fixed list so Watch is never empty.

export const YOUTUBE_CHANNEL_ID = "UCWbzOHuFGiirv4w9HmLk0dA"; // @dailynewspointers
const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`;
const MAX_VIDEOS = 8;
const SITE_VIDEOS_URL =
  process.env.DNP_VIDEOS_URL || "https://www.dailynewspointers.in/api/videos";

export interface ChannelVideo {
  id: string;
  type: "explainer" | "short";
  title: string;
  tag: string;
  publishedAt?: string;
  duration?: string;
}

export const FALLBACK_VIDEOS: ChannelVideo[] = [
  {
    id: "Xsdj91yEbrw",
    type: "explainer",
    title: "PM Modi's 8-Day Tour: Why Czechia, Canada, US & Belgium Matter Now",
    duration: "2:06",
    tag: "GLOBAL MISSION · 4-POINTER DECODE",
  },
  {
    id: "MCZd3ugb4R4",
    type: "explainer",
    title: "RBI's Digital Payment Shield: Cyber Fraud, UPI & Cross-Border Rails",
    duration: "2:16",
    tag: "ECONOMY & UPI · 4-POINTER DECODE",
  },
  {
    id: "jYUdtVXrqkc",
    type: "short",
    title: "PM Modi's 8-Day Tour: 4 Nations, 3 Big Deals for India! #Shorts",
    duration: "0:50",
    tag: "60s SHORT",
  },
];

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .trim();
}

/** Parse YouTube's Atom feed into videos, newest first. Exported for testing. */
export function parseChannelFeed(xml: string): ChannelVideo[] {
  const videos: ChannelVideo[] = [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  for (const entry of entries) {
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    const rawTitle = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    if (!id || !rawTitle || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) continue;
    const title = decodeXml(rawTitle);
    const link = entry.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? "";
    const isShort = link.includes("/shorts/") || /#shorts\b/i.test(title);
    const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
    videos.push({
      id,
      type: isShort ? "short" : "explainer",
      title,
      tag: isShort ? "60s SHORT" : "4-POINTER DECODE",
      publishedAt,
    });
  }
  return videos.slice(0, MAX_VIDEOS);
}

interface SiteVideo {
  videoId: string;
  title: string;
  isShort: boolean;
  publishedAt?: string;
  duration?: string;
}

async function fetchSiteVideos(): Promise<ChannelVideo[]> {
  try {
    const res = await fetch(SITE_VIDEOS_URL, { next: { revalidate: 900 } });
    if (!res.ok) return [];
    const { videos } = (await res.json()) as { videos?: SiteVideo[] };
    return (videos ?? [])
      .filter((v) => /^[A-Za-z0-9_-]{6,20}$/.test(v.videoId) && v.title)
      .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
      .slice(0, MAX_VIDEOS)
      .map((v) => ({
        id: v.videoId,
        type: v.isShort ? "short" : "explainer",
        title: v.title,
        tag: v.isShort ? "60s SHORT" : "4-POINTER DECODE",
        publishedAt: v.publishedAt,
        duration: v.duration,
      }));
  } catch {
    return [];
  }
}

export async function fetchChannelVideos(): Promise<ChannelVideo[]> {
  const fromSite = await fetchSiteVideos();
  if (fromSite.length > 0) return fromSite;
  try {
    const res = await fetch(FEED_URL, {
      next: { revalidate: 900 }, // check for new uploads every 15 minutes
      headers: { Accept: "application/atom+xml, application/xml, text/xml" },
    });
    if (!res.ok) throw new Error(`YouTube feed ${res.status}`);
    const videos = parseChannelFeed(await res.text());
    if (videos.length > 0) return videos;
  } catch {
    // Feed unreachable: fall back to the fixed list below
  }
  return FALLBACK_VIDEOS;
}
