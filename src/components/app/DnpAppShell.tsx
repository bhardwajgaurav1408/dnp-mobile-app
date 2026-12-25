"use client";

import { DnpMark } from "./DnpMark";
import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Headphones,
  Layers,
  Newspaper,
  Pause,
  Play,
  PlayCircle,
  RefreshCw,
  Search,
  ArrowRight,
  Settings,
  Share2,
  SkipForward,
  Smartphone,
  Sparkles,
  Trophy,
  WifiOff,
  X,
} from "lucide-react";
import { ALL_CATEGORIES, Category, DecodedStory, Edition } from "@/lib/types";
import { MarketFeed } from "@/lib/markets";
import { CityWeather } from "@/lib/weather";
import { MarketTicker } from "@/components/MarketTicker";
import { ChannelVideo, FALLBACK_VIDEOS } from "@/lib/youtube";
import { FeaturedVideo } from "@/components/NewsroomClient";
import { buildDailyQuiz } from "./quizGenerator";
import { generateWhatsAppShareCard } from "./shareCardCanvas";

type AppTab = "swipe" | "feed" | "watch" | "quiz" | "saved";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface DnpAppShellProps {
  initialEditions: Edition[];
  initialMarketFeed: MarketFeed;
  initialWeather: CityWeather[];
  featuredVideo?: FeaturedVideo | null;
  initialVideos?: ChannelVideo[];
  istDateKey: string;
  istDateLabel: string;
}


function timeAgo(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (Number.isNaN(diff) || diff < 0) return "Just now";
  const m = Math.floor(diff / 60_000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

import { READER_LANGUAGES, isReaderLang, type ReaderLang, type StoryText } from "@/lib/translation";

const TOP_COUNT = 6;
const DECK_SIZE = 60;
const TOP_COLORS = ["#E21B22", "#2563EB", "#C2410C", "#15803D", "#7C3AED", "#0F766E"];
// Sentences the website writes when its AI rewrite fails
const FILLER = /^(Tracked by |Corroborated across |Official .+ dispatch on )/;

const longWords = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, "")));
const sharedWords = (a: string, b: string) => {
  const other = longWords(b);
  return [...longWords(a)].filter((w) => other.has(w)).length;
};

export function DnpAppShell({
  initialEditions,
  initialMarketFeed,
  initialWeather,
  initialVideos,
  istDateKey,
  istDateLabel,
}: DnpAppShellProps) {
  const watchVideos = initialVideos && initialVideos.length > 0 ? initialVideos : FALLBACK_VIDEOS;
  const [activeTab, setActiveTab] = useState<AppTab>("swipe");
  const [editions, setEditions] = useState<Edition[]>(initialEditions);
  const [newsRetryState, setNewsRetryState] = useState<"idle" | "loading" | "failed">("idle");
  const [swipeIndex, setSwipeIndex] = useState(0);
  const swipeContainerRef = useRef<HTMLDivElement | null>(null);

  // Immersive reading: on the Swipe tab the top and bottom bars stay hidden until a tap
  const [barsShown, setBarsShown] = useState(false);
  const [barsTouch, setBarsTouch] = useState(0);
  const [navHeight, setNavHeight] = useState(64);
  const navRef = useRef<HTMLElement | null>(null);
  const immersive = activeTab === "swipe";
  const barsVisible = !immersive || barsShown;

  useEffect(() => {
    if (!barsShown) return;
    const t = setTimeout(() => setBarsShown(false), 5000);
    return () => clearTimeout(t);
  }, [barsShown, barsTouch]);

  const keepBars = () => setBarsTouch((n) => n + 1);

  const handleReaderTap = (e: React.MouseEvent) => {
    if (!immersive) return;
    if ((e.target as HTMLElement).closest("button, a")) keepBars();
    else setBarsShown((v) => !v);
  };

  // Persistent user state (Saved, My Beats, Daily Streak, Read Counter, Quiz, Local Profile)
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [myBeats, setMyBeats] = useState<Category[]>([]);
  const [streakDays, setStreakDays] = useState<number>(1);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [isOffline, setIsOffline] = useState(false);
  const [readerName, setReaderName] = useState<string>("");
  const [readerCity, setReaderCity] = useState<string>("New Delhi");
  const [editingProfile, setEditingProfile] = useState<boolean>(false);
  const [draftName, setDraftName] = useState<string>("");
  const [draftCity, setDraftCity] = useState<string>("New Delhi");
  const [pushStatus, setPushStatus] = useState<"default" | "granted" | "denied" | "unsupported">("default");
  const [pushBusy, setPushBusy] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "system">("system");
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);

  // PWA Install state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [installedBadge, setInstalledBadge] = useState(false);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // WhatsApp Share Card modal state
  const [shareModal, setShareModal] = useState<{
    story: DecodedStory;
    dataUrl: string;
    blob: Blob;
  } | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  // Chai & Commute Audio Brief state (100% free Web Speech API)
  const [audioActive, setAudioActive] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioIdx, setAudioIdx] = useState(0);
  const [audioRate, setAudioRate] = useState<1 | 1.25>(1);
  const [lang, setLang] = useState<ReaderLang>("en");
  const audioIdxRef = useRef(0);
  const audioRateRef = useRef<1 | 1.25>(1);

  // Deduplicate stories across the last 48 hours
  const allStories = useMemo(() => {
    const seen = new Set<string>();
    const list: DecodedStory[] = [];
    for (const ed of editions) {
      for (const st of ed.stories) {
        if (FILLER.test(st.signal)) continue;
        const key = st.headline.toLowerCase().trim();
        if (seen.has(key) || seen.has(st.id)) continue;
        seen.add(key);
        seen.add(st.id);
        list.push(st);
      }
    }
    return list;
  }, [editions]);

  // Reload the news feed when the first load came back empty (API down / no network)
  const retryNewsLoad = async () => {
    if (newsRetryState === "loading") return;
    setNewsRetryState("loading");
    try {
      const res = await fetch("/api/editions", { cache: "no-store" });
      const data = (await res.json()) as { editions?: Edition[] };
      const fresh = Array.isArray(data.editions) ? data.editions : [];
      if (fresh.some((ed) => (ed.stories ?? []).length > 0)) {
        setEditions(fresh);
        setSwipeIndex(0);
        setNewsRetryState("idle");
        return;
      }
    } catch {
      // fall through to failed state
    }
    setNewsRetryState("failed");
  };

  const newsLoadError = (
    <div
      role="alert"
      className="h-full flex flex-col items-center justify-center text-center px-8 py-12 bg-white"
    >
      <div className="w-14 h-14 rounded-full bg-[#FEE2E2] flex items-center justify-center mb-4">
        <Newspaper className="w-7 h-7 text-[#E21B22]" />
      </div>
      <h2 className="text-[calc(18px*var(--dnp-scale,1.18))] font-extrabold text-[#1A1A1A]">
        We couldn&apos;t load today&apos;s news
      </h2>
      <p className="mt-2 text-[calc(13px*var(--dnp-scale,1.18))] text-[#555] leading-snug max-w-[280px]">
        {newsRetryState === "failed"
          ? "Still no luck. Please check your internet connection and try again in a moment."
          : "Something went wrong while fetching the latest 4-Pointer briefs. Please try again."}
      </p>
      <button
        type="button"
        onClick={retryNewsLoad}
        disabled={newsRetryState === "loading"}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E21B22] text-white font-extrabold text-[calc(13px*var(--dnp-scale,1.18))] disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw className={`w-4 h-4 ${newsRetryState === "loading" ? "animate-spin" : ""}`} />
        {newsRetryState === "loading" ? "Loading…" : "Try again"}
      </button>
    </div>
  );

  // Today's biggest stories: covered by more newsrooms, higher impact, still fresh
  const topStories = useMemo(() => {
    const newest = Math.max(0, ...allStories.map((s) => Date.parse(s.publishedAt)));
    const rank = (s: DecodedStory) =>
      (s.corroboratedSources?.length || 1) * 3 + (s.impactScore || 0) - (newest - Date.parse(s.publishedAt)) / 3_600_000 * 0.3;
    return allStories
      .filter((s) => newest - Date.parse(s.publishedAt) <= 24 * 3_600_000)
      .sort((a, b) => rank(b) - rank(a))
      // One headline per event: skip a story that shares 3+ words with one ranked higher
      .filter((s, i, list) => !list.slice(0, i).some((other) => sharedWords(s.headline, other.headline) >= 3))
      .slice(0, TOP_COUNT);
  }, [allStories]);

  // Cards: the top headlines first, then the latest, plus any story opened from search or an alert
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const swipeStories = useMemo(() => {
    const top = new Set(topStories.map((s) => s.id));
    const list = [...topStories, ...allStories.filter((s) => !top.has(s.id))].slice(0, DECK_SIZE);
    const pinned = allStories.find((s) => s.id === pinnedId);
    return pinned && !list.includes(pinned) ? [...list, pinned] : list;
  }, [allStories, topStories, pinnedId]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchResults = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return allStories
      .filter((s) => {
        const text = [s.headline, s.signal, s.category, s.source, ...s.decodePoints].join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }, [allStories, query]);
  const audioQueue = useMemo(() => allStories.slice(0, 5), [allStories]);
  const dailyQuiz = useMemo(() => buildDailyQuiz(allStories, istDateKey), [allStories, istDateKey]);

  // Story translation (Settings → Reading Preferences → Language). Each story is translated once per language and cached on the phone.
  const [translations, setTranslations] = useState<Record<string, StoryText>>({});
  const translationPending = useRef(new Set<string>());
  const translationFailed = useRef(new Set<string>());
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("dnp_translations") || "null");
      if (saved && typeof saved === "object") setTranslations(saved as Record<string, StoryText>);
    } catch {}
  }, []);
  useEffect(() => {
    if (lang === "en") return;
    // The story on screen, the next few, and the top headlines
    const visible = [...topStories, ...swipeStories.slice(Math.max(0, swipeIndex - 1), swipeIndex + 3)];
    const seen = new Set<string>();
    const todo = visible.filter((s) => {
      const key = `${lang}:${s.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return !translations[key] && !translationPending.current.has(key) && !translationFailed.current.has(key);
    });
    todo.slice(0, 3).forEach((s) => {
      const key = `${lang}:${s.id}`;
      translationPending.current.add(key);
      fetch("/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lang,
          id: s.id,
          text: {
            headline: s.headline,
            signal: s.signal,
            decodePoints: s.decodePoints,
            whyItMatters: s.whyItMatters,
            whatNext: s.whatNext,
          },
        }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<StoryText>) : Promise.reject(new Error(String(res.status)))))
        .then((data) => {
          setTranslations((prev) => {
            const kept = Object.fromEntries(Object.entries({ ...prev, [key]: data }).slice(-300));
            try {
              localStorage.setItem("dnp_translations", JSON.stringify(kept));
            } catch {}
            return kept;
          });
        })
        .catch(() => {
          translationFailed.current.add(key);
        })
        .finally(() => {
          translationPending.current.delete(key);
        });
    });
  }, [lang, swipeIndex, swipeStories, topStories, translations]);
  const localize = (s: DecodedStory): DecodedStory => {
    const t = lang === "en" ? undefined : translations[`${lang}:${s.id}`];
    return t
      ? { ...s, headline: t.headline, signal: t.signal, decodePoints: t.decodePoints, whyItMatters: t.whyItMatters, whatNext: t.whatNext }
      : s;
  };
  const translationNote = (s: DecodedStory) => {
    if (lang === "en" || translations[`${lang}:${s.id}`]) return "";
    return translationFailed.current.has(`${lang}:${s.id}`) ? "Showing English" : "Translating…";
  };

  const feedStories = useMemo(() => {
    if (myBeats.length === 0) return allStories;
    return allStories.filter((s) => myBeats.includes(s.category));
  }, [allStories, myBeats]);

  const savedStories = useMemo(
    () => allStories.filter((s) => savedIds.includes(s.id)),
    [allStories, savedIds]
  );

  // Shrink a card's text only as much as needed so the whole brief fits on one screen
  useEffect(() => {
    const deck = swipeContainerRef.current;
    if (activeTab !== "swipe" || !deck) return;
    const fit = () => {
      const nav = navRef.current?.offsetHeight ?? 64;
      setNavHeight(nav);
      const base = parseFloat(getComputedStyle(deck).getPropertyValue("--card-text")) || 1;
      deck.querySelectorAll<HTMLElement>("[data-card]").forEach((card) => {
        const body = card.querySelector<HTMLElement>("[data-card-body]");
        if (!body) return;
        const roomFor = (tier: string) => deck.clientHeight - (tier === "hard" ? 44 : 56);
        // Shrink the text from the reader's size down to 100% at most (never below 17px)
        const shrink = (tier: string) => {
          let size = base;
          body.style.setProperty("--card-text", String(size));
          while (body.offsetHeight > roomFor(tier) && size > 1) {
            size = Math.max(1, size - 0.03);
            body.style.setProperty("--card-text", size.toFixed(2));
          }
          return body.offsetHeight <= roomFor(tier);
        };
        // 1. Full text at the reader's size.
        // 2. Hide the second decode point and shrink the text to fit.
        // 3. Last resort: trim long paragraphs and drop the photo strip.
        body.style.setProperty("--card-text", String(base));
        card.dataset.tight = "false";
        if (body.offsetHeight > roomFor("normal")) {
          card.dataset.tight = "true";
          if (!shrink("tight")) {
            card.dataset.tight = "hard";
            shrink("hard");
          }
        }
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(deck);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [activeTab, fontScale, swipeStories, translations]);

  // Show one story as a card on the Swipe tab (top headlines, search, news alerts)
  const openStory = (id: string) => {
    setSearchOpen(false);
    setPinnedId(id);
    setPendingId(id);
    setActiveTab("swipe");
  };

  useEffect(() => {
    if (!pendingId || activeTab !== "swipe") return;
    const t = setTimeout(() => {
      const index = swipeStories.findIndex((s) => s.id === pendingId);
      const el = swipeContainerRef.current;
      if (index >= 0 && el) {
        setSwipeIndex(index + 1);
        setBarsShown(false);
        el.scrollTo({ top: (index + 1) * el.clientHeight, behavior: "instant" });
      }
      setPendingId(null);
    }, 100);
    return () => clearTimeout(t);
  }, [pendingId, activeTab, swipeStories]);

  // A tapped news alert opens the app at ?story=<id>: show that card
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("story");
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    openStory(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pull down from the top of any tab to fetch the latest feed without losing your place in the app
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pull, setPull] = useState(0);
  const pullStart = useRef<{ x: number; y: number } | null>(null);
  const PULL_TRIGGER = 70;

  const handlePullStart = (e: React.TouchEvent<HTMLElement>) => {
    pullStart.current = null;
    if (e.touches.length !== 1 || refreshing) return;
    // Only when every scrollable area under the finger is already at its top
    for (let el = e.target as HTMLElement | null; el && el !== e.currentTarget; el = el.parentElement) {
      if (el.scrollTop > 0) return;
    }
    pullStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handlePullMove = (e: React.TouchEvent) => {
    const start = pullStart.current;
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    setPull(dy > 0 && dy > Math.abs(dx) ? Math.min(100, dy / 2) : 0);
  };

  const handlePullEnd = () => {
    pullStart.current = null;
    if (pull >= PULL_TRIGGER && !isOffline) startRefresh(() => router.refresh());
    setPull(0);
  };

  // Register Service Worker, Offline listeners, PWA install prompt, and localStorage state
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalledBadge(true);
      setDeferredPrompt(null);
      setShowInstallModal(false);
      setShowInstallBanner(false);
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    setIsOffline(!navigator.onLine);
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushStatus(Notification.permission as "default" | "granted" | "denied");
    } else {
      setPushStatus("unsupported");
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    // Gentle install prompt for phone visitors in the browser (not the installed app), until dismissed
    const isInstalledApp =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let bannerHidden = false;
    try {
      bannerHidden = localStorage.getItem("dnp_install_banner_hidden") === "1";
    } catch {}
    // Opened from the website's "Get Free App" button on a phone: show the install prompt right away, even if dismissed before
    const openedToInstall = new URLSearchParams(window.location.search).get("install") === "1";
    if (!isInstalledApp && (openedToInstall || (!bannerHidden && window.innerWidth < 768))) setShowInstallBanner(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    try {
      const saved = JSON.parse(localStorage.getItem("dnp_saved_ids") || "[]");
      if (Array.isArray(saved)) setSavedIds(saved);

      const beats = JSON.parse(localStorage.getItem("dnp_my_beats") || "[]");
      if (Array.isArray(beats)) setMyBeats(beats);

      const readToday = JSON.parse(localStorage.getItem(`dnp_read_${istDateKey}`) || "[]");
      if (Array.isArray(readToday)) setReadIds(readToday);

      const savedQuiz = JSON.parse(localStorage.getItem(`dnp_quiz_${istDateKey}`) || "{}");
      if (savedQuiz && typeof savedQuiz === "object") setQuizAnswers(savedQuiz);

      const savedProfile = JSON.parse(localStorage.getItem("dnp_local_profile") || "null");
      if (savedProfile && typeof savedProfile === "object") {
        if (typeof savedProfile.name === "string") {
          setReaderName(savedProfile.name);
          setDraftName(savedProfile.name);
        }
        if (typeof savedProfile.city === "string") {
          setReaderCity(savedProfile.city);
          setDraftCity(savedProfile.city);
        }
      }

      const savedPrefs = JSON.parse(localStorage.getItem("dnp_reading_prefs") || "null");
      if (savedPrefs && typeof savedPrefs === "object") {
        if (savedPrefs.fontScale === "sm" || savedPrefs.fontScale === "md" || savedPrefs.fontScale === "lg") {
          setFontScale(savedPrefs.fontScale);
        }
        if (savedPrefs.themeMode === "light" || savedPrefs.themeMode === "dark" || savedPrefs.themeMode === "system") {
          setThemeMode(savedPrefs.themeMode);
        }
        if (isReaderLang(savedPrefs.lang)) setLang(savedPrefs.lang);
        if (savedPrefs.audioRate === 1 || savedPrefs.audioRate === 1.25) {
          setAudioRate(savedPrefs.audioRate);
          audioRateRef.current = savedPrefs.audioRate;
        }
      }

      // Daily Streak calculation
      const lastVisit = localStorage.getItem("dnp_last_visit");
      const prevStreak = Number(localStorage.getItem("dnp_streak") || "0");
      if (lastVisit === istDateKey) {
        setStreakDays(Math.max(1, prevStreak));
      } else {
        const nextStreak = prevStreak > 0 ? prevStreak + 1 : 1;
        localStorage.setItem("dnp_last_visit", istDateKey);
        localStorage.setItem("dnp_streak", String(nextStreak));
        setStreakDays(nextStreak);
      }
    } catch {
      // Ignore storage errors
    }

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemPrefersDark(mq.matches);
    const onThemeChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener("change", onThemeChange);

    return () => {
      mq.removeEventListener("change", onThemeChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [istDateKey]);

  // Track viewed cards for daily reading count
  useEffect(() => {
    const current = swipeStories[swipeIndex - 1];
    if (!current) return;
    setReadIds((prev) => {
      if (prev.includes(current.id)) return prev;
      const next = [...prev, current.id];
      try {
        localStorage.setItem(`dnp_read_${istDateKey}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [swipeIndex, swipeStories, istDateKey]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem("dnp_saved_ids", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleBeat = (cat: Category) => {
    setMyBeats((prev) => {
      const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
      try {
        localStorage.setItem("dnp_my_beats", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledBadge(true);
        setDeferredPrompt(null);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  // Chai & Commute Audio Brief controls (Web Speech API — ₹0)
  const speakIndex = (idx: number, rateVal: 1 | 1.25 = audioRateRef.current) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const st = audioQueue[idx];
    if (!st) {
      setAudioPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    audioIdxRef.current = idx;
    setAudioIdx(idx);
    setAudioActive(true);
    setAudioPlaying(true);

    const script = `Brief ${idx + 1}. ${st.headline}. The Signal: ${st.signal}. India Lens: ${st.whyItMatters}`;
    const utter = new SpeechSynthesisUtterance(script);
    utter.lang = "en-IN";
    utter.rate = rateVal;
    const voices = window.speechSynthesis.getVoices();
    const indianVoice = voices.find((v) => v.lang.toLowerCase().includes("en-in"));
    if (indianVoice) utter.voice = indianVoice;
    utter.onend = () => {
      const nextIdx = audioIdxRef.current + 1;
      if (nextIdx < audioQueue.length) {
        speakIndex(nextIdx, audioRateRef.current);
      } else {
        setAudioPlaying(false);
      }
    };
    window.speechSynthesis.speak(utter);
  };

  const toggleAudioPlay = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!audioActive) {
      speakIndex(0);
      return;
    }
    if (audioPlaying) {
      window.speechSynthesis.cancel();
      setAudioPlaying(false);
    } else {
      speakIndex(audioIdx);
    }
  };

  const cycleAudioRate = () => {
    const nextRate: 1 | 1.25 = audioRate === 1 ? 1.25 : 1;
    setAudioRate(nextRate);
    audioRateRef.current = nextRate;
    if (audioPlaying) speakIndex(audioIdx, nextRate);
  };

  const closeAudio = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAudioPlaying(false);
    setAudioActive(false);
  };

  // WhatsApp Share Card trigger
  const handleOpenShareCard = async (story: DecodedStory) => {
    setShareBusy(true);
    try {
      const { dataUrl, blob } = await generateWhatsAppShareCard(story);
      setShareModal({ story, dataUrl, blob });
    } catch {
      // Fallback WhatsApp text share
      const msg = encodeURIComponent(
        `${story.headline}\n\n01 / Signal: ${story.signal}\n\nRead in 45s on Daily News Pointers: https://app.dailynewspointers.in`
      );
      window.open(`https://wa.me/?text=${msg}`, "_blank", "noopener,noreferrer");
    } finally {
      setShareBusy(false);
    }
  };

  const handleNativeShareCard = async () => {
    if (!shareModal) return;
    const file = new File([shareModal.blob], "daily-news-pointers-brief.png", {
      type: "image/png",
    });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: shareModal.story.headline,
          text: `${shareModal.story.headline} — Read 45-second explainers at dailynewspointers.in`,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    const a = document.createElement("a");
    a.href = shareModal.dataUrl;
    a.download = `DNP-${shareModal.story.id}.png`;
    a.click();
  };

  const handleSwipeScroll = () => {
    const el = swipeContainerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== swipeIndex && idx >= 0 && idx <= swipeStories.length) {
      setSwipeIndex(idx);
      setBarsShown(false);
    }
  };

  const jumpSwipe = (delta: number) => {
    const el = swipeContainerRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(swipeStories.length, swipeIndex + delta));
    setSwipeIndex(next);
    el.scrollTo({ top: next * el.clientHeight, behavior: "smooth" });
  };

  const handleAnswerQuiz = (qId: string, optionIdx: number) => {
    if (quizAnswers[qId] !== undefined) return;
    const next = { ...quizAnswers, [qId]: optionIdx };
    setQuizAnswers(next);
    try {
      localStorage.setItem(`dnp_quiz_${istDateKey}`, JSON.stringify(next));
    } catch {}
  };

  const quizScore = dailyQuiz.reduce(
    (acc, q) => acc + (quizAnswers[q.id] === q.correctIndex ? 1 : 0),
    0
  );
  const quizCompleted = dailyQuiz.length > 0 && Object.keys(quizAnswers).length >= dailyQuiz.length;

  return (
    <div className="min-h-dvh bg-[#F3F4F6] flex justify-center font-sans">
      {/* Sleek Mobile App Container (full-width on phones, centered app frame on desktop) */}
      <div
        data-dnp-font={fontScale}
        data-dnp-theme={themeMode === "system" ? (systemPrefersDark ? "dark" : "light") : themeMode}
        className="w-full max-w-[460px] h-dvh bg-white flex flex-col relative shadow-2xl overflow-hidden border-x border-[#E5E7EB]"
      >
        {/* 1. COMPACT APP HEADER */}
        <header
          onClick={keepBars}
          inert={!barsVisible}
          className={`dnp-keep bg-[#0B0F1A] text-white px-3 py-2 flex items-center justify-between gap-2 z-30 border-b-2 border-[#E21B22] transition-transform duration-300 ${
            immersive ? "absolute top-0 left-0 right-0" : "shrink-0"
          } ${barsVisible ? "translate-y-0" : "-translate-y-full"}`}
        >
          {/* One button each side keeps the brand centred; pulling down refreshes */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Search news"
            aria-label="Search news"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-white transition-colors cursor-pointer shrink-0 hover:bg-[#1E293B]"
          >
            <Search className="w-5 h-5" />
          </button>

          <div className="flex items-center justify-center min-w-0 dnp-keep">
            <img src="/brand/dnp-mark-wordmark-light.png" alt="DNP. Daily News Pointers" className="h-10 w-auto" />
          </div>

          <button
            type="button"
            onClick={toggleAudioPlay}
            title="Listen to Today's Top 5 Briefs"
            aria-label="Listen to today's top 5 briefs"
            className={`inline-flex items-center justify-center w-10 h-10 rounded-full text-white transition-colors cursor-pointer shrink-0 ${audioPlaying ? "bg-[#E21B22]" : "hover:bg-[#1E293B]"}`}
          >
            <Headphones className="w-5 h-5" />
          </button>
        </header>

        {/* Search screen */}
        {searchOpen && (
          <div role="dialog" aria-label="Search news" className="absolute inset-0 z-50 bg-white flex flex-col">
            <div className="flex items-center gap-2 p-3 border-b border-[#ECECEC]">
              <div className="flex-1 flex items-center gap-2 rounded-full bg-[#F4F5F7] px-3.5">
                <Search className="w-4 h-4 shrink-0 text-[#6B6B6B]" />
                <input
                  autoFocus
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search news, e.g. RBI, UPI, ISRO"
                  aria-label="Search news"
                  className="w-full min-w-0 bg-transparent py-2.5 text-[16px] text-[#141414] outline-none"
                />
              </div>
              <button type="button" onClick={() => setSearchOpen(false)} className="text-[14px] font-extrabold text-[#E21B22] px-1 cursor-pointer">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4">
              <div role="status" className="py-2.5 text-[12px] font-bold text-[#6B6B6B]">
                {query.trim()
                  ? `${searchResults.length} ${searchResults.length === 1 ? "story" : "stories"} found`
                  : `Search ${allStories.length} stories from the last 48 hours`}
              </div>
              {searchResults.map((st) => (
                <button key={st.id} type="button" onClick={() => openStory(st.id)} className="w-full text-left py-3 border-b border-[#ECECEC] cursor-pointer">
                  <span className="block text-[15px] font-extrabold leading-snug text-[#141414]">{st.headline}</span>
                  <span suppressHydrationWarning className="block mt-1 text-[11px] font-bold uppercase text-[#6B6B6B]">
                    {st.category} · {timeAgo(st.publishedAt)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Offline Banner */}
        {isOffline && (
          <div className="bg-[#FEF3C7] text-[#92400E] px-3 py-1 text-[calc(11px*var(--dnp-scale,1.18))] font-bold flex items-center justify-center gap-1.5 shrink-0">
            <WifiOff className="w-3.5 h-3.5" />
            Offline Mode — Reading cached 48-hour 4-Pointer briefs
          </div>
        )}

        {/* 2. MAIN APP VIEWPORT */}
        <main
          onClick={handleReaderTap}
          onTouchStart={handlePullStart}
          onTouchMove={handlePullMove}
          onTouchEnd={handlePullEnd}
          onTouchCancel={() => {
            pullStart.current = null;
            setPull(0);
          }}
          className="flex-1 min-h-0 relative overflow-hidden"
        >
          {/* Pull-to-refresh indicator */}
          {(pull > 8 || refreshing) && (
            <div
              role="status"
              className="dnp-keep absolute left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 whitespace-nowrap rounded-full bg-[#0B0F1A] text-white px-3.5 py-2 text-[12px] font-bold shadow-lg pointer-events-none"
              style={{ top: refreshing ? 16 : Math.min(pull, PULL_TRIGGER) - 30 }}
            >
              <RefreshCw
                className={`w-4 h-4 text-[#FF6B70] ${refreshing ? "animate-spin" : ""}`}
                style={refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }}
              />
              {refreshing ? "Refreshing…" : isOffline ? "You're offline" : pull >= PULL_TRIGGER ? "Release to refresh" : "Pull to refresh"}
            </div>
          )}
          {/* TAB 1: INSHORTS-STYLE 4-POINTER SWIPE DECK */}
          {activeTab === "swipe" && swipeStories.length === 0 && newsLoadError}
          {activeTab === "swipe" && swipeStories.length > 0 && (
            <div className="h-full relative">
              {/* Top Swipe Progress Bar */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-[#E5E7EB] z-20">
                <div
                  className="h-full bg-[#E21B22] transition-all duration-300"
                  style={{
                    width: `${(swipeIndex / Math.max(1, swipeStories.length)) * 100}%`,
                  }}
                />
              </div>

              <div
                ref={swipeContainerRef}
                onScroll={handleSwipeScroll}
                className="h-full overflow-y-auto overscroll-contain snap-y snap-mandatory scroll-smooth no-scrollbar"
              >
                <section className="h-full snap-start snap-always overflow-y-auto no-scrollbar bg-[#F4F5F7] flex flex-col">
                  {/* Masthead band */}
                  <div className="dnp-keep bg-gradient-to-br from-[#0B0F1A] via-[#1B1230] to-[#8F1118] text-white px-4 pt-4 pb-14 flex items-start justify-between gap-2 shrink-0">
                    <div>
                      <DnpMark dark className="inline-block w-6 h-6 mr-2 align-middle" />
                      <div suppressHydrationWarning className="inline-block align-middle rounded-full bg-[#FFD600] text-[#0B0F1A] px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider">
                        {istDateLabel}
                      </div>
                      <h2 className="mt-1.5 text-[25px] font-extrabold leading-tight tracking-tight">
                        Top News of the Day<span className="text-[#FF4D54]">.</span>
                      </h2>
                      <div className="text-[13px] font-bold text-[#FFB3B6] font-hindi">आज की बड़ी खबरें</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSearchOpen(true);
                      }}
                      aria-label="Search news"
                      className="w-10 h-10 shrink-0 rounded-full bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                    >
                      <Search className="w-5 h-5" />
                    </button>
                  </div>

                  <ol className="px-3 -mt-11 space-y-2 flex-1">
                    {topStories.map((raw, i) => {
                  const st = localize(raw);
                      const color = TOP_COLORS[i % TOP_COLORS.length];
                      const photo = st.media?.url && (
                        <img
                          src={st.media.url}
                          alt=""
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (st.media.fallbackUrl && img.src !== st.media.fallbackUrl) img.src = st.media.fallbackUrl;
                          }}
                          className={`absolute inset-0 w-full h-full object-cover ${i === 0 ? "object-center" : "object-top"}`}
                        />
                      );
                      return (
                        <li key={st.id}>
                          {i === 0 ? (
                            <button
                              type="button"
                              onClick={() => openStory(st.id)}
                              className="dnp-keep relative block w-full h-[190px] rounded-2xl overflow-hidden bg-[#1F2937] text-left shadow-lg cursor-pointer active:scale-[0.98] transition-transform"
                            >
                              {photo}
                              <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />
                              <span className="absolute left-3.5 right-3.5 bottom-3 text-white">
                                <span className="inline-block rounded-full bg-[#E21B22] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                                  No. 1 · {st.category}
                                </span>
                                <span className="block mt-1.5 text-[calc(15.5px*var(--dnp-scale,1.18))] font-extrabold leading-snug line-clamp-3">{st.headline}</span>
                                <span className="mt-1 flex items-center gap-1 text-[11.5px] font-bold text-[#FFD600]">
                                  Read story <ArrowRight className="w-3.5 h-3.5" />
                                </span>
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openStory(st.id)}
                              style={{ borderLeftColor: color }}
                              className="w-full flex items-center gap-3 rounded-2xl bg-white border-l-4 shadow-sm p-2.5 text-left cursor-pointer active:scale-[0.98] transition-transform"
                            >
                              <span className="relative w-[68px] h-[68px] shrink-0 rounded-xl overflow-hidden bg-[#1F2937]">
                                {photo}
                                <span style={{ background: color }} className="absolute left-0 top-0 min-w-[20px] px-1.5 py-0.5 rounded-br-lg text-center text-[11px] font-extrabold text-white">
                                  {i + 1}
                                </span>
                              </span>
                              <span className="min-w-0 flex-1">
                                <span style={{ color }} className="block text-[10px] font-extrabold uppercase tracking-wider">{st.category}</span>
                                <span className="block mt-0.5 text-[calc(12.5px*var(--dnp-scale,1.18))] font-extrabold leading-snug text-[#141414] line-clamp-3">{st.headline}</span>
                              </span>
                              <ArrowRight aria-hidden className="w-4 h-4 shrink-0" style={{ color }} />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  <div className="py-3 flex items-center justify-center gap-1 text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold text-[#595959]">
                    Swipe up for full stories <ChevronUp className="w-4 h-4" />
                  </div>
                </section>

                {swipeStories.map((rawStory, idx) => {
                  const story = localize(rawStory);
                  const isSaved = savedIds.includes(story.id);
                  return (
                    <section
                      key={story.id}
                      data-card
                      data-story={story.id}
                      className="h-full snap-start snap-always relative bg-white overflow-hidden"
                    >
                      <div className="h-full flex flex-col overflow-y-auto no-scrollbar">
                        {/* Photo takes whatever height the text leaves free */}
                        <div className="photo-box relative w-full flex-1 min-h-[56px] bg-[#111827] overflow-hidden">
                          {story.media?.url && (
                            <img
                              src={story.media.url}
                              alt={story.headline}
                              loading="lazy"
                              className="absolute inset-0 w-full h-full object-cover object-top"
                            />
                          )}
                          <div className="absolute top-3 left-3 flex items-center gap-1.5">
                            <span className="bg-[#E21B22] text-white text-[calc(10px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full shadow">
                              {story.category}
                            </span>
                            {story.region === "GLOBAL" && (
                              <span className="bg-[#0B0F1A]/85 text-[#FFD600] text-[calc(10px*var(--dnp-scale,1.18))] font-extrabold uppercase px-2 py-1 rounded-full">
                                GLOBAL
                              </span>
                            )}
                          </div>
                          <span className="absolute top-3 right-3 bg-[#0B0F1A]/80 text-white text-[calc(10px*var(--dnp-scale,1.18))] font-bold px-2.5 py-1 rounded-full">
                            {idx + 1} / {swipeStories.length}
                          </span>
                        </div>

                        {/* Crisp 4-Pointer Body */}
                        <div data-card-body className="shrink-0 px-4 pt-3 pb-3 space-y-3">
                          <div className="flex items-center justify-between text-[calc(12.5px*var(--card-text,1))] text-[#595959] font-semibold">
                            <span>{story.readTimeSec}s 4-Pointer Read{translationNote(rawStory) && <span className="ml-2 text-[#E21B22]">· {translationNote(rawStory)}</span>}</span>
                            <span suppressHydrationWarning>{timeAgo(story.publishedAt)}</span>
                          </div>

                          <h1 className="text-[calc(23px*var(--card-text,1))] leading-[1.3] font-extrabold text-[#141414]">{story.headline}</h1>

                          {/* 01 / THE SIGNAL */}
                          <div className="border-l-[3px] border-[#E21B22] bg-[#F6F6F6] rounded-r-lg px-3 py-2">
                            <div className="text-[calc(12px*var(--card-text,1))] font-extrabold tracking-wider uppercase text-[#E21B22] mb-1">01 / The Signal</div>
                            <p className="clamp-4 text-[calc(17px*var(--card-text,1))] leading-[1.5] text-[#1F1F1F] font-semibold">{story.signal}</p>
                          </div>

                          {/* 02 / THE DECODE (top 2 points) */}
                          <div className="space-y-2">
                            <div className="text-[calc(12px*var(--card-text,1))] font-extrabold tracking-wider uppercase text-[#595959]">02 / The Decode</div>
                            {story.decodePoints.slice(0, 2).map((pt, i) => (
                              <div key={i} className={`flex items-start gap-2.5 text-[calc(17px*var(--card-text,1))] leading-[1.5] text-[#1F1F1F] ${i === 1 ? "decode-2" : ""}`}>
                                <span className="font-extrabold text-[#E21B22] shrink-0">0{i + 1}</span>
                                <span className="clamp-3">{pt}</span>
                              </div>
                            ))}
                          </div>

                          {/* 03 / INDIA LENS & 04 / WHAT NEXT */}
                          <div>
                            <div className="text-[calc(12px*var(--card-text,1))] font-extrabold tracking-wider uppercase text-[#E21B22] mb-1">03 / India Lens</div>
                            <p className="clamp-3 text-[calc(17px*var(--card-text,1))] leading-[1.5] text-[#1F1F1F]">{story.whyItMatters}</p>
                          </div>
                          <div>
                            <div className="text-[calc(12px*var(--card-text,1))] font-extrabold tracking-wider uppercase text-[#E21B22] mb-1">04 / What Next</div>
                            <p className="clamp-3 text-[calc(17px*var(--card-text,1))] leading-[1.5] text-[#1F1F1F]">{story.whatNext}</p>
                          </div>
                        </div>

                      {/* Card Action Bar (WhatsApp Share Card, Audio, Bookmark, Swipe Arrows) */}
                      </div>

                      <div
                        inert={!barsVisible}
                        onClick={keepBars}
                        style={{ bottom: navHeight }}
                        className={`absolute left-0 right-0 px-4 py-2 border-t border-[#F0F0F0] bg-[#FAFAFA] flex items-center justify-between gap-2 transition-all duration-300 ${
                          barsVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenShareCard(rawStory)}
                            disabled={shareBusy}
                            className="inline-flex items-center gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold px-3 py-1.5 rounded-full cursor-pointer shadow-sm"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            WhatsApp Card
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSave(story.id)}
                            aria-pressed={isSaved}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold cursor-pointer ${
                              isSaved
                                ? "bg-[#141414] text-white"
                                : "bg-white border border-[#E5E7EB] text-[#1A1A1A]"
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" fill={isSaved ? "currentColor" : "none"} />
                            {isSaved ? "Saved" : "Save"}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => jumpSwipe(-1)}
                            aria-label="Previous brief"
                            className="p-1.5 rounded-full bg-white border border-[#E5E7EB] text-[#1A1A1A] disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpSwipe(1)}
                            disabled={idx === swipeStories.length - 1}
                            aria-label="Next brief"
                            className="p-1.5 rounded-full bg-[#E21B22] text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: PERSONALIZED "MY BEATS" FEED + LIVE MARKETS */}
          {activeTab === "feed" && (
            <div className="h-full overflow-y-auto pb-20">
              {/* Live Moving Market Ticker */}
              <MarketTicker initialFeed={initialMarketFeed} />

              {/* Compact Metro Weather Strip */}
              <div className="px-4 py-2 bg-[#FAFAFA] border-b border-[#ECECEC] flex items-center justify-between text-[calc(11px*var(--dnp-scale,1.18))] font-bold text-[#333]">
                {initialWeather.map((w) => (
                  <span key={w.code}>
                    {w.code} <span className="text-[#E21B22]">{w.tempC}°C</span>
                  </span>
                ))}
              </div>

              {/* My Beats Personalizer */}
              <div className="p-4 border-b border-[#ECECEC] bg-white">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#E21B22] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Personalize My Beats
                  </span>
                  {myBeats.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMyBeats([]);
                        try {
                          localStorage.setItem("dnp_my_beats", "[]");
                        } catch {}
                      }}
                      className="text-[calc(11px*var(--dnp-scale,1.18))] font-bold text-[#595959] underline cursor-pointer"
                    >
                      Show All
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CATEGORIES.map((cat) => {
                    const active = myBeats.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleBeat(cat)}
                        aria-pressed={myBeats.includes(cat)}
                        className={`px-2.5 py-1 rounded-full text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#E21B22] text-white"
                            : "bg-[#F3F4F6] text-[#1A1A1A] hover:bg-[#E5E7EB]"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Story List */}
              {allStories.length === 0 && <div className="h-[420px]">{newsLoadError}</div>}
              <div className="p-4 space-y-4">
                {feedStories.map((story) => {
                  const isSaved = savedIds.includes(story.id);
                  return (
                    <article
                      key={story.id}
                      data-story={story.id}
                      className="rounded-2xl border border-[#ECECEC] bg-white overflow-hidden shadow-xs"
                    >
                      {story.media?.url && (
                        <img
                          src={story.media.url}
                          alt={story.headline}
                          loading="lazy"
                          className="w-full aspect-video object-cover object-top"
                        />
                      )}
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[calc(11px*var(--dnp-scale,1.18))] font-bold">
                          <span className="text-[#E21B22] uppercase">{story.category}</span>
                          <span suppressHydrationWarning className="text-[#595959]">
                            {timeAgo(story.publishedAt)}
                          </span>
                        </div>
                        <h3 className="text-[calc(16px*var(--dnp-scale,1.18))] font-extrabold leading-snug text-[#141414]">
                          {story.headline}
                        </h3>
                        <p className="text-[calc(13px*var(--dnp-scale,1.18))] leading-relaxed text-[#404040]">{story.signal}</p>
                        <div className="pt-1 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => handleOpenShareCard(story)}
                            className="inline-flex items-center gap-1 text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold text-[#16A34A] cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" /> Share Card
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSave(story.id)}
                            className="inline-flex items-center gap-1 text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold text-[#141414] cursor-pointer"
                          >
                            <Bookmark className="w-3.5 h-3.5" fill={isSaved ? "currentColor" : "none"} />
                            {isSaved ? "Saved" : "Save"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: DEDICATED @DAILYNEWSPOINTERS VIDEO HUB */}
          {activeTab === "watch" && (
            <div className="dnp-keep h-full overflow-y-auto bg-[#0B0F1A] text-white p-4 pb-20 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold tracking-widest uppercase text-[#FF5C62]">
                    @DAILYNEWSPOINTERS
                  </div>
                  <h2 className="text-[calc(20px*var(--dnp-scale,1.18))] font-extrabold">Watch &amp; Decode</h2>
                </div>
                <a
                  href="https://www.youtube.com/@dailynewspointers?sub_confirmation=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#E21B22] hover:bg-[#C8161D] text-white text-[calc(12px*var(--dnp-scale,1.18))] font-extrabold px-3.5 py-1.5 rounded-full inline-flex items-center gap-1"
                >
                  Subscribe
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>

              {watchVideos.map((vid) => (
                <div
                  key={vid.id}
                  className="rounded-2xl bg-[#141A29] border border-[#242D40] overflow-hidden"
                >
                  <div className="px-3.5 py-2 flex items-center justify-between text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold tracking-wider">
                    <span className="text-[#FFD600]">{vid.tag}</span>
                    <span className="text-[#94A3B8]">
                      {vid.publishedAt ? timeAgo(vid.publishedAt) : vid.duration}
                    </span>
                  </div>
                  <div className={`relative w-full bg-black ${vid.type === "short" ? "aspect-[9/14]" : "aspect-video"}`}>
                    <iframe
                      src={`https://www.youtube.com/embed/${vid.id}?rel=0&modestbranding=1`}
                      title={vid.title}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  </div>
                  <div className="p-3.5">
                    <h3 className="text-[calc(15px*var(--dnp-scale,1.18))] font-extrabold leading-snug text-white">
                      {vid.title}
                    </h3>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: DAILY 30-SECOND CURRENT AFFAIRS QUIZ + STREAK */}
          {activeTab === "quiz" && (
            <div className="h-full overflow-y-auto p-4 pb-20 bg-[#FAFAFA] space-y-4">
              {/* Streak Banner */}
              <div className="rounded-2xl bg-[#0B0F1A] text-white p-4 flex items-center justify-between border border-[#242D40]">
                <div>
                  <div className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#FFD600]">
                    DAILY 30-SECOND CHALLENGE
                  </div>
                  <h2 className="text-[calc(19px*var(--dnp-scale,1.18))] font-extrabold mt-0.5">4-Pointer News Quiz</h2>
                  <p className="text-[calc(12px*var(--dnp-scale,1.18))] text-[#94A3B8] mt-0.5">
                    Test your recall from today&apos;s India &amp; global briefs
                  </p>
                </div>
                <div className="text-center bg-[#1E293B] border border-[#FFD600]/40 rounded-xl px-3.5 py-2 shrink-0">
                  <Flame className="w-5 h-5 fill-[#FF6B00] text-[#FF6B00] mx-auto" />
                  <div className="text-[calc(16px*var(--dnp-scale,1.18))] font-extrabold text-[#FFD600] leading-tight">
                    {streakDays} Day
                  </div>
                  <div className="text-[calc(9.5px*var(--dnp-scale,1.18))] text-[#94A3B8] font-bold uppercase">Streak</div>
                </div>
              </div>

              {dailyQuiz.map((q, idx) => {
                const chosen = quizAnswers[q.id];
                const answered = chosen !== undefined;
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white border border-[#ECECEC] p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-center justify-between text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold">
                      <span className="text-[#E21B22]">QUESTION 0{idx + 1} / 0{dailyQuiz.length}</span>
                      <span className="text-[#595959] uppercase">{q.category}</span>
                    </div>
                    <p className="text-[calc(14.5px*var(--dnp-scale,1.18))] font-bold text-[#141414] leading-snug">{q.prompt}</p>
                    <div className="space-y-2">
                      {q.options.map((opt, oIdx) => {
                        let cls =
                          "bg-[#F6F6F6] border-[#E5E7EB] text-[#1A1A1A] hover:border-[#141414]";
                        if (answered) {
                          if (oIdx === q.correctIndex) {
                            cls = "bg-[#DCFCE7] border-[#16A34A] text-[#14532D]";
                          } else if (oIdx === chosen) {
                            cls = "bg-[#FEE2E2] border-[#DC2626] text-[#7F1D1D]";
                          } else {
                            cls = "bg-[#FAFAFA] border-[#F0F0F0] text-[#9CA3AF]";
                          }
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={answered}
                            onClick={() => handleAnswerQuiz(q.id, oIdx)}
                            className={`w-full text-left px-3 py-2.5 rounded-xl border text-[calc(13px*var(--dnp-scale,1.18))] font-semibold transition-all cursor-pointer ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-[calc(12px*var(--dnp-scale,1.18))] text-[#334155]">
                        <span className="font-extrabold text-[#141414]">4-Pointer Fact: </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              {quizCompleted && (
                <div className="rounded-2xl bg-[#E21B22] text-white p-4 text-center space-y-2.5 shadow-md">
                  <Trophy className="w-8 h-8 text-[#FFD600] mx-auto" />
                  <div className="text-[calc(20px*var(--dnp-scale,1.18))] font-extrabold">
                    You scored {quizScore} / {dailyQuiz.length}!
                  </div>
                  <p className="text-[calc(12.5px*var(--dnp-scale,1.18))] text-white/90">
                    {quizScore === dailyQuiz.length
                      ? "Signal Master! You're sharper than 95% of readers today."
                      : "Great daily habit! Come back tomorrow to grow your streak."}
                  </p>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `🔥 I scored ${quizScore}/${dailyQuiz.length} on today's Daily News Pointers 30-Second News Quiz (${streakDays}-day streak)! Try it free: https://app.dailynewspointers.in`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-[#0B0F1A] text-[#FFD600] px-4 py-2 rounded-full text-[calc(12.5px*var(--dnp-scale,1.18))] font-extrabold"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share My Score on WhatsApp
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: SAVED OFFLINE LIBRARY & READER STATS */}
          {activeTab === "saved" && (
            <div className="h-full overflow-y-auto p-4 pb-20 space-y-4 bg-[#FAFAFA]">
              {/* Telegram channel link */}
              <a
                href="https://t.me/dailynewspointers"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-2xl bg-white border border-[#ECECEC] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[calc(15px*var(--dnp-scale,1.18))] font-extrabold text-[#141414]">Join our Telegram channel</div>
                  <div className="text-[calc(11.5px*var(--dnp-scale,1.18))] font-semibold text-[#595959]">Five new stories a day, straight to your phone</div>
                </div>
                <span className="text-[13px] font-extrabold text-white bg-[#229ED9] rounded-full px-3 py-1.5 shrink-0">Open</span>
              </a>
              {/* Local-Only Privacy-First Reader Profile */}
              <div className="rounded-2xl bg-white border border-[#ECECEC] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#141414] text-white flex items-center justify-center text-[calc(15px*var(--dnp-scale,1.18))] font-extrabold shrink-0">
                      {(readerName.trim()[0] || "R").toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[calc(15px*var(--dnp-scale,1.18))] font-extrabold text-[#141414] truncate">
                        {readerName.trim() || "DNP Reader"}
                      </div>
                      <div className="text-[calc(11.5px*var(--dnp-scale,1.18))] font-semibold text-[#595959] flex items-center gap-1.5">
                        <span>{readerCity}</span>
                        <span>·</span>
                        <span className="text-[#16A34A] font-bold">On-Device Only</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(readerName);
                      setDraftCity(readerCity);
                      setEditingProfile((v) => !v);
                    }}
                    className="text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold text-[#141414] bg-[#F4F5F7] hover:bg-[#E5E7EB] px-3 py-1.5 rounded-full shrink-0 cursor-pointer"
                  >
                    {editingProfile ? "Cancel" : "Edit"}
                  </button>
                </div>

                {editingProfile && (
                  <div className="pt-2 border-t border-[#ECECEC] space-y-2.5">
                    <div>
                      <label className="block text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#595959] mb-1">
                        First Name
                      </label>
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder="e.g., Gaurav"
                        maxLength={32}
                        className="w-full rounded-xl border border-[#D4D4D8] px-3 py-2 text-[calc(13px*var(--dnp-scale,1.18))] font-semibold text-[#141414] focus:outline-none focus:border-[#E21B22]"
                      />
                    </div>
                    <div>
                      <label className="block text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#595959] mb-1">
                        Home City
                      </label>
                      <select
                        value={draftCity}
                        onChange={(e) => setDraftCity(e.target.value)}
                        className="w-full rounded-xl border border-[#D4D4D8] px-3 py-2 text-[calc(13px*var(--dnp-scale,1.18))] font-semibold text-[#141414] bg-white focus:outline-none focus:border-[#E21B22]"
                      >
                        {["New Delhi", "Mumbai", "Bengaluru", "Kolkata", "Chennai", "Hyderabad", "Pune", "Ahmedabad", "Jaipur", "Other"].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const cleanName = draftName.trim();
                          setReaderName(cleanName);
                          setReaderCity(draftCity);
                          setEditingProfile(false);
                          try {
                            localStorage.setItem(
                              "dnp_local_profile",
                              JSON.stringify({ name: cleanName, city: draftCity })
                            );
                          } catch {}
                        }}
                        className="bg-[#E21B22] text-white text-[calc(12px*var(--dnp-scale,1.18))] font-extrabold px-4 py-2 rounded-full cursor-pointer"
                      >
                        Save on This Device
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            localStorage.removeItem("dnp_local_profile");
                            localStorage.removeItem("dnp_saved_ids");
                            localStorage.removeItem("dnp_my_beats");
                            localStorage.removeItem("dnp_streak");
                            localStorage.removeItem("dnp_last_visit");
                            localStorage.removeItem(`dnp_read_${istDateKey}`);
                            localStorage.removeItem(`dnp_quiz_${istDateKey}`);
                          } catch {}
                          setReaderName("");
                          setReaderCity("New Delhi");
                          setSavedIds([]);
                          setMyBeats([]);
                          setStreakDays(1);
                          setReadIds([]);
                          setQuizAnswers({});
                          setEditingProfile(false);
                        }}
                        className="text-[calc(11.5px*var(--dnp-scale,1.18))] font-bold text-[#595959] hover:text-[#E21B22] cursor-pointer"
                      >
                        Clear Local Data
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[calc(11px*var(--dnp-scale,1.18))] text-[#666666] leading-snug">
                  100% private: your profile, beats, streak &amp; saved briefs stay strictly on your phone. Zero sign-up, zero tracking.
                </p>
              </div>

              {/* Reader Stats Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-white rounded-2xl border border-[#ECECEC] p-3 text-center">
                  <div className="text-[calc(22px*var(--dnp-scale,1.18))] font-extrabold text-[#E21B22]">{streakDays}d</div>
                  <div className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-bold text-[#595959] uppercase">Streak</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#ECECEC] p-3 text-center">
                  <div className="text-[calc(22px*var(--dnp-scale,1.18))] font-extrabold text-[#141414]">{readIds.length}</div>
                  <div className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-bold text-[#595959] uppercase">Read Today</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#ECECEC] p-3 text-center">
                  <div className="text-[calc(22px*var(--dnp-scale,1.18))] font-extrabold text-[#16A34A]">{savedStories.length}</div>
                  <div className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-bold text-[#595959] uppercase">Saved</div>
                </div>
              </div>

              {/* Install App Banner */}
              <div className="dnp-keep rounded-2xl bg-[#0B0F1A] text-white p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold uppercase text-[#FFD600]">
                    ₹0 INSTALLABLE APP · OFFLINE READY
                  </div>
                  <div className="text-[calc(14px*var(--dnp-scale,1.18))] font-bold mt-0.5">
                    Add Daily News Pointers to Home Screen
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="bg-[#E21B22] text-white text-[calc(12px*var(--dnp-scale,1.18))] font-extrabold px-3.5 py-2 rounded-full shrink-0 cursor-pointer"
                >
                  Install
                </button>
              </div>

              {/* Free Push Notifications Card (OneSignal Web Push) */}
              <div className="rounded-2xl bg-white border border-[#ECECEC] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold uppercase text-[#E21B22]">
                    BREAKING &amp; EDITION ALERTS
                  </div>
                  <div className="text-[calc(13.5px*var(--dnp-scale,1.18))] font-extrabold text-[#141414] mt-0.5">
                    {pushStatus === "granted"
                      ? "Phone Alerts Active"
                      : pushStatus === "denied"
                        ? "Alerts Blocked in Browser"
                        : "Get the Top Story 3 Times a Day"}
                  </div>
                  <p className="text-[calc(11px*var(--dnp-scale,1.18))] text-[#666666] mt-0.5 leading-snug">
                    {pushStatus === "unsupported"
                      ? "On iPhone, tap Add to Home Screen first to enable push alerts."
                      : "8:30 AM, 1:30 PM and 7 PM. No email or phone number needed."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pushBusy || pushStatus === "granted" || pushStatus === "unsupported"}
                  onClick={async () => {
                    setPushBusy(true);
                    try {
                      const w = window as unknown as {
                        OneSignalDeferred?: Array<(os: { Notifications?: { requestPermission?: () => Promise<void> }; Slidedown?: { promptPush?: () => Promise<void> } }) => void>;
                      };
                      if (Array.isArray(w.OneSignalDeferred)) {
                        w.OneSignalDeferred.push(async (OneSignal) => {
                          if (OneSignal?.Notifications?.requestPermission) {
                            await OneSignal.Notifications.requestPermission();
                          } else if (OneSignal?.Slidedown?.promptPush) {
                            await OneSignal.Slidedown.promptPush();
                          }
                          if ("Notification" in window) {
                            setPushStatus(Notification.permission as "default" | "granted" | "denied");
                          }
                        });
                      } else if ("Notification" in window) {
                        const perm = await Notification.requestPermission();
                        setPushStatus(perm as "default" | "granted" | "denied");
                      }
                    } catch {
                      // Ignore prompt errors
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                  className={`text-[calc(12px*var(--dnp-scale,1.18))] font-extrabold px-3.5 py-2 rounded-full shrink-0 cursor-pointer ${
                    pushStatus === "granted"
                      ? "bg-[#DCFCE7] text-[#15803D]"
                      : pushStatus === "unsupported"
                        ? "bg-[#F4F5F7] text-[#71717A]"
                        : "bg-[#141414] text-white"
                  }`}
                >
                  {pushStatus === "granted" ? "Enabled" : pushBusy ? "..." : "Enable"}
                </button>
              </div>

              {/* Reading Preferences (Font Size, Theme, Audio Speed) */}
              <div className="rounded-2xl bg-white border border-[#ECECEC] p-4 space-y-3">
                <div className="text-[calc(11px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#E21B22]">
                  READING PREFERENCES
                </div>

                {/* Font Size */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold text-[#141414]">Text Size</span>
                  <div className="inline-flex rounded-full bg-[#F4F5F7] p-0.5">
                    {(
                      [
                        { id: "sm", label: "Small" },
                        { id: "md", label: "Medium" },
                        { id: "lg", label: "Large" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={fontScale === opt.id}
                        onClick={() => {
                          setFontScale(opt.id);
                          try {
                            localStorage.setItem(
                              "dnp_reading_prefs",
                              JSON.stringify({ fontScale: opt.id, themeMode, audioRate, lang })
                            );
                          } catch {}
                        }}
                        className={`px-3 py-1 rounded-full text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold cursor-pointer transition-colors ${
                          fontScale === opt.id
                            ? "bg-[#141414] text-white"
                            : "text-[#595959]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold text-[#141414]">Theme</span>
                  <div className="inline-flex rounded-full bg-[#F4F5F7] p-0.5">
                    {(
                      [
                        { id: "light", label: "Light" },
                        { id: "dark", label: "Dark" },
                        { id: "system", label: "System" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={themeMode === opt.id}
                        onClick={() => {
                          setThemeMode(opt.id);
                          try {
                            localStorage.setItem(
                              "dnp_reading_prefs",
                              JSON.stringify({ fontScale, themeMode: opt.id, audioRate, lang })
                            );
                          } catch {}
                        }}
                        className={`px-3 py-1 rounded-full text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold cursor-pointer transition-colors ${
                          themeMode === opt.id
                            ? "bg-[#141414] text-white"
                            : "text-[#595959]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audio Brief Speed */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold text-[#141414]">Audio Speed</span>
                  <div className="inline-flex rounded-full bg-[#F4F5F7] p-0.5">
                    {([1, 1.25] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        aria-pressed={audioRate === rate}
                        onClick={() => {
                          setAudioRate(rate);
                          audioRateRef.current = rate;
                          try {
                            localStorage.setItem(
                              "dnp_reading_prefs",
                              JSON.stringify({ fontScale, themeMode, audioRate: rate, lang })
                            );
                          } catch {}
                        }}
                        className={`px-3 py-1 rounded-full text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold cursor-pointer transition-colors ${
                          audioRate === rate
                            ? "bg-[#141414] text-white"
                            : "text-[#595959]"
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>
                {/* Reading Language */}
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="dnp-lang" className="text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold text-[#141414]">Language</label>
                  <select
                    id="dnp-lang"
                    value={lang}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (!isReaderLang(next)) return;
                      setLang(next);
                      try {
                        localStorage.setItem("dnp_reading_prefs", JSON.stringify({ fontScale, themeMode, audioRate, lang: next }));
                      } catch {}
                    }}
                    className="max-w-[60%] rounded-full bg-[#F4F5F7] px-3 py-1.5 text-[calc(11.5px*var(--dnp-scale,1.18))] font-extrabold text-[#141414] cursor-pointer"
                  >
                    {READER_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.code === "en" ? l.label : `${l.native} (${l.label})`}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[calc(11px*var(--dnp-scale,1.18))] leading-snug text-[#6B6B6B]">
                  Story text is translated in the app. Menus and headings stay in English.
                </p>
              </div>

              {/* Bookmarked Stories */}
              <div>
                <h3 className="text-[calc(13px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#595959] mb-2.5">
                  Saved Briefs ({savedStories.length})
                </h3>
                {savedStories.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECEC] p-6 text-center text-[calc(13px*var(--dnp-scale,1.18))] text-[#595959]">
                    Tap <strong>Save</strong> on any 4-Pointer card to build your offline reading list.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {savedStories.map((st) => (
                      <div key={st.id} data-story={st.id} className="rounded-2xl bg-white border border-[#ECECEC] p-3.5">
                        <div className="flex items-center justify-between text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold mb-1">
                          <span className="text-[#E21B22] uppercase">{st.category}</span>
                          <button
                            type="button"
                            onClick={() => toggleSave(st.id)}
                            className="text-[#595959] hover:text-[#E21B22] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="text-[calc(14.5px*var(--dnp-scale,1.18))] font-extrabold text-[#141414] leading-snug mb-1">
                          {st.headline}
                        </div>
                        <p className="text-[calc(12.5px*var(--dnp-scale,1.18))] text-[#404040] leading-relaxed">{st.signal}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 text-center">
                <a
                  href="https://www.dailynewspointers.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold text-[#1A1A1A] bg-white border border-[#E5E7EB] px-4 py-2 rounded-full hover:border-[#141414]"
                >
                  Open Full Desktop Website
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#E21B22]" />
                </a>
              </div>
            </div>
          )}

          {/* FLOATING CHAI & COMMUTE AUDIO MINI-PLAYER */}
          {audioActive && audioQueue[audioIdx] && (
            <div
              style={{ marginBottom: immersive && barsVisible ? navHeight : 0 }}
              className="dnp-keep absolute bottom-14 left-3 right-3 z-30 rounded-2xl bg-[#0B0F1A]/95 text-white border border-[#E21B22] px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2.5 backdrop-blur-md">
              <div className="min-w-0 flex-1">
                <div className="text-[calc(10px*var(--dnp-scale,1.18))] font-extrabold uppercase tracking-wider text-[#FFD600]">
                  CHAI &amp; COMMUTE BRIEF · {audioIdx + 1}/{audioQueue.length}
                </div>
                <div className="text-[calc(12.5px*var(--dnp-scale,1.18))] font-bold truncate">
                  {audioQueue[audioIdx].headline}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cycleAudioRate}
                  aria-label={`Playback speed ${audioRate}x, tap to change`}
                  className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold px-2 py-1 rounded bg-[#1E293B] text-[#FFD600] cursor-pointer"
                >
                  {audioRate}x
                </button>
                <button
                  type="button"
                  onClick={toggleAudioPlay}
                  aria-label="Play or pause audio brief"
                  className="w-8 h-8 rounded-full bg-[#E21B22] flex items-center justify-center cursor-pointer"
                >
                  {audioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => speakIndex((audioIdx + 1) % audioQueue.length)}
                  aria-label="Next story"
                  className="p-1.5 rounded-full bg-[#1E293B] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={closeAudio}
                  aria-label="Close audio player"
                  className="p-1 text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </main>

        {/* 3. NATIVE 5-TAB BOTTOM NAVIGATION BAR */}
        <nav
          ref={navRef}
          onClick={keepBars}
          inert={!barsVisible}
          className={`bg-white border-t border-[#E5E7EB] px-2 py-1.5 grid grid-cols-5 z-30 transition-transform duration-300 ${
            immersive ? "absolute bottom-0 left-0 right-0" : "shrink-0"
          } ${barsVisible ? "translate-y-0" : "translate-y-full"}`}
        >
          {(
            [
              { id: "swipe", label: "Swipe", Icon: Layers },
              { id: "feed", label: "My Beats", Icon: Newspaper },
              { id: "watch", label: "Watch", Icon: PlayCircle },
              { id: "quiz", label: "Quiz", Icon: Trophy },
              { id: "saved", label: "Settings", Icon: Settings },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer ${
                  active ? "text-[#E21B22]" : "text-[#6B7280] hover:text-[#141414]"
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : "stroke-[2]"}`} />
                <span className="text-[calc(10.5px*var(--dnp-scale,1.18))] font-extrabold mt-0.5">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* WHATSAPP SHARE CARD PREVIEW MODAL */}
        {shareModal && (
          <div className="absolute inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="w-full max-w-[380px] bg-white rounded-2xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-[#ECECEC] flex items-center justify-between">
                <span className="text-[calc(13px*var(--dnp-scale,1.18))] font-extrabold text-[#141414]">
                  WhatsApp / Story Share Card
                </span>
                <button
                  type="button"
                  onClick={() => setShareModal(null)}
                  aria-label="Close share card"
                  className="p-1 text-[#595959] hover:text-[#141414] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 bg-[#F3F4F6] flex justify-center">
                <img
                  src={shareModal.dataUrl}
                  alt="Shareable 4-Pointer Card"
                  className="max-h-[380px] rounded-xl shadow-md border border-[#E5E7EB]"
                />
              </div>
              <div className="p-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleNativeShareCard}
                  className="flex-1 bg-[#16A34A] hover:bg-[#15803D] text-white text-[calc(13px*var(--dnp-scale,1.18))] font-extrabold py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  Share / Save PNG
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `${shareModal.story.headline}\n\n01 / Signal: ${shareModal.story.signal}\n\nRead in 45s on Daily News Pointers: https://app.dailynewspointers.in`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#0B0F1A] text-white text-[calc(13px*var(--dnp-scale,1.18))] font-extrabold px-4 py-2.5 rounded-xl"
                >
                  WhatsApp Text
                </a>
              </div>
            </div>
          </div>
        )}

        {/* GENTLE INSTALL BANNER for phone visitors in the browser (dismissible) */}
        {showInstallBanner && !showInstallModal && (
          <div className="absolute left-3 right-3 bottom-[80px] z-40 bg-white border border-[#ECECEC] rounded-2xl shadow-2xl p-3 flex items-center gap-2.5">
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-extrabold leading-tight text-[#141414]">Get DNP as a free app</div>
              <div className="text-[11px] text-[#595959] leading-snug">Full-screen, offline and faster. No store, no cost.</div>
            </div>
            <button
              type="button"
              onClick={handleInstallClick}
              className="bg-[#E21B22] text-white text-[12px] font-extrabold px-3 py-2 rounded-xl cursor-pointer shrink-0"
            >
              Install
            </button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={() => {
                setShowInstallBanner(false);
                try {
                  localStorage.setItem("dnp_install_banner_hidden", "1");
                } catch {}
              }}
              className="text-[#595959] p-1 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* INSTALL APP GUIDE MODAL (Android + iPhone ₹0 PWA) */}
        {showInstallModal && (
          <div className="absolute inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="w-full max-w-[360px] bg-white rounded-2xl overflow-hidden shadow-2xl p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <img src="/icons/icon-192.png" alt="DNP App Icon" className="w-12 h-12 rounded-xl" />
                  <div>
                    <div className="text-[calc(16px*var(--dnp-scale,1.18))] font-extrabold text-[#141414]">Install DNP App</div>
                    <div className="text-[calc(11.5px*var(--dnp-scale,1.18))] font-semibold text-[#16A34A]">
                      100% Free · Full-Screen · Offline Ready
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInstallModal(false)}
                  aria-label="Close install guide"
                  className="p-1 text-[#595959] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-[calc(13px*var(--dnp-scale,1.18))] text-[#333]">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <div className="font-extrabold text-[#141414] flex items-center gap-1.5 mb-1">
                    <Smartphone className="w-4 h-4 text-[#E21B22]" /> On Android (Chrome)
                  </div>
                  Tap the <strong>⋮ Menu</strong> (top-right) → tap <strong>Add to Home screen</strong> → <strong>Install</strong>.
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <div className="font-extrabold text-[#141414] flex items-center gap-1.5 mb-1">
                    <Check className="w-4 h-4 text-[#16A34A]" /> On iPhone (Safari)
                  </div>
                  Tap the <strong>Share (⬆️)</strong> button at the bottom → tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="w-full bg-[#0B0F1A] text-white text-[calc(13px*var(--dnp-scale,1.18))] font-extrabold py-2.5 rounded-xl cursor-pointer"
              >
                Got It!
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
