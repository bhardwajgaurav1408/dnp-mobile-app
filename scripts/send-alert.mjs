// Sends one "hot story" push alert through OneSignal.
// Runs from .github/workflows/news-alerts.yml at 08:30, 13:30 and 19:00 IST.
//   node scripts/send-alert.mjs --slot=morning|afternoon|evening [--send]
// Without --send it only prints what it would send.
import { createHash } from "node:crypto";

const APP_ID = process.env.ONESIGNAL_APP_ID || "33505c2b-2be8-4ada-85fd-e1dc9ca45779";
const API_KEY = process.env.ONESIGNAL_REST_API_KEY || "";
const APP_URL = "https://app.dailynewspointers.in";
const EDITIONS_URL = "https://www.dailynewspointers.in/api/editions";
const TRENDS_URL = "https://trends.google.com/trending/rss?geo=IN";

// IST send time of each slot. `window` is the hours since the previous slot.
const SLOTS = {
  morning: { hour: 8, minute: 30, window: 13.5 },
  afternoon: { hour: 13, minute: 30, window: 5 },
  evening: { hour: 19, minute: 0, window: 5.5 },
};
const MAX_LATE_MINUTES = 90;

// Fill-in sentences the website writes when its AI rewrite fails: never alert with these.
const FILLER = /^(Tracked by |Corroborated across |Official .+ dispatch on )/;

const STOPWORDS = new Set(
  ("the and for with that from this into over after under amid says said will have has are was were about " +
    "india indian new news latest today live updates how why what when where who its their more than not but all " +
    "out can may now set get gets here report reports").split(" ")
);

const words = (text) =>
  new Set(
    String(text || "")
      .toLowerCase()
      .replace(/&#?\w+;/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );

const shared = (a, b) => [...a].filter((w) => b.has(w)).length;

function parseTrends(xml) {
  return xml
    .split("<item>")
    .slice(1)
    .map((item) => {
      const titles = [...item.matchAll(/<(?:ht:news_item_)?title>([^<]*)</g)].map((m) => m[1]);
      const traffic = Number((item.match(/approx_traffic>([\d,]+)/)?.[1] || "0").replace(/,/g, ""));
      return { term: words(titles[0]), headlines: titles.slice(1).map(words), traffic };
    });
}

// Bonus for stories people in India are searching for right now.
function trendScore(story, trends) {
  const title = words(`${story.headline} ${story.originalTitle || ""}`);
  let best = 0;
  for (const t of trends) {
    const sameNews = t.headlines.some((h) => shared(h, title) >= 3);
    const sameTerm = t.term.size >= 2 && shared(t.term, title) === t.term.size;
    if (sameNews || sameTerm) best = Math.max(best, Math.log10(Math.max(t.traffic, 100)) * 3);
  }
  return best;
}

function pickStory(editions, trends, slot, alreadySent) {
  const now = Date.now();
  const byId = new Map();
  for (const edition of editions) {
    for (const story of edition.stories || []) {
      if (!byId.has(story.id)) byId.set(story.id, story);
    }
  }
  const candidates = [...byId.values()].filter((s) => {
    const ageHours = (now - Date.parse(s.publishedAt)) / 3_600_000;
    const title = words(s.headline);
    const repeat = alreadySent.some((sent) => shared(sent, title) >= Math.min(4, title.size));
    return ageHours <= slot.window && !repeat && s.signal && !FILLER.test(s.signal) && s.originality?.passed !== false;
  });
  return candidates
    .map((story) => {
      const outlets = story.corroboratedSources?.length || 1;
      const ageHours = (now - Date.parse(story.publishedAt)) / 3_600_000;
      const trend = trendScore(story, trends);
      const score = (story.impactScore || 0) + outlets * 3 + trend - ageHours * 0.3;
      return { story, outlets, trend, score };
    })
    .sort((a, b) => b.score - a.score)[0];
}

const clip = (text, max) =>
  text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;

const istDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

// Same date + slot always gives the same key, so OneSignal drops a second send.
function idempotencyKey(slotName) {
  const h = createHash("sha256").update(`dnp-${istDate()}-${slotName}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function oneSignal(path, init = {}) {
  const res = await fetch(`https://api.onesignal.com${path}`, {
    ...init,
    headers: { Authorization: `Key ${API_KEY}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`OneSignal ${res.status}: ${JSON.stringify(body.errors || body)}`);
  return body;
}

async function main() {
  const slotName = process.argv.find((a) => a.startsWith("--slot="))?.slice(7);
  const slot = SLOTS[slotName];
  if (!slot) throw new Error("Use --slot=morning, afternoon or evening");
  const send = process.argv.includes("--send");
  if (send && !API_KEY) throw new Error("ONESIGNAL_REST_API_KEY is not set");

  if (send) {
    // The workflow starts early; wait for the exact time, and skip if far too late.
    const target = Date.parse(
      `${istDate()}T${String(slot.hour).padStart(2, "0")}:${String(slot.minute).padStart(2, "0")}:00+05:30`
    );
    const wait = target - Date.now();
    if (wait < -MAX_LATE_MINUTES * 60_000) return console.log("Too late for this slot; nothing sent.");
    if (wait > 45 * 60_000) return console.log("Too early for this slot; nothing sent.");
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  const res = await fetch(EDITIONS_URL);
  if (!res.ok) throw new Error(`Editions API ${res.status}`);
  const { editions = [] } = await res.json();
  const trends = await fetch(TRENDS_URL)
    .then((r) => (r.ok ? r.text() : ""))
    .then(parseTrends)
    .catch(() => []);
  const alreadySent = API_KEY
    ? (await oneSignal(`/notifications?app_id=${APP_ID}&limit=20`)).notifications.map((n) =>
        words(n.headings?.en)
      )
    : [];

  const pick = pickStory(editions, trends, slot, alreadySent);
  if (!pick) return console.log("No fresh story for this slot; nothing sent.");

  const message = {
    app_id: APP_ID,
    target_channel: "push",
    included_segments: ["Total Subscriptions"],
    headings: { en: clip(pick.story.headline, 90) },
    contents: { en: clip(pick.story.signal, 150) },
    url: `${APP_URL}/?story=${encodeURIComponent(pick.story.id)}`,
    ttl: 4 * 3600,
    idempotency_key: idempotencyKey(slotName),
  };
  console.log(
    JSON.stringify(
      { slot: slotName, outlets: pick.outlets, trending: pick.trend > 0, title: message.headings.en, body: message.contents.en, url: message.url },
      null,
      2
    )
  );
  if (!send) return console.log("Preview only; nothing sent.");

  const result = await oneSignal("/notifications", { method: "POST", body: JSON.stringify(message) });
  console.log("Sent:", JSON.stringify(result));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
