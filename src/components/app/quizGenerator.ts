import { DecodedStory } from "@/lib/types";

export interface DailyQuizQuestion {
  id: string;
  storyId: string;
  category: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

function shortSnippet(text: string, maxLen = 78): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1).trimEnd() + "…";
}

function seededRotate<T>(arr: T[], seed: number): T[] {
  if (arr.length <= 1) return arr;
  const shift = ((seed % arr.length) + arr.length) % arr.length;
  return [...arr.slice(shift), ...arr.slice(0, shift)];
}

/**
 * Deterministically builds a crisp 3-question Daily Current Affairs Quiz
 * directly from today's verified 4-Pointer briefs (₹0 — zero extra AI calls).
 */
export function buildDailyQuiz(stories: DecodedStory[], dateKey: string): DailyQuizQuestion[] {
  const usable = stories.filter(
    (s) => s.headline && s.signal && s.whyItMatters && s.headline.length > 20
  );
  if (usable.length < 4) return [];

  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) % 9973;
  }

  const picked = usable.slice(0, Math.min(3, usable.length));
  const questions: DailyQuizQuestion[] = [];

  picked.forEach((story, idx) => {
    const distractors = usable
      .filter((other) => other.id !== story.id)
      .slice(idx, idx + 3);

    if (distractors.length < 3) return;

    if (idx === 0) {
      // Q1: Signal -> Match Headline
      const rawOptions = [
        { text: shortSnippet(story.headline, 72), correct: true },
        ...distractors.map((d) => ({ text: shortSnippet(d.headline, 72), correct: false })),
      ];
      const shuffled = seededRotate(rawOptions, seed + idx * 3 + 1);
      questions.push({
        id: `q-${dateKey}-0`,
        storyId: story.id,
        category: story.category,
        prompt: `Which headline matches today's Signal: "${shortSnippet(story.signal, 130)}"`,
        options: shuffled.map((o) => o.text),
        correctIndex: shuffled.findIndex((o) => o.correct),
        explanation: `${story.headline} — ${shortSnippet(story.whyItMatters, 130)}`,
      });
    } else if (idx === 1) {
      // Q2: Headline -> Match Key Impact (India Lens)
      const rawOptions = [
        { text: shortSnippet(story.whyItMatters, 82), correct: true },
        ...distractors.map((d) => ({ text: shortSnippet(d.whyItMatters, 82), correct: false })),
      ];
      const shuffled = seededRotate(rawOptions, seed + idx * 5 + 2);
      questions.push({
        id: `q-${dateKey}-1`,
        storyId: story.id,
        category: story.category,
        prompt: `Why does "${shortSnippet(story.headline, 78)}" matter to everyday Indians?`,
        options: shuffled.map((o) => o.text),
        correctIndex: shuffled.findIndex((o) => o.correct),
        explanation: story.whyItMatters,
      });
    } else {
      // Q3: Headline -> Match What Next
      const rawOptions = [
        { text: shortSnippet(story.whatNext, 82), correct: true },
        ...distractors.map((d) => ({ text: shortSnippet(d.whatNext, 82), correct: false })),
      ];
      const shuffled = seededRotate(rawOptions, seed + idx * 7 + 3);
      questions.push({
        id: `q-${dateKey}-2`,
        storyId: story.id,
        category: story.category,
        prompt: `What should readers watch next on: "${shortSnippet(story.headline, 78)}"?`,
        options: shuffled.map((o) => o.text),
        correctIndex: shuffled.findIndex((o) => o.correct),
        explanation: story.whatNext,
      });
    }
  });

  return questions;
}
