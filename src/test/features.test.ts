import { beforeEach, describe, expect, it } from "vitest";
import { containsChinese, convertChineseText } from "@/lib/chinese-convert";
import { classifyBookReadingLevel, isValidAgeRange } from "@/lib/reading-level";
import {
  getFavorites,
  getQuizHistory,
  getSavedChineseScript,
  getSavedReaderFont,
  getVocabulary,
  hasSavedVocabWord,
  removeFavoriteBook,
  removeVocabularyWord,
  saveChineseScript,
  saveQuizAttempt,
  saveReaderFont,
  saveVocabularyWord,
  toggleFavoriteBook,
} from "@/lib/guest-store";
import { getDemoState, resetDemoState, runDemoAction } from "@/lib/demo-store";
import { generateChapterQuiz } from "@/lib/chapter-quiz";
import { stripGutenbergBoilerplate } from "@/lib/book-text-loader";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetDemoState();
});

describe("Chinese conversion (OpenCC)", () => {
  it("detects Chinese characters and converts between Simplified and Traditional", () => {
    const simplified = "后来的图书馆故事和汉字转换";
    expect(containsChinese(simplified)).toBe(true);
    expect(containsChinese("Alice in Wonderland")).toBe(false);

    const traditional = convertChineseText(simplified, "traditional");
    expect(traditional).toContain("圖書館");
    expect(traditional).toContain("轉換");

    const backToSimplified = convertChineseText(traditional, "simplified");
    expect(backToSimplified).toContain("图书馆");
    expect(backToSimplified).toContain("转换");

    expect(convertChineseText(simplified, "original")).toBe(simplified);
  });
});

describe("Age filters & reading level classification", () => {
  it("classifies books into appropriate age ranges and reading levels", () => {
    expect(isValidAgeRange("5-7")).toBe(true);
    expect(isValidAgeRange("14+")).toBe(true);
    expect(isValidAgeRange("unknown")).toBe(false);

    const early = classifyBookReadingLevel({
      title: "Aesop's Fables: Bedtime Nursery Rhymes",
      subjects: ["Fairy tales", "Picture books"],
    });
    expect(early.ageRange).toBe("5-7");
    expect(early.readingLevel).toBe("Early Reader");

    const developing = classifyBookReadingLevel({
      title: "Alice's Adventures in Wonderland",
      subjects: ["Children's stories", "Fantasy"],
    });
    expect(developing.ageRange).toBe("8-10");
    expect(developing.readingLevel).toBe("Developing Reader");

    const middleGrade = classifyBookReadingLevel({
      title: "Treasure Island",
      subjects: ["Adventure stories", "Pirates -- Fiction"],
    });
    expect(middleGrade.ageRange).toBe("11-13");
    expect(middleGrade.readingLevel).toBe("Middle Grade");

    const classic = classifyBookReadingLevel({
      title: "The Odyssey",
      subjects: ["Epic poetry, Greek", "Mythology"],
    });
    expect(classic.ageRange).toBe("14+");
    expect(classic.readingLevel).toBe("Young Adult & Classic");
  });
});

describe("Guest account localStorage persistence", () => {
  it("saves and removes favorites, vocabulary entries, quiz history, and Chinese preference", () => {
    const firstToggle = toggleFavoriteBook({
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: "Lewis Carroll",
      cover: null,
      subjects: ["Fantasy"],
    });
    expect(firstToggle.favorited).toBe(true);
    expect(getFavorites()).toHaveLength(1);

    removeFavoriteBook(11);
    expect(getFavorites()).toHaveLength(0);

    saveVocabularyWord({
      word: "curious",
      definition: "Eager to know or learn something.",
      pos: "adjective",
      pronunciation: "/ˈkjʊər.i.əs/",
      example: "Alice felt very curious about the white rabbit.",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
    });
    expect(hasSavedVocabWord("Curious")).toBe(true);
    expect(getVocabulary()).toHaveLength(1);

    removeVocabularyWord("curious");
    expect(getVocabulary()).toHaveLength(0);

    saveQuizAttempt({
      key: "11:sec-0",
      bookId: 11,
      chapterTitle: "Chapter I",
      bestScore: 2,
      total: 2,
      passed: true,
      energyEarned: 9,
      updatedAt: new Date().toISOString(),
    });
    expect(getQuizHistory()["11:sec-0"]?.passed).toBe(true);

    saveChineseScript("traditional");
    expect(getSavedChineseScript()).toBe("traditional");
  });
});

describe("Interactive chapter quiz & Fossil Energy payouts", () => {
  it("generates multiple-choice comprehension questions from chapter prose", async () => {
    const sampleChapter = [
      "Alice was beginning to get very tired of sitting by her sister on the golden riverbank.",
      "Suddenly a White Rabbit with pink eyes ran close by her looking at a silver pocket watch.",
      "She hurried across the quiet garden and followed the rabbit straight down into a deep rabbit hole.",
      "Along the winding tunnel she noticed bright cupboards and curious maps pinned along the earthen walls.",
    ].join(" ");

    const quiz = await generateChapterQuiz({
      chapterKey: "sec-0",
      chapterTitle: "Down the Rabbit-Hole",
      chapterText: sampleChapter,
      fullBookText: sampleChapter,
      isEnglish: false, // Exercise offline deterministic cloze & passage check without network dependency
    });

    expect(quiz.questions.length).toBeGreaterThanOrEqual(2);
    for (const q of quiz.questions) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
    }
  });

  it("awards Fossil Energy & Dino Eggs on quiz submission and preserves across reloads", () => {
    const beforeEnergy = Number(getDemoState().profiles[0]?.["energy"]);
    const beforeEggs = Number(getDemoState().profiles[0]?.["eggs"]);

    const passRes = runDemoAction("submit_quiz", {
      p_book_id: 11,
      p_chapter_key: "sec-0",
      p_chapter_title: "Down the Rabbit-Hole",
      p_score: 3,
      p_total: 3,
    }) as { passed: boolean; energy: number; eggs: number };

    expect(passRes.passed).toBe(true);
    expect(passRes.energy).toBe(9);
    expect(passRes.eggs).toBe(5);
    expect(Number(getDemoState().profiles[0]?.["energy"])).toBe(beforeEnergy + 9);
    // Quiz reward + first quiz achievement bonus
    expect(Number(getDemoState().profiles[0]?.["eggs"])).toBeGreaterThanOrEqual(beforeEggs + 5);
  });
});

describe("Reader copyright boilerplate removal", () => {
  it("removes Gutenberg header copyright disclaimers while preserving story prose", () => {
    const sample = [
      "Peter Pan",
      "",
      "by J. M. Barrie",
      "",
      "A Millennium Fulcrum Edition produced in 1991 by Duncan Research. Note that while a copyright was initially claimed for the labor involved in digitization, that copyright claim is not consistent with current copyright requirements. This text, which matches the 1911 original publication, is in the public domain in the US.",
      "",
      "Chapter I. PETER BREAKS THROUGH",
      "",
      "All children, except one, grow up. They soon know that they will grow up, and the way Wendy knew was this. ".repeat(
        5,
      ),
    ].join("\n");

    const cleaned = stripGutenbergBoilerplate(sample);
    expect(cleaned).not.toContain("Millennium Fulcrum Edition");
    expect(cleaned).not.toContain("copyright claim");
    expect(cleaned).toContain("All children, except one, grow up.");
  });
});

describe("Optional OpenDyslexic reading font preference", () => {
  it("keeps default font unchanged unless OpenDyslexic is selected and persists between sessions", () => {
    // Unset defaults cleanly to "default"
    expect(getSavedReaderFont()).toBe("default");

    // Corrupted/unknown values safely fall back to "default"
    localStorage.setItem("bibliosaurus:reader-font:v1", JSON.stringify("comic-sans"));
    expect(getSavedReaderFont()).toBe("default");

    // Saving OpenDyslexic persists across reads
    saveReaderFont("opendyslexic");
    expect(getSavedReaderFont()).toBe("opendyslexic");
    expect(JSON.parse(localStorage.getItem("bibliosaurus:reader-font:v1") ?? '""')).toBe(
      "opendyslexic",
    );

    // Switching back restores default
    saveReaderFont("default");
    expect(getSavedReaderFont()).toBe("default");
  });
});
