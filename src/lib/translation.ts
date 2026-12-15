// Reader languages offered in Settings → Reading Preferences.
// To add a language, add one line here; the translation route reads this list too.
export const READER_LANGUAGES = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "bn", label: "Bengali", native: "বাংলা" },
  { code: "mr", label: "Marathi", native: "मराठी" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", label: "Malayalam", native: "മലയാളം" },
  { code: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
] as const;

export type ReaderLang = (typeof READER_LANGUAGES)[number]["code"];

export function isReaderLang(value: unknown): value is ReaderLang {
  return typeof value === "string" && READER_LANGUAGES.some((l) => l.code === value);
}

// The text that is translated for each story. Everything else (category, times,
// photo credit, source names) stays as the newsroom wrote it.
export interface StoryText {
  headline: string;
  signal: string;
  decodePoints: string[];
  whyItMatters: string;
  whatNext: string;
}
