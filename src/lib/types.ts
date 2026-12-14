export type Category =
  | "Current Affairs"
  | "Politics"
  | "Economy & Markets"
  | "Business & Markets"
  | "Tech & AI"
  | "World"
  | "Sports"
  | "Science & Space"
  | "Lifestyle & Health";

export const ALL_CATEGORIES: Category[] = [
  "Current Affairs",
  "Politics",
  "Business & Markets",
  "Tech & AI",
  "World",
  "Sports",
  "Science & Space",
];

export interface StoryMedia {
  url: string;
  fallbackUrl?: string;
  alt?: string;
  caption?: string;
  license?: string;
}

export interface DecodedStory {
  id: string;
  rank?: number;
  headline: string;
  originalTitle?: string;
  region?: string;
  category: Category;
  verificationStatus?: string;
  impactScore?: number;
  readTimeSec?: number;
  keyMetric?: string | null;
  publishedAt: string;
  media: StoryMedia;
  signal: string;
  decodePoints: string[];
  theCore?: string;
  whyItMatters: string;
  whatNext: string;
  sources?: Array<{ name: string; url?: string }>;
  source?: string;
  sourceUrl?: string;
  corroboratedSources?: Array<{ name: string }>;
}

export interface Edition {
  id: string;
  editionNumber?: number;
  slot?: string;
  slotLabel?: string;
  slotTimeIst?: string;
  dateIst?: string;
  generatedAt: string;
  summaryLine?: string;
  stories: DecodedStory[];
}
