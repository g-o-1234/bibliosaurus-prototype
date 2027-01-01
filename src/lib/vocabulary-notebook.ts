import type { VocabCollection, VocabEntry } from "./guest-store";

export type VocabularyProgressSummary = {
  totalWords: number;
  familiarWords: number;
  learningWords: number;
  masteryPercent: number;
  collectionsCount: number;
  totalReviews: number;
  totalCorrect: number;
  accuracyPercent: number;
  wordsWithPassage: number;
  weeklyActivity: Array<{
    label: string;
    saved: number;
    reviewed: number;
  }>;
};

export type ContextualExercise = {
  entry: VocabEntry;
  promptSentence: string;
  usedRealPassage: boolean;
  options: string[];
  correctAnswer: string;
};

/**
 * Replaces occurrences of the saved word (case-insensitive) inside a passage
 * or example sentence with a clean blank for contextual review.
 */
export function maskWordInPassage(sentence: string, word: string): string {
  const cleanWord = word.trim();
  if (!sentence.trim() || !cleanWord) return sentence;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const isLatin = /^[a-z'’-]+$/i.test(cleanWord);
  const pattern = isLatin ? new RegExp(`\\b${escaped}\\b`, "gi") : new RegExp(escaped, "gi");
  if (!pattern.test(sentence)) return sentence;
  return sentence.replace(pattern, "_____");
}

/**
 * Builds a contextual fill-in-the-blank exercise from the student's real saved
 * passage (falling back to example sentence or definition clue).
 */
export function buildContextualExercise(
  target: VocabEntry,
  pool: VocabEntry[],
  seedOffset = 0,
): ContextualExercise {
  const sourceSentence = target.passage?.trim() || target.example?.trim() || "";
  const masked = sourceSentence ? maskWordInPassage(sourceSentence, target.word) : "";
  const hasBlank = masked.includes("_____");

  const promptSentence = hasBlank
    ? masked
    : `Which word matches: “${target.definition || target.translation || "saved vocabulary word"}”?`;

  const distractors = pool
    .filter(
      (item) => item.id !== target.id && item.word.toLowerCase() !== target.word.toLowerCase(),
    )
    .map((item) => item.word);

  const uniqueDistractors = [...new Set(distractors)];
  // Deterministic rotation so options feel varied without random test flakiness
  const rotated: string[] = [];
  if (uniqueDistractors.length > 0) {
    const start = Math.abs(seedOffset) % uniqueDistractors.length;
    for (let i = 0; i < uniqueDistractors.length && rotated.length < 3; i++) {
      rotated.push(uniqueDistractors[(start + i) % uniqueDistractors.length]!);
    }
  }

  const rawOptions = [target.word, ...rotated];
  const shift =
    rawOptions.length > 1 ? Math.abs(seedOffset + target.word.length) % rawOptions.length : 0;
  const options = rawOptions.map((_, i) => rawOptions[(i + shift) % rawOptions.length]!);

  return {
    entry: target,
    promptSentence,
    usedRealPassage: Boolean(target.passage?.trim() && hasBlank),
    options,
    correctAnswer: target.word,
  };
}

/**
 * Computes vocabulary mastery and 4-week saved/reviewed activity directly from
 * the student's existing Vocabulary Notebook entries.
 */
export function buildVocabularyProgressSummary(
  entries: VocabEntry[],
  collections: VocabCollection[] = [],
  now: Date = new Date(),
): VocabularyProgressSummary {
  const totalWords = entries.length;
  const familiarWords = entries.filter((e) => Boolean(e.familiar)).length;
  const learningWords = totalWords - familiarWords;
  const masteryPercent = totalWords > 0 ? Math.round((familiarWords / totalWords) * 100) : 0;
  const totalReviews = entries.reduce((sum, e) => sum + (e.reviewCount ?? 0), 0);
  const totalCorrect = entries.reduce((sum, e) => sum + (e.correctCount ?? 0), 0);
  const accuracyPercent = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;
  const wordsWithPassage = entries.filter((e) => Boolean(e.passage?.trim())).length;

  // Build 4 rolling 7-day buckets (oldest -> current week)
  const dayMs = 86_400_000;
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();
  const weeklyActivity = [3, 2, 1, 0].map((weeksAgo) => {
    const bucketEnd = endOfToday - weeksAgo * 7 * dayMs;
    const bucketStart = bucketEnd - 7 * dayMs + 1;
    let saved = 0;
    let reviewed = 0;
    for (const e of entries) {
      const savedMs = Date.parse(e.savedAt);
      if (Number.isFinite(savedMs) && savedMs >= bucketStart && savedMs <= bucketEnd) {
        saved += 1;
      }
      if (e.lastReviewedAt) {
        const revMs = Date.parse(e.lastReviewedAt);
        if (Number.isFinite(revMs) && revMs >= bucketStart && revMs <= bucketEnd) {
          reviewed += 1;
        }
      }
    }
    const label =
      weeksAgo === 0 ? "This week" : weeksAgo === 1 ? "Last week" : `${weeksAgo + 1} wks ago`;
    return { label, saved, reviewed };
  });

  return {
    totalWords,
    familiarWords,
    learningWords,
    masteryPercent,
    collectionsCount: collections.length,
    totalReviews,
    totalCorrect,
    accuracyPercent,
    wordsWithPassage,
    weeklyActivity,
  };
}
