import { beforeEach, describe, expect, it } from "vitest";
import {
  applyLearningUpdate,
  buildLexMemoryContextPayload,
  createConversationTitle,
  createEmptyLexLearningProfile,
  localLexMemoryAdapter,
  resolveEffectiveExplanationLevel,
  sanitizeLexLearningProfile,
  upsertConversation,
} from "@/lib/lex-memory";
import {
  buildLexPersonalityLines,
  extractLearningSignals,
  planLexTutoring,
} from "@/lib/lex-pedagogy";

beforeEach(() => {
  window.localStorage.clear();
});

describe("Lex persistent memory & profile isolation", () => {
  it("persists learning profile and conversations locally across reloads", () => {
    const profile = applyLearningUpdate(
      createEmptyLexLearningProfile("student-a"),
      {
        struggledWords: ["imperious", "melancholy"],
        understoodConcepts: ["Character motivation"],
        suggestedLevelDelta: 1,
        detectedStyle: "step_by_step",
        discussedChapter: "CHAPTER I. Down the Rabbit-Hole",
      },
      {
        bookId: 11,
        bookTitle: "Alice's Adventures in Wonderland",
        chapterTitle: "CHAPTER I. Down the Rabbit-Hole",
      },
    );
    localLexMemoryAdapter.saveProfile("student-a", profile);

    const convs = upsertConversation([], {
      id: "conv-1",
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      chapterTitle: "CHAPTER I. Down the Rabbit-Hole",
      title: createConversationTitle([
        {
          id: "u1",
          role: "user",
          text: "What does imperious mean in this scene?",
          timestamp: "10:00 AM",
          createdAt: "2026-12-27T18:00:00.000Z",
        },
      ]),
      messages: [
        {
          id: "u1",
          role: "user",
          text: "What does imperious mean in this scene?",
          timestamp: "10:00 AM",
          createdAt: "2026-12-27T18:00:00.000Z",
        },
        {
          id: "l1",
          role: "lex",
          text: "Great word to pause on!",
          timestamp: "10:00 AM",
          createdAt: "2026-12-27T18:00:02.000Z",
        },
      ],
      createdAt: "2026-12-27T18:00:00.000Z",
      updatedAt: "2026-12-27T18:00:02.000Z",
    });
    localLexMemoryAdapter.saveConversations("student-a", convs);

    const reloadedProfile = localLexMemoryAdapter.loadProfile("student-a");
    expect(reloadedProfile.struggledVocabulary.map((v) => v.word)).toEqual([
      "melancholy",
      "imperious",
    ]);
    expect(reloadedProfile.understoodConcepts.map((c) => c.concept)).toEqual([
      "Character motivation",
    ]);
    expect(reloadedProfile.preferredStyle).toBe("step_by_step");
    expect(reloadedProfile.booksDiscussed[0]?.bookTitle).toBe("Alice's Adventures in Wonderland");

    const reloadedConvs = localLexMemoryAdapter.loadConversations("student-a");
    expect(reloadedConvs).toHaveLength(1);
    expect(reloadedConvs[0]?.messages).toHaveLength(2);
  });

  it("isolates memory and conversations strictly between different local profiles", () => {
    const profileA = applyLearningUpdate(
      createEmptyLexLearningProfile("alice"),
      { struggledWords: ["curiouser"] },
      { bookId: 11, bookTitle: "Alice" },
    );
    const profileB = applyLearningUpdate(
      createEmptyLexLearningProfile("ben"),
      { struggledWords: ["buccaneer"] },
      { bookId: 120, bookTitle: "Treasure Island" },
    );

    localLexMemoryAdapter.saveProfile("alice", profileA);
    localLexMemoryAdapter.saveProfile("ben", profileB);
    localLexMemoryAdapter.saveConversations("alice", [
      {
        id: "a1",
        bookId: 11,
        title: "Alice chat",
        messages: [
          {
            id: "m1",
            role: "user",
            text: "Hello",
            timestamp: "1:00 PM",
            createdAt: "2026-12-27T21:00:00.000Z",
          },
        ],
        createdAt: "2026-12-27T21:00:00.000Z",
        updatedAt: "2026-12-27T21:00:00.000Z",
      },
    ]);

    expect(localLexMemoryAdapter.loadProfile("alice").struggledVocabulary[0]?.word).toBe(
      "curiouser",
    );
    expect(localLexMemoryAdapter.loadProfile("ben").struggledVocabulary[0]?.word).toBe("buccaneer");
    expect(localLexMemoryAdapter.loadConversations("alice")).toHaveLength(1);
    expect(localLexMemoryAdapter.loadConversations("ben")).toHaveLength(0);

    // Clearing alice's history does not touch ben's data or other Bibliosaurus keys
    window.localStorage.setItem("bibliosaurus:guest:annotations:v1", '[{"id":"keep-me"}]');
    localLexMemoryAdapter.clearConversations("alice");
    expect(localLexMemoryAdapter.loadConversations("alice")).toHaveLength(0);
    expect(localLexMemoryAdapter.loadProfile("ben").struggledVocabulary[0]?.word).toBe("buccaneer");
    expect(window.localStorage.getItem("bibliosaurus:guest:annotations:v1")).toBe(
      '[{"id":"keep-me"}]',
    );
  });

  it("adapts explanation level gradually without jumping on a single message or assuming age", () => {
    let profile = createEmptyLexLearningProfile("reader");
    expect(resolveEffectiveExplanationLevel(profile)).toBe("balanced");

    // One stuck signal nudges score, does not instantly flip everything
    profile = applyLearningUpdate(profile, { suggestedLevelDelta: -1 }, { bookId: 11 });
    expect(profile.adaptedLevel).toBe("balanced");

    // Repeated simpler signals gradually move adapted level to simpler
    profile = applyLearningUpdate(profile, { suggestedLevelDelta: -1 }, { bookId: 11 });
    profile = applyLearningUpdate(profile, { suggestedLevelDelta: -1 }, { bookId: 11 });
    expect(profile.adaptedLevel).toBe("simpler");

    // Manual override takes immediate priority over adapted level
    profile = { ...profile, preferredLevel: "deeper" };
    expect(resolveEffectiveExplanationLevel(profile)).toBe("deeper");

    // Ensure personality guidance does not assume ability from age
    const lines = buildLexPersonalityLines("balanced", "examples").join(" ");
    expect(lines).not.toMatch(/ages\s*\d/i);
    expect(lines).toContain("Never assume a student's abilities from age alone");
  });

  it("extracts struggled words, marks resolved words, and builds compact server payload", () => {
    const vocabPlan = planLexTutoring('What does "imperious" mean?', []);
    const vocabSignal = extractLearningSignals({
      lastMessage: 'What does "imperious" mean?',
      priorTurns: [],
      tutoringPlan: vocabPlan,
      chapterTitle: "Chapter I",
    });
    expect(vocabSignal.struggledWords).toContain("imperious");

    const priorTurns = [
      { role: "user" as const, content: 'What does "imperious" mean?' },
      {
        role: "assistant" as const,
        content:
          "Imperious means bossy or expecting people to obey. Why might Mary sound that way?",
      },
    ];
    const replyText =
      "I think Mary sounds imperious because she wanted to stay in charge of everyone around her.";
    const attemptPlan = planLexTutoring(replyText, priorTurns);
    const attemptSignal = extractLearningSignals({
      lastMessage: replyText,
      priorTurns,
      tutoringPlan: attemptPlan,
      knownStruggledWords: ["imperious"],
      chapterTitle: "Chapter I",
    });
    expect(attemptSignal.resolvedWords).toContain("imperious");
    expect(attemptSignal.understoodConcepts).toContain("Character motivation");

    const updated = applyLearningUpdate(
      applyLearningUpdate(createEmptyLexLearningProfile("s"), vocabSignal, {
        bookId: 113,
        bookTitle: "The Secret Garden",
      }),
      attemptSignal,
      { bookId: 113, bookTitle: "The Secret Garden" },
    );
    expect(updated.struggledVocabulary[0]?.resolved).toBe(true);

    const payload = buildLexMemoryContextPayload(updated, 11);
    expect(payload.struggledVocabulary).toBeUndefined(); // resolved words omitted from struggle list
    expect(payload.understoodConcepts).toContain("Character motivation");
    expect(payload.recentBooks?.[0]?.bookTitle).toBe("The Secret Garden");
  });

  it("sanitizes malformed stored data safely", () => {
    const cleaned = sanitizeLexLearningProfile(
      {
        preferredLevel: "invalid",
        adaptedLevel: "wizard",
        levelSignalScore: 999,
        struggledVocabulary: [{ word: "  CurIoUs\n\t ", lookupCount: -5 }, { bad: true }],
        booksDiscussed: [{ bookId: -1, bookTitle: "Bad" }],
      },
      "User Name!@#",
    );
    expect(cleaned.profileId).toBe("username");
    expect(cleaned.preferredLevel).toBe("auto");
    expect(cleaned.adaptedLevel).toBe("balanced");
    expect(cleaned.levelSignalScore).toBe(10);
    expect(cleaned.struggledVocabulary[0]?.word).toBe("curious");
    expect(cleaned.booksDiscussed).toHaveLength(0);
  });
});
