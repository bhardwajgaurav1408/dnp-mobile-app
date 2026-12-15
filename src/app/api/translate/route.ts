import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { READER_LANGUAGES, isReaderLang, type ReaderLang, type StoryText } from "@/lib/translation";

// Translates one story's text into the reader's language with Gemini (free tier).
// The key lives only on the server, in the GEMINI_API_KEY environment variable.
export const dynamic = "force-dynamic";

const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
const MAX_BODY_BYTES = 20_000;
const RATE_LIMIT_PER_MINUTE = 40;
const CACHE_LIMIT = 2_000;

// Best-effort memory on each server instance: the same story is translated once per language.
const cache = new Map<string, StoryText>();
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    if (hits.size > 5_000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_PER_MINUTE;
}

function parseText(value: unknown): StoryText | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === "string" && x.trim() && x.length <= max ? x : null);
  const headline = str(v.headline, 400);
  const signal = str(v.signal, 1200);
  const whyItMatters = str(v.whyItMatters, 1200);
  const whatNext = str(v.whatNext, 1200);
  if (!headline || !signal || !whyItMatters || !whatNext) return null;
  if (!Array.isArray(v.decodePoints) || v.decodePoints.length < 1 || v.decodePoints.length > 5) return null;
  const decodePoints: string[] = [];
  for (const point of v.decodePoints) {
    const ok = str(point, 600);
    if (!ok) return null;
    decodePoints.push(ok);
  }
  return { headline, signal, decodePoints, whyItMatters, whatNext };
}

// Urdu/Arabic script must never appear in the output (house rule for Hindi-English copy)
const BAD_SCRIPT = /[؀-ۿ]/;

function isValidOutput(out: unknown, source: StoryText): out is StoryText {
  if (!out || typeof out !== "object") return false;
  const o = out as Record<string, unknown>;
  const ok = (s: unknown) => typeof s === "string" && s.trim().length > 0 && s.length <= 2000 && !BAD_SCRIPT.test(s);
  return (
    ok(o.headline) &&
    ok(o.signal) &&
    ok(o.whyItMatters) &&
    ok(o.whatNext) &&
    Array.isArray(o.decodePoints) &&
    o.decodePoints.length === source.decodePoints.length &&
    o.decodePoints.every(ok)
  );
}

async function translateWithGemini(apiKey: string, lang: ReaderLang, text: StoryText): Promise<StoryText | null> {
  const languageName = READER_LANGUAGES.find((l) => l.code === lang)?.label ?? lang;
  const prompt = `Translate this news explainer from English into ${languageName} for Indian readers.

Rules:
- Translate faithfully. Do not add facts, numbers, names, opinions or context that are not in the English text.
- Keep every number, date, percentage and currency amount exactly as written.
- Use natural, everyday ${languageName} as used in news. Keep widely used acronyms (RBI, GDP, UPI, ISRO) in Latin letters.
- Keep the same number of decodePoints, in the same order.
- Reply with JSON only, using the keys: headline, signal, decodePoints (array of strings), whyItMatters, whatNext.

Input:
${JSON.stringify(text)}`;

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const parsed: unknown = JSON.parse(cleaned);
      if (isValidOutput(parsed, text)) return parsed;
    } catch {
      // try the next model
    }
  }
  return null;
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "translation_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anonymous";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "too_many_requests" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }

  const length = Number(req.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }

  let body: { lang?: unknown; id?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  if (!isReaderLang(body.lang) || body.lang === "en") {
    return NextResponse.json({ error: "bad_language" }, { status: 400 });
  }
  if (typeof body.id !== "string" || body.id.length === 0 || body.id.length > 120) {
    return NextResponse.json({ error: "bad_id" }, { status: 400 });
  }
  const text = parseText(body.text);
  if (!text) {
    return NextResponse.json({ error: "bad_text" }, { status: 400 });
  }

  const hash = createHash("sha1").update(JSON.stringify(text)).digest("hex").slice(0, 16);
  const key = `${body.lang}:${body.id}:${hash}`;
  const cached = cache.get(key);
  if (cached) {
    return NextResponse.json(cached, { headers: { "Cache-Control": "no-store" } });
  }

  const translated = await translateWithGemini(apiKey, body.lang, text);
  if (!translated) {
    return NextResponse.json({ error: "translation_failed" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }

  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, translated);
  return NextResponse.json(translated, { headers: { "Cache-Control": "no-store" } });
}
