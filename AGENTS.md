# Daily News Pointers — Standalone Mobile App Project (`dnp-mobile-app`)

This is a **dedicated, standalone ₹0 Installable Mobile App (PWA)** project for **DAILY NEWS POINTERS. / डेली न्यूज़ पॉइंटर्स**, cleanly separated from the main website (`sutra-india-news`) and YouTube Video Studio (`video-studio`).

## Core Architecture & Budget Rules
- **Strict ₹0 / $0 Budget:** Free Vercel Hobby deployment + free subdomain (`app.dailynewspointers.in` via Hostinger CNAME) + Installable PWA for both Android & iPhone (zero Play Store $25 or Apple $99/yr fees).
- **Live Zero-Cost Data APIs (Already Live on `dailynewspointers.in`):**
  - News Editions (48-hour rolling 4-Pointer briefs): `https://www.dailynewspointers.in/api/editions`
  - Live Markets (Sensex, Nifty, Nasdaq, Dow, S&P 500, FTSE, Nikkei): `https://www.dailynewspointers.in/api/markets`
  - YouTube Channel: **DNP - Daily News Pointers** (`@dailynewspointers`) — live videos include `Xsdj91yEbrw`, `MCZd3ugb4R4`, and Short `jYUdtVXrqkc`.
- **Node PATH on Mac:** Always prefix Node/npm commands with `export PATH="/Users/gaurav/.local/node/bin:$PATH"`.
- **Git Author:** Use `bhardwajgaurav1408@users.noreply.github.com` so Vercel Hobby never skips deployments.
- **Preview First:** Always show the owner a live mobile visual preview (`390×844`) before pushing or deploying live.

## Brand & Creative Habit-Forming Features Already Staged Here
Already prepared inside this folder (ready to wire into a clean standalone Next.js App Router scaffold):
- `public/icons/` — Crisp `DNP. / 4-POINTER` icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`)
- `public/manifest.webmanifest` — Standalone installable PWA manifest (`start_url: "/"`)
- `public/sw.js` — Offline-first Service Worker (caches app shell & latest 48h news briefs)
- `src/components/app/DnpAppShell.tsx` — 5-tab native-feeling mobile app shell:
  1. **Swipe:** Inshorts-style full-screen vertical 4-Pointer Swipe Deck + One-Tap WhatsApp Share Card
  2. **My Beats:** Live moving Market Ticker + Metro Weather + Personalized Beat selector
  3. **Watch:** Dedicated `@dailynewspointers` inline YouTube Explainers & 60s Shorts hub
  4. **Quiz:** Daily 30-Second 3-Question Current Affairs Quiz + Duolingo-style Reading Streak (`🔥`) + WhatsApp Score Share
  5. **Saved:** Offline bookmarked briefs + reader stats + 1-tap Android/iPhone PWA Install guide
  - Plus floating **Chai & Commute Audio Brief** player (free Web Speech API `en-IN`).
- `src/components/app/quizGenerator.ts` — Deterministic zero-cost daily 3-question quiz engine.
- `src/components/app/shareCardCanvas.ts` — Client-side `1080×1350` branded WhatsApp / Story PNG card generator.

## Editorial & Design Guardrails
- **Typography:** Unified `Rethink Sans` + `Noto Sans Devanagari` on crisp high-contrast mobile UI.
- **Zero verification pills** (`Verified · X Sources` / `Official Source`) and **zero on-screen photo credit watermarks**.
- **100% copyright-safe** content & visuals only (use the verified `media.url` / `media.fallbackUrl` returned by `dailynewspointers.in/api/editions`).
