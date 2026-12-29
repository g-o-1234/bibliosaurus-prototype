import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_STORAGE_KEY, getDemoState, resetDemoState, runDemoAction } from "@/lib/demo-store";
import {
  getChaptersRead,
  getQuizHistory,
  getVocabulary,
  markBookChaptersCompleted,
  recordChapterRead,
  saveQuizAttempt,
  saveVocabularyWord,
} from "@/lib/guest-store";
import { buildReadingProgressSummary, formatDuration } from "@/lib/progress-stats";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetDemoState();
});

describe("Chapter Read & Quiz Progress Persistence", () => {
  it("records, deduplicates, completes chapters and persists them across reloads", () => {
    recordChapterRead({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterKey: "sec-0",
      chapterTitle: "Chapter I: Down the Rabbit-Hole",
      chapterIndex: 0,
      totalChapters: 12,
      completed: false,
    });
    recordChapterRead({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterKey: "sec-0",
      chapterTitle: "Chapter I: Down the Rabbit-Hole",
      chapterIndex: 0,
      totalChapters: 12,
      completed: true,
    });
    recordChapterRead({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterKey: "sec-1",
      chapterTitle: "Chapter II: The Pool of Tears",
      chapterIndex: 1,
      totalChapters: 12,
      completed: false,
    });

    const list = getChaptersRead();
    expect(list).toHaveLength(2);
    expect(list.find((c) => c.chapterKey === "sec-0")?.completed).toBe(true);
    expect(list.find((c) => c.chapterKey === "sec-1")?.completed).toBe(false);

    markBookChaptersCompleted(11);
    expect(getChaptersRead().every((c) => c.completed)).toBe(true);
  });

  it("tracks cumulative quiz attempts, best score, and energy earned", () => {
    saveQuizAttempt({
      key: "11:sec-0",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterTitle: "Chapter I",
      bestScore: 1,
      total: 3,
      passed: false,
      energyEarned: 3,
      updatedAt: "2026-11-14T10:00:00.000Z",
    });
    saveQuizAttempt({
      key: "11:sec-0",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterTitle: "Chapter I",
      bestScore: 3,
      total: 3,
      passed: true,
      energyEarned: 6,
      updatedAt: "2026-11-14T10:05:00.000Z",
    });

    const record = getQuizHistory()["11:sec-0"];
    expect(record).toMatchObject({
      bestScore: 3,
      lastScore: 3,
      attempts: 2,
      total: 3,
      passed: true,
      energyEarned: 9,
      bookTitle: "Alice's Adventures in Wonderland",
    });
  });
});

describe("Reading Progress Dashboard Statistics & Rewards Integration", () => {
  it("computes accurate books completed, chapters, reading time, quizzes, vocab, milestones, and dino rewards", () => {
    const fixedNow = new Date("2026-11-14T18:00:00.000Z");

    // Seed local chapters, quiz attempt, and saved vocabulary
    recordChapterRead({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterKey: "sec-0",
      chapterTitle: "Chapter I",
      chapterIndex: 0,
      totalChapters: 12,
      completed: true,
    });
    recordChapterRead({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterKey: "sec-1",
      chapterTitle: "Chapter II",
      chapterIndex: 1,
      totalChapters: 12,
      completed: false,
    });

    saveQuizAttempt({
      key: "11:sec-0",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterTitle: "Chapter I",
      bestScore: 2,
      total: 3,
      passed: true,
      energyEarned: 9,
      updatedAt: "2026-11-14T17:00:00.000Z",
    });

    saveVocabularyWord({
      word: "curious",
      definition: "Eager to know or learn something",
      pos: "adjective",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
    });
    saveVocabularyWord({
      word: "treacherous",
      definition: "Presenting hidden or unpredictable dangers",
      pos: "adjective",
      bookId: 120,
      bookTitle: "Treasure Island",
    });

    // Execute real Fossil Energy & Dino XP action and check persistence
    const quizRes = runDemoAction("submit_quiz", {
      p_book_id: 11,
      p_chapter_key: "sec-0",
      p_chapter_title: "Chapter I",
      p_score: 2,
      p_total: 3,
    }) as { passed: boolean; energy: number };
    expect(quizRes.passed).toBe(true);
    expect(quizRes.energy).toBe(9);

    const savedDemo = localStorage.getItem(DEMO_STORAGE_KEY);
    expect(savedDemo).toBeTruthy();
    resetDemoState();
    localStorage.setItem(DEMO_STORAGE_KEY, savedDemo!);

    const state = getDemoState();
    const rules: Record<string, number> = {};
    for (const r of state.reward_rules) rules[String(r["key"])] = Number(r["value"]);

    const summary = buildReadingProgressSummary({
      profile: state.profiles[0] as never,
      rules,
      streak: state.reading_streaks[0] as never,
      userBooks: state.user_books as never[],
      progressList: state.reading_progress as never[],
      sessions: state.reading_sessions as never[],
      chapters: getChaptersRead(),
      quizHistory: getQuizHistory(),
      vocabulary: getVocabulary(),
      achievements: state.achievements as never[],
      userAchievements: state.user_achievements as never[],
      dinos: state.user_dinosaurs as never[],
      collectibles: state.collectibles as never[],
      inventoryIds: state.dinosaur_inventory.map((i) => String(i["collectible_id"])),
      transactions: state.reward_transactions as never[],
      now: fixedNow,
    });

    // 2 completed books (55 and 16) deduplicated across user_books + reading_progress
    expect(summary.booksCompleted).toBe(2);
    expect(summary.booksInProgress).toBe(2); // 11 and 120
    expect(summary.chaptersRead).toBe(2);
    expect(summary.chaptersCompleted).toBe(1);

    // 12 seeded sessions: 600 + 720 + 840 repeated 4x = 8640 seconds (144 minutes)
    expect(summary.totalActiveSeconds).toBe(8640);
    expect(summary.totalMinutes).toBe(144);
    expect(summary.verifiedSessions).toBe(12);
    expect(formatDuration(8640)).toBe("2h 24m");

    // Daily activity array always spans 7 days ending at fixedNow
    expect(summary.dailyActivity).toHaveLength(7);
    expect(summary.dailyActivity[6]?.date).toBe("2026-11-14");

    // Quiz & Vocabulary metrics
    expect(summary.quizzesTaken).toBe(1);
    expect(summary.quizzesPassed).toBe(1);
    expect(summary.averageQuizPercent).toBe(67);
    expect(summary.quizEnergyEarned).toBe(9);
    expect(summary.vocabCount).toBe(2);
    expect(summary.vocabBooksCount).toBe(2);

    // Fossil Energy updated from 120 + 9 = 129; Eggs updated from 185 + 5 (quiz) + 5 (Quiz Cracker achievement) = 195
    expect(summary.energy).toBe(129);
    expect(summary.eggs).toBe(195);
    expect(summary.achievementsUnlocked).toBe(9);
    expect(summary.dinosUnlockedCount).toBe(2);
    expect(summary.skinsUnlockedCount).toBe(1);

    // Achievements progress reflects real completed books (2/3 for books_3 = 67%)
    const books3 = summary.milestones.find((m) => m.id === "books_3");
    expect(books3?.current).toBe(2);
    expect(books3?.threshold).toBe(3);
    expect(books3?.percent).toBe(67);
  });
});
