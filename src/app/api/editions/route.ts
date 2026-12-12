import { NextResponse } from "next/server";
import { fetchEditions } from "@/lib/editions";

// Same-origin copy of the website's editions feed, so the app's
// "Try again" button can reload news without cross-site (CORS) issues.
// The service worker (public/sw.js) also caches this path for offline use.
export const dynamic = "force-dynamic";

export async function GET() {
  const editions = await fetchEditions();
  const hasStories = editions.some((ed) => ed.stories.length > 0);
  return NextResponse.json(
    { editions },
    {
      status: hasStories ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
