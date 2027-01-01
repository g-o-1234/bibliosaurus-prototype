import { beforeEach, describe, expect, it } from "vitest";
import {
  applyLearningUpdate,
  buildLexMemoryContextPayload,
  createEmptyLexLearningProfile,
  localLexMemoryAdapter,
  recordReadingPosition,
} from "@/lib/lex-memory";
import { extractLearningSignals, planLexTutoring } from "@/lib/lex-pedagogy";

describe("Lex reading progress awareness", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("tracks current book, chapter, page, totalPages, and furthest page without redundant updates", () => {
    const start = createEmptyLexLearningProfile("guest");
    const atPage3 = recordReadingPosition(start, {
      bookId: 11,
      bookTitle: "Alice in Wonderland",
      chapterTitle: "Chapter I",
      pageNumber: 3,
      totalPages: 42,
    });
    expect(atPage3.booksDiscussed[0]?.lastPageNumber).toBe(3);
    expect(atPage3.booksDiscussed[0]?.totalPages).toBe(42);
    expect(atPage3.booksDiscussed[0]?.furthestPageReached).toBe(3);
    expect(atPage3.booksDiscussed[0]?.discussionCount).toBe(0);

    // Identical position returns same reference (no redundant storage churn)
    expect(
      recordReadingPosition(atPage3, {
        bookId: 11,
        bookTitle: "Alice in Wonderland",
        chapterTitle: "Chapter I",
        pageNumber: 3,
        totalPages: 42,
      }),
    ).toBe(atPage3);

    // Moving forward updates furthestPageReached; going back preserves furthestPageReached
    const atPage12 = recordReadingPosition(atPage3, {
      bookId: 11,
      bookTitle: "Alice in Wonderland",
      chapterTitle: "Chapter III",
      pageNumber: 12,
      totalPages: 42,
    });
    const backToPage4 = recordReadingPosition(atPage12, {
      bookId: 11,
      bookTitle: "Alice in Wonderland",
      chapterTitle: "Chapter I",
      pageNumber: 4,
      totalPages: 42,
    });
    expect(backToPage4.booksDiscussed[0]?.lastPageNumber).toBe(4);
    expect(backToPage4.booksDiscussed[0]?.furthestPageReached).toBe(12);
  });

  it("records discussed passages and strictly filters future passages when spoiler protection is on", () => {
    const base = createEmptyLexLearningProfile("guest");
    const updated = applyLearningUpdate(
      base,
      { discussedChapter: "Chapter II" },
      {
        bookId: 11,
        bookTitle: "Alice in Wonderland",
        chapterTitle: "Chapter II",
        pageNumber: 18,
        totalPages: 42,
        citations: [
          {
            label: "Chapter I · p. 4",
            chapterTitle: "Chapter I",
            pageNumber: 4,
            excerpt: "Alice started to her feet.",
            source: "retrieved",
          },
          {
            label: "Chapter VI · p. 18",
            chapterTitle: "Chapter VI",
            pageNumber: 18,
            excerpt: "We're all mad here.",
            source: "retrieved",
          },
          {
            label: "Chapter I · p. 4",
            chapterTitle: "Chapter I",
            pageNumber: 4,
            excerpt: "Alice started to her feet.",
            source: "retrieved",
          },
        ],
      },
    );

    // Deduplicated to 2 unique passages
    expect(updated.booksDiscussed[0]?.discussedPassages).toHaveLength(2);

    // Rereading page 5 with spoiler protection ON hides page 18 passage & furthestPageReached
    const safePayload = buildLexMemoryContextPayload(updated, 11, {
      currentPageNumber: 5,
      currentTotalPages: 42,
      currentChapterTitle: "Chapter I",
      allowSpoilers: false,
      notebookWords: ["peculiar"],
    });
    expect(safePayload.currentBookPosition?.pageNumber).toBe(5);
    expect(safePayload.currentBookPosition?.percent).toBe(12);
    expect(safePayload.currentBookPosition?.furthestPageReached).toBeUndefined();
    expect(safePayload.discussedPassages?.map((p) => p.pageNumber)).toEqual([4]);
    expect(safePayload.struggledVocabulary).toContain("peculiar");

    // With spoilers explicitly allowed, both passages & furthest page are included
    const spoilerPayload = buildLexMemoryContextPayload(updated, 11, {
      currentPageNumber: 5,
      currentTotalPages: 42,
      allowSpoilers: true,
    });
    expect(spoilerPayload.currentBookPosition?.furthestPageReached).toBe(18);
    expect(spoilerPayload.discussedPassages?.map((p) => p.pageNumber)).toEqual([4, 18]);
  });

  it("separates mastered concepts and resolved vocabulary and adjusts Lex guidance accordingly", () => {
    let profile = createEmptyLexLearningProfile("guest");
    profile = applyLearningUpdate(
      profile,
      {
        struggledWords: ["curious"],
        understoodConcepts: ["Symbolism"],
      },
      { bookId: 11, bookTitle: "Alice in Wonderland", chapterTitle: "Chapter I" },
    );
    profile = applyLearningUpdate(
      profile,
      {
        resolvedWords: ["curious"],
        understoodConcepts: ["Symbolism", "Character motivation", "Character motivation"],
      },
      { bookId: 11, bookTitle: "Alice in Wonderland", chapterTitle: "Chapter II" },
    );

    const payload = buildLexMemoryContextPayload(profile, 11, { currentPageNumber: 10 });
    expect(payload.resolvedVocabulary).toContain("curious");
    expect(payload.struggledVocabulary ?? []).not.toContain("curious");
    expect(payload.masteredConcepts).toEqual(
      expect.arrayContaining(["Symbolism", "Character motivation"]),
    );

    // Asking about an already-mastered concept nudges Lex deeper and skips repeating basics
    const plan = planLexTutoring("What is the symbolism of the rabbit hole?", [], {
      preferredLevel: "auto",
      adaptedLevel: "balanced",
      masteredConcepts: payload.masteredConcepts,
      resolvedVocabulary: payload.resolvedVocabulary,
    });
    expect(plan.readingStyle).toBe("deeper");
    expect(plan.turnGuidance).toMatch(/do not repeat/i);
    expect(plan.turnGuidance).toMatch(/symbolism/i);

    // Asking about a previously resolved word avoids re-teaching from scratch
    const vocabPlan = planLexTutoring('What does the word "curious" mean?', [], {
      resolvedVocabulary: payload.resolvedVocabulary,
    });
    expect(vocabPlan.turnGuidance).toMatch(/curious/i);
    expect(vocabPlan.turnGuidance).toMatch(/not.*scratch|fresh nuance/i);
  });

  it("extracts expanded comprehension concepts like Point of view and Character growth", () => {
    const plan = planLexTutoring(
      "I think she changed and grew because of the narrator's point of view.",
      [{ role: "assistant", content: "How does the story's perspective shape her growth?" }],
    );
    const signals = extractLearningSignals({
      lastMessage: "I think she changed and grew because of the narrator's point of view.",
      priorTurns: [
        { role: "assistant", content: "How does the story's perspective shape her growth?" },
      ],
      tutoringPlan: plan,
    });
    expect(signals.understoodConcepts).toBeDefined();
    expect(signals.understoodConcepts?.length).toBeGreaterThanOrEqual(1);
  });

  it("completely clears saved conversations and resets learning memory cleanly", () => {
    const profile = recordReadingPosition(createEmptyLexLearningProfile("guest"), {
      bookId: 11,
      bookTitle: "Alice in Wonderland",
      chapterTitle: "Chapter III",
      pageNumber: 15,
      totalPages: 42,
    });
    localLexMemoryAdapter.saveProfile("guest", profile);
    localLexMemoryAdapter.saveConversations("guest", [
      {
        id: "c1",
        bookId: 11,
        bookTitle: "Alice in Wonderland",
        title: "Rabbit hole",
        messages: [
          {
            id: "m1",
            role: "user",
            text: "Why did Alice follow?",
            timestamp: "10:00",
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    expect(localLexMemoryAdapter.loadConversations("guest")).toHaveLength(1);
    expect(localLexMemoryAdapter.loadProfile("guest").booksDiscussed).toHaveLength(1);

    localLexMemoryAdapter.clearConversations("guest");
    const reset = localLexMemoryAdapter.resetProfile("guest");
    expect(localLexMemoryAdapter.loadConversations("guest")).toHaveLength(0);
    expect(reset.booksDiscussed).toHaveLength(0);
    expect(localLexMemoryAdapter.loadProfile("guest").booksDiscussed).toHaveLength(0);
  });
});
