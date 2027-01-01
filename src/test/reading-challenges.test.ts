import { beforeEach, describe, expect, it } from "vitest";
import {
  buildLexChallengeContext,
  createEmptyChallengeState,
  detectBookCountry,
  evaluateChallengesAndBadges,
  getChallengeState,
  getIsoWeekKey,
  getMonthKey,
  getPeriodDaysLeft,
  persistChallengeAwards,
  READING_CHALLENGES,
  toggleChallengeParticipation,
} from "@/lib/reading-challenges";

describe("reading-challenges", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("computes deterministic ISO week and month keys and remaining days", () => {
    const wednesday = new Date(2026, 2, 18, 12, 0, 0); // March 18, 2026 (Wed)
    expect(getMonthKey(wednesday)).toBe("2026-03");
    expect(getIsoWeekKey(wednesday)).toBe("2026-W12");
    expect(getPeriodDaysLeft("weekly", wednesday)).toBe(5); // Wed..Sun
    expect(getPeriodDaysLeft("monthly", wednesday)).toBe(14); // Mar 18..31
  });

  it("contains zero excessive reading-time or speed-reading challenges", () => {
    const timePenaltyRe = /\b(hours?|minutes?|pages?\s+per|speed|marathon|binge|streak|fast)\b/i;
    for (const challenge of READING_CHALLENGES) {
      expect(timePenaltyRe.test(challenge.title)).toBe(false);
      expect(timePenaltyRe.test(challenge.description)).toBe(false);
      expect(timePenaltyRe.test(challenge.unitLabel)).toBe(false);
    }
    expect(READING_CHALLENGES.some((c) => c.period === "weekly")).toBe(true);
    expect(READING_CHALLENGES.some((c) => c.period === "monthly")).toBe(true);
  });

  it("detects verified countries reliably and returns null for unknown origins", () => {
    expect(detectBookCountry({ authors: "Carroll, Lewis" })?.country).toBe("United Kingdom");
    expect(detectBookCountry({ authors: "Stevenson, Robert Louis" })?.country).toBe(
      "United Kingdom",
    );
    expect(detectBookCountry({ authors: "Baum, L. Frank" })?.country).toBe("United States");
    expect(detectBookCountry({ authors: "Verne, Jules" })?.country).toBe("France");
    expect(detectBookCountry({ authors: "Grimm, Jacob and Wilhelm" })?.country).toBe("Germany");
    expect(detectBookCountry({ authors: "Andersen, H. C." })?.country).toBe("Denmark");
    expect(detectBookCountry({ authors: "Spyri, Johanna" })?.country).toBe("Switzerland");
    expect(detectBookCountry({ authors: "Montgomery, L. M." })?.country).toBe("Canada");
    expect(detectBookCountry({ authors: "Tolstoy, Leo" })?.country).toBe("Russia");
    expect(detectBookCountry({ authors: "Ozaki, Yei Theodora" })?.country).toBe("Japan");
    expect(detectBookCountry({ authors: "Cervantes Saavedra, Miguel de" })?.country).toBe("Spain");
    expect(detectBookCountry({ title: "Unknown Pamphlet", authors: "Anon. Mystery" })).toBeNull();
  });

  it("persists optional join/leave choices separately per local profile", () => {
    const now = new Date(2026, 2, 18, 12, 0, 0);

    const joined = toggleChallengeParticipation("weekly_word_collector", "weekly", "guest", now);
    expect(joined.joined).toBe(true);
    expect(getChallengeState("guest").joinedByPeriod["2026-W12"]).toEqual([
      "weekly_word_collector",
    ]);
    expect(getChallengeState("reader-b").joinedByPeriod["2026-W12"]).toBeUndefined();

    const left = toggleChallengeParticipation("weekly_word_collector", "weekly", "guest", now);
    expect(left.joined).toBe(false);
    expect(getChallengeState("guest").joinedByPeriod["2026-W12"]).toEqual([]);
  });

  it("tracks genre exploration, world countries, finished books, vocabulary, quiz, and Lex chats", () => {
    const now = new Date(2026, 2, 18, 12, 0, 0);
    const weekAgo = new Date(2026, 2, 10, 12, 0, 0).toISOString(); // prior week, same month
    const today = now.toISOString();

    toggleChallengeParticipation("weekly_word_collector", "weekly", "guest", now);
    toggleChallengeParticipation("weekly_genre_taste", "weekly", "guest", now);
    toggleChallengeParticipation("weekly_quiz_checkin", "weekly", "guest", now);
    toggleChallengeParticipation("monthly_world_reader", "monthly", "guest", now);
    toggleChallengeParticipation("monthly_story_finisher", "monthly", "guest", now);

    const result = evaluateChallengesAndBadges({
      now,
      state: getChallengeState("guest"),
      userBooks: [
        {
          book_id: 11,
          title: "Alice's Adventures in Wonderland",
          authors: "Carroll, Lewis",
          subjects: ["Fantasy fiction", "Children's stories"],
          status: "completed",
          updated_at: weekAgo,
        },
        {
          book_id: 164,
          title: "Twenty Thousand Leagues under the Sea",
          authors: "Verne, Jules",
          subjects: ["Science fiction", "Adventure stories"],
          status: "reading",
          updated_at: today,
        },
      ],
      progressList: [
        {
          book_id: 11,
          title: "Alice's Adventures in Wonderland",
          authors: "Carroll, Lewis",
          percent: 100,
          completed_at: today,
          last_read_at: today,
        },
      ],
      vocabulary: [
        { id: "v1", word: "curious", definition: "eager to know", savedAt: today },
        { id: "v2", word: "peculiar", definition: "unusual", savedAt: today },
        { id: "v3", word: "nautilus", definition: "a sea creature", savedAt: today },
      ],
      quizHistory: {
        "11:ch1": {
          key: "11:ch1",
          bookId: 11,
          chapterTitle: "Chapter I",
          bestScore: 3,
          total: 3,
          passed: true,
          energyEarned: 15,
          updatedAt: today,
        },
      },
      annotations: [{ bookId: 164, createdAt: today }],
      lexProfile: {
        version: 1,
        profileId: "guest",
        preferredLevel: "auto",
        adaptedLevel: "balanced",
        levelSignalScore: 0,
        preferredStyle: "auto",
        struggledVocabulary: [],
        understoodConcepts: [],
        booksDiscussed: [
          {
            bookId: 11,
            bookTitle: "Alice in Wonderland",
            chaptersDiscussed: ["Chapter I"],
            discussionCount: 2,
            lastDiscussedAt: today,
          },
        ],
        updatedAt: today,
      },
    });

    const byId = new Map(result.challenges.map((c) => [c.id, c]));
    expect(byId.get("weekly_word_collector")?.completed).toBe(true);
    expect(byId.get("weekly_genre_taste")?.current).toBeGreaterThanOrEqual(1);
    expect(byId.get("weekly_quiz_checkin")?.completed).toBe(true);
    expect(byId.get("monthly_world_reader")?.matchedItems).toEqual(
      expect.arrayContaining(["United Kingdom", "France"]),
    );
    expect(byId.get("monthly_world_reader")?.completed).toBe(true);
    expect(byId.get("monthly_story_finisher")?.completed).toBe(true);

    const badgeIds = result.earnedBadges.map((b) => b.id);
    expect(badgeIds).toEqual(
      expect.arrayContaining([
        "first_finish",
        "world_reader",
        "word_collector",
        "story_thinker",
        "curious_companion",
        "challenge_champion",
      ]),
    );

    const lexPayload = buildLexChallengeContext(result.earnedBadges, result.joinedChallenges);
    expect(lexPayload.earnedBadges?.length).toBeLessThanOrEqual(8);
    expect(lexPayload.activeChallenges?.length).toBe(5);
    expect(lexPayload.activeChallenges?.some((c) => c.title === "Word Collector")).toBe(true);
  });

  it("keeps earned milestone badges permanently even after rolling into a new month", () => {
    const march = new Date(2026, 2, 18, 12, 0, 0);
    const marchState = toggleChallengeParticipation(
      "monthly_story_finisher",
      "monthly",
      "guest",
      march,
    ).state;

    const marchEval = evaluateChallengesAndBadges({
      now: march,
      state: marchState,
      userBooks: [
        {
          book_id: 11,
          title: "Alice's Adventures in Wonderland",
          authors: "Carroll, Lewis",
          subjects: ["Fantasy fiction"],
          status: "completed",
          updated_at: march.toISOString(),
        },
      ],
    });
    expect(marchEval.newlyEarnedBadgeIds).toContain("first_finish");
    persistChallengeAwards(marchEval, "guest", march);

    // Move to next month with zero new activity
    const april = new Date(2026, 3, 5, 12, 0, 0);
    const aprilEval = evaluateChallengesAndBadges({
      now: april,
      state: getChallengeState("guest"),
    });

    expect(aprilEval.joinedChallenges).toHaveLength(0);
    expect(aprilEval.earnedBadges.some((b) => b.id === "first_finish")).toBe(true);
    expect(aprilEval.earnedBadges.some((b) => b.id === "challenge_champion")).toBe(true);
  });

  it("returns empty Lex context when no challenges are joined and no badges are earned", () => {
    const empty = evaluateChallengesAndBadges({ state: createEmptyChallengeState() });
    expect(empty.lexContext).toEqual({});
  });
});
