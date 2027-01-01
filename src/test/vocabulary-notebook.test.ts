import { beforeEach, describe, expect, it } from "vitest";
import { WORD_LANGUAGES, getWordLanguageOption, getWordSpeechLang } from "../lib/lex";
import {
  createVocabCollection,
  deleteVocabCollection,
  getVocabCollections,
  getVocabulary,
  recordVocabularyReview,
  renameVocabCollection,
  saveVocabularyWord,
  setVocabularyFamiliar,
  toggleWordInVocabCollection,
} from "../lib/guest-store";
import {
  buildContextualExercise,
  buildVocabularyProgressSummary,
  maskWordInPassage,
} from "../lib/vocabulary-notebook";

describe("WORD_LANGUAGES", () => {
  it("supports all 13 Lex conversation languages with speech locales", () => {
    const codes = WORD_LANGUAGES.map((l) => l.code);
    for (const expected of [
      "en",
      "zh-CN",
      "zh-TW",
      "es",
      "fr",
      "de",
      "pt",
      "it",
      "ja",
      "ko",
      "ar",
      "hi",
      "ru",
    ]) {
      expect(codes).toContain(expected);
    }
    expect(WORD_LANGUAGES).toHaveLength(13);
    expect(getWordLanguageOption("ar")?.dir).toBe("rtl");
    expect(getWordSpeechLang("zh-TW")).toBe("zh-TW");
    expect(getWordSpeechLang("ko")).toBe("ko-KR");
    expect(getWordSpeechLang("hi")).toBe("hi-IN");
    expect(getWordSpeechLang("ru")).toBe("ru-RU");
    expect(getWordSpeechLang("unknown")).toBe("en-US");
  });
});

describe("Personal Vocabulary Notebook storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("records passage, chapter, page, and languages and preserves progress on re-save", () => {
    saveVocabularyWord({
      word: "curious",
      definition: "eager to know or learn something",
      passage: "Alice was a very curious girl who followed the rabbit.",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterTitle: "Chapter I",
      pageNumber: 2,
      sourceLang: "en",
      targetLang: "es",
      translation: "curioso",
    });

    const { created } = createVocabCollection("Wonderland Words");
    toggleWordInVocabCollection("curious", created.id);
    setVocabularyFamiliar("curious", true);
    recordVocabularyReview("curious", true);

    const beforeResave = getVocabulary()[0]!;
    expect(beforeResave.passage).toContain("curious girl");
    expect(beforeResave.chapterTitle).toBe("Chapter I");
    expect(beforeResave.pageNumber).toBe(2);
    expect(beforeResave.sourceLang).toBe("en");
    expect(beforeResave.targetLang).toBe("es");

    // Re-saving the same word should preserve collections, familiarity, reviews, and savedAt
    saveVocabularyWord({
      word: "Curious",
      definition: "eager to know or learn something new",
    });

    const afterResave = getVocabulary();
    expect(afterResave).toHaveLength(1);
    expect(afterResave[0]!.savedAt).toBe(beforeResave.savedAt);
    expect(afterResave[0]!.passage).toBe(beforeResave.passage);
    expect(afterResave[0]!.chapterTitle).toBe("Chapter I");
    expect(afterResave[0]!.pageNumber).toBe(2);
    expect(afterResave[0]!.collectionIds).toEqual([created.id]);
    expect(afterResave[0]!.familiar).toBe(true);
    expect(afterResave[0]!.reviewCount).toBe(1);
    expect(afterResave[0]!.correctCount).toBe(1);
  });

  it("supports word collection create, duplicate check, rename, assign, and safe delete", () => {
    saveVocabularyWord({ word: "emerald", definition: "a bright green gemstone" });
    const { created } = createVocabCollection("Oz Favorites");
    expect(() => createVocabCollection("oz favorites")).toThrow(/already have/i);

    renameVocabCollection(created.id, "Emerald City");
    expect(getVocabCollections()[0]!.name).toBe("Emerald City");

    toggleWordInVocabCollection("emerald", created.id);
    expect(getVocabulary()[0]!.collectionIds).toEqual([created.id]);

    const { collections, vocabulary } = deleteVocabCollection(created.id);
    expect(collections).toHaveLength(0);
    // Word remains in notebook with deleted collection ID removed
    expect(vocabulary).toHaveLength(1);
    expect(vocabulary[0]!.word).toBe("emerald");
    expect(vocabulary[0]!.collectionIds).toBeUndefined();
  });

  it("tracks familiarity toggles and review accuracy", () => {
    saveVocabularyWord({ word: "lantern", definition: "a portable lamp with a protective case" });
    recordVocabularyReview("lantern", false);
    recordVocabularyReview("lantern", true, true);

    const entry = getVocabulary()[0]!;
    expect(entry.reviewCount).toBe(2);
    expect(entry.correctCount).toBe(1);
    expect(entry.familiar).toBe(true);
    expect(entry.familiarAt).toBeTruthy();

    setVocabularyFamiliar("lantern", false);
    expect(getVocabulary()[0]!.familiar).toBe(false);
    expect(getVocabulary()[0]!.familiarAt).toBeUndefined();
  });
});

describe("Vocabulary Notebook helpers", () => {
  it("masks Latin words by boundary and non-Latin words by substring", () => {
    expect(maskWordInPassage("The bright lantern lit the lantern room.", "lantern")).toBe(
      "The bright _____ lit the _____ room.",
    );
    expect(maskWordInPassage("She was a cat lover inside the cathedral.", "cat")).toBe(
      "She was a _____ lover inside the cathedral.",
    );
    expect(maskWordInPassage("彼女は静かな森を歩いた。", "静か")).toBe("彼女は_____な森を歩いた。");
  });

  it("builds contextual exercises from real saved passages and falls back cleanly", () => {
    const target = {
      id: "1",
      word: "courage",
      definition: "strength in the face of fear",
      passage: "Dorothy found her courage along the yellow brick road.",
      savedAt: "2026-12-28T10:00:00.000Z",
    };
    const pool = [
      target,
      { id: "2", word: "emerald", definition: "green gem", savedAt: "2026-12-28T10:00:00.000Z" },
      {
        id: "3",
        word: "cyclone",
        definition: "rotating storm",
        savedAt: "2026-12-28T10:00:00.000Z",
      },
      {
        id: "4",
        word: "scarecrow",
        definition: "straw figure",
        savedAt: "2026-12-28T10:00:00.000Z",
      },
      { id: "5", word: "whisper", definition: "speak softly", savedAt: "2026-12-28T10:00:00.000Z" },
    ];

    const ex = buildContextualExercise(target, pool, 1);
    expect(ex.usedRealPassage).toBe(true);
    expect(ex.promptSentence).toContain("_____");
    expect(ex.options).toHaveLength(4);
    expect(ex.options).toContain("courage");
    expect(ex.correctAnswer).toBe("courage");

    // Fallback when there is no passage or example and fewer than 4 pool items
    const noPassage = {
      id: "9",
      word: "glimmer",
      definition: "shine faintly",
      savedAt: "2026-12-28T10:00:00.000Z",
    };
    const fallbackEx = buildContextualExercise(noPassage, [noPassage]);
    expect(fallbackEx.usedRealPassage).toBe(false);
    expect(fallbackEx.promptSentence).toContain("shine faintly");
    expect(fallbackEx.options).toEqual(["glimmer"]);
  });

  it("summarizes mastery, accuracy, passages, and 4 rolling weekly buckets", () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    const entries = [
      {
        id: "1",
        word: "one",
        definition: "first",
        passage: "Chapter one begins.",
        familiar: true,
        reviewCount: 4,
        correctCount: 3,
        savedAt: "2026-12-28T12:00:00.000Z",
        lastReviewedAt: "2026-12-29T08:00:00.000Z",
      },
      {
        id: "2",
        word: "two",
        definition: "second",
        familiar: false,
        reviewCount: 2,
        correctCount: 1,
        savedAt: "2026-12-18T12:00:00.000Z",
      },
    ];
    const collections = [
      {
        id: "c1",
        name: "Core",
        createdAt: "2026-12-20T00:00:00.000Z",
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
    ];

    const summary = buildVocabularyProgressSummary(entries, collections, now);
    expect(summary.totalWords).toBe(2);
    expect(summary.familiarWords).toBe(1);
    expect(summary.learningWords).toBe(1);
    expect(summary.masteryPercent).toBe(50);
    expect(summary.collectionsCount).toBe(1);
    expect(summary.totalReviews).toBe(6);
    expect(summary.totalCorrect).toBe(4);
    expect(summary.accuracyPercent).toBe(67);
    expect(summary.wordsWithPassage).toBe(1);
    expect(summary.weeklyActivity).toHaveLength(4);
    expect(summary.weeklyActivity[3]).toEqual({ label: "This week", saved: 1, reviewed: 1 });
    expect(summary.weeklyActivity[2]).toEqual({ label: "Last week", saved: 1, reviewed: 0 });
  });
});
