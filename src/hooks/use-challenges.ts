import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useProgressList, useUserBooks } from "./use-data";
import {
  getAllAnnotations,
  getChaptersRead,
  getFavorites,
  getQuizHistory,
  getVocabulary,
  type ChapterReadRecord,
  type FavoriteBook,
  type QuizAttemptRecord,
  type VocabEntry,
} from "@/lib/guest-store";
import { localLexMemoryAdapter, type LexLearningProfile } from "@/lib/lex-memory";
import {
  evaluateChallengesAndBadges,
  getChallengeState,
  MILESTONE_BADGES,
  persistChallengeAwards,
  READING_CHALLENGES,
  toggleChallengeParticipation,
  type ChallengeEvaluationResult,
  type ChallengePeriod,
  type ChallengeStorageState,
} from "@/lib/reading-challenges";
import type { BookAnnotation } from "@/lib/annotations";

const CHALLENGES_EVENT = "bibliosaurus:challenges-updated";

function emitChallengesUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHALLENGES_EVENT));
}

export function useReadingChallenges(profileId?: string | null) {
  const { data: userBooks } = useUserBooks();
  const { data: progressList } = useProgressList();

  const [state, setState] = useState<ChallengeStorageState>(() => getChallengeState(profileId));
  const [favorites, setFavorites] = useState<FavoriteBook[]>([]);
  const [chapters, setChapters] = useState<ChapterReadRecord[]>([]);
  const [quizHistory, setQuizHistory] = useState<Record<string, QuizAttemptRecord>>({});
  const [vocabulary, setVocabulary] = useState<VocabEntry[]>([]);
  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const [lexProfile, setLexProfile] = useState<LexLearningProfile | null>(null);
  const announcedRef = useRef<Set<string>>(new Set());

  const syncLocal = useCallback(() => {
    setState(getChallengeState(profileId));
    setFavorites(getFavorites());
    setChapters(getChaptersRead());
    setQuizHistory(getQuizHistory());
    setVocabulary(getVocabulary());
    setAnnotations(getAllAnnotations());
    setLexProfile(localLexMemoryAdapter.loadProfile(profileId ?? "guest"));
  }, [profileId]);

  useEffect(() => {
    syncLocal();
    window.addEventListener("focus", syncLocal);
    window.addEventListener("storage", syncLocal);
    window.addEventListener(CHALLENGES_EVENT, syncLocal);
    return () => {
      window.removeEventListener("focus", syncLocal);
      window.removeEventListener("storage", syncLocal);
      window.removeEventListener(CHALLENGES_EVENT, syncLocal);
    };
  }, [syncLocal]);

  const evaluation: ChallengeEvaluationResult = useMemo(
    () =>
      evaluateChallengesAndBadges({
        state,
        userBooks: userBooks ?? [],
        progressList: progressList ?? [],
        favorites,
        chapters,
        quizHistory,
        vocabulary,
        annotations,
        lexProfile,
      }),
    [
      state,
      userBooks,
      progressList,
      favorites,
      chapters,
      quizHistory,
      vocabulary,
      annotations,
      lexProfile,
    ],
  );

  useEffect(() => {
    if (
      evaluation.newlyEarnedBadgeIds.length === 0 &&
      evaluation.newlyCompletedChallengeKeys.length === 0
    ) {
      return;
    }
    const nextState = persistChallengeAwards(evaluation, profileId);
    setState(nextState);

    for (const item of evaluation.newlyCompletedChallengeKeys) {
      const announceKey = `ch:${item.key}`;
      if (announcedRef.current.has(announceKey)) continue;
      announcedRef.current.add(announceKey);
      const def = READING_CHALLENGES.find((c) => c.id === item.challengeId);
      if (def) {
        toast.success(`Challenge complete: ${def.title}!`);
      }
    }
    for (const badgeId of evaluation.newlyEarnedBadgeIds) {
      const announceKey = `bd:${badgeId}`;
      if (announcedRef.current.has(announceKey)) continue;
      announcedRef.current.add(announceKey);
      const def = MILESTONE_BADGES.find((b) => b.id === badgeId);
      if (def) {
        toast.success(`New badge earned: ${def.name}!`);
      }
    }
  }, [evaluation, profileId]);

  const toggleJoin = useCallback(
    (challengeId: string, period: ChallengePeriod) => {
      const { state: next, joined } = toggleChallengeParticipation(challengeId, period, profileId);
      setState(next);
      emitChallengesUpdated();
      const def = READING_CHALLENGES.find((c) => c.id === challengeId);
      if (def) {
        toast(
          joined
            ? `Joined “${def.title}” — enjoy it at your own pace!`
            : `Left “${def.title}”. You can rejoin anytime.`,
        );
      }
    },
    [profileId],
  );

  return {
    ...evaluation,
    toggleJoin,
    refresh: syncLocal,
  };
}
