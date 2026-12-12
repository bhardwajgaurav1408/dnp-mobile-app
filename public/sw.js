// Daily News Pointers app: offline support.
// The home page ("/") is rendered on the server with the latest 48h editions
// and markets already inside it, so caching "/" is what keeps the news
// readable offline. The JS/CSS chunks it needs and the story images are
// cached too, so the cached page still works and looks right without a network.
const CACHE_VERSION = "v2";
const SHELL_CACHE = `dnp-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `dnp-runtime-${CACHE_VERSION}`;
const IMAGE_CACHE = `dnp-images-${CACHE_VERSION}`;
const MAX_IMAGES = 80;

const HOME = "/";
const STATIC_ASSETS = [
  HOME,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

// Live feeds on the main website (and this app's own /api/editions, used by
// the "Try again" button), cached in case the browser calls them directly.
const FEED_HOSTS = ["www.dailynewspointers.in", "dailynewspointers.in"];
const FEED_PATHS = ["/api/editions", "/api/markets"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        // One failed asset must not stop the whole install.
        Promise.all(STATIC_ASSETS.map((url) => cache.add(url).catch(() => undefined)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = [SHELL_CACHE, RUNTIME_CACHE, IMAGE_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isFeed(url) {
  const host = url.origin === self.location.origin || FEED_HOSTS.includes(url.hostname);
  return host && FEED_PATHS.some((p) => url.pathname.startsWith(p));
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

// Network first, fall back to the saved copy when offline.
async function networkFirst(req, cacheName, cacheKey) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(cacheKey || req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(cacheKey || req, { ignoreSearch: true });
    if (cached) return cached;
    throw err;
  }
}

// Saved copy first (instant), refresh it in the background.
async function staleWhileRevalidate(req, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      // Cross-origin images come back "opaque" (status 0); they are still usable.
      if (res && (res.ok || res.type === "opaque")) {
        cache.put(req, res.clone()).then(() => maxEntries && trimCache(cacheName, maxEntries));
      }
      return res;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // Opening the app (or any page in it): fresh news when online, last copy offline.
  if (req.mode === "navigate" && sameOrigin) {
    event.respondWith(
      networkFirst(req, SHELL_CACHE, url.pathname === HOME ? HOME : undefined).catch(async () => {
        const home = await caches.match(HOME, { ignoreSearch: true });
        return home || Response.error();
      })
    );
    return;
  }

  // Editions and markets feeds from dailynewspointers.in
  if (isFeed(url)) {
    event.respondWith(networkFirst(req, RUNTIME_CACHE));
    return;
  }

  if (sameOrigin) {
    // Next.js build files never change once built, so cache them for good.
    if (url.pathname.startsWith("/_next/static/")) {
      event.respondWith(staleWhileRevalidate(req, RUNTIME_CACHE));
      return;
    }
    // Icons, manifest and other public files
    if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
      event.respondWith(caches.match(req).then((cached) => cached || fetch(req)));
      return;
    }
  }

  // Story photos (often hosted elsewhere): keep the most recent ones for offline reading.
  if (req.destination === "image") {
    event.respondWith(staleWhileRevalidate(req, IMAGE_CACHE, MAX_IMAGES));
  }
});
