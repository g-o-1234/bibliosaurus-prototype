import { levelInfo, stageInfo, type Rules } from "./game";
import type { ChapterReadRecord, QuizAttemptRecord, VocabEntry } from "./guest-store";

export type ProgressBookRow = {
  book_id: number;
  title: string;
  authors?: string | null;
  cover_url?: string | null;
  page?: number;
  total_pages?: number;
  percent: number;
  completed_at?: string | null;
  last_read_at?: string;
};

export type ShelfBookRow = {
  book_id: number;
  title: string;
  authors?: string | null;
  cover_url?: string | null;
  subjects?: string[] | null;
  status: string;
  updated_at?: string;
};

export type SessionRow = {
  id: string;
  book_id: number;
  genre: string | null;
  started_at: string;
  active_seconds: number;
  pages_read: number;
  verified: boolean;
  eggs_awarded: number;
};

export type AchievementCatalogRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  metric: string;
  threshold: number;
  reward_eggs: number;
  sort?: number;
};

export type EarnedAchievementRow = {
  achievement_id: string;
  earned_at: string;
};

export type TransactionRow = {
  id: string;
  currency: string;
  amount: number;
  reason: string;
  ref?: string | null;
  created_at: string;
};

export type DinoRow = {
  id: string;
  species_id: string;
  nickname: string;
  xp: number;
  skin_id: string | null;
};

export type CollectibleRow = {
  id: string;
  kind: string;
  name: string;
  cost_energy: number;
};

export type DailyReadingPoint = {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Mon
  minutes: number;
  seconds: number;
  sessions: number;
};

export type BookProgressSummary = {
  bookId: number;
  title: string;
  authors: string;
  coverUrl: string | null;
  percent: number;
  completed: boolean;
  page: number;
  totalPages: number;
  chaptersRead: number;
  chaptersCompleted: number;
  totalChapters: number;
  minutesRead: number;
  lastReadAt: string | null;
};

export type MilestoneProgress = {
  id: string;
  name: string;
  description: string;
  category: string;
  rewardEggs: number;
  earnedAt: string | null;
  current: number;
  threshold: number;
  percent: number;
};

export type GenreStat = {
  genre: string;
  minutes: number;
  sessions: number;
  percentOfTime: number;
};

export type ReadingProgressSummary = {
  booksCompleted: number;
  booksInProgress: number;
  booksTracked: BookProgressSummary[];
  chaptersRead: number;
  chaptersCompleted: number;
  totalActiveSeconds: number;
  totalMinutes: number;
  verifiedSeconds: number;
  verifiedMinutes: number;
  verifiedSessions: number;
  totalSessions: number;
  totalPagesRead: number;
  dailyActivity: DailyReadingPoint[];
  genreStats: GenreStat[];
  quizzesTaken: number;
  quizAttemptsTotal: number;
  quizzesPassed: number;
  averageQuizPercent: number | null;
  quizEnergyEarned: number;
  recentQuizzes: QuizAttemptRecord[];
  vocabCount: number;
  recentVocab: VocabEntry[];
  vocabBooksCount: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  milestones: MilestoneProgress[];
  nextMilestones: MilestoneProgress[];
  eggs: number;
  energy: number;
  totalEggsEarned: number;
  readerLevel: ReturnType<typeof levelInfo>;
  activeDino: DinoRow | null;
  activeDinoStage: ReturnType<typeof stageInfo>;
  dinosUnlockedCount: number;
  totalDinoSpecies: number;
  skinsUnlockedCount: number;
  totalSkins: number;
  fossilEnergyEarnedTotal: number;
  recentRewards: TransactionRow[];
  currentStreak: number;
  longestStreak: number;
};

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function buildReadingProgressSummary(input: {
  profile: {
    eggs?: number | null;
    energy?: number | null;
    xp?: number | null;
    total_eggs_earned?: number | null;
    active_dinosaur_id?: string | null;
  } | null;
  rules: Rules;
  streak: { current_streak?: number | null; longest_streak?: number | null } | null;
  userBooks: ShelfBookRow[];
  progressList: ProgressBookRow[];
  sessions: SessionRow[];
  chapters: ChapterReadRecord[];
  quizHistory: Record<string, QuizAttemptRecord>;
  vocabulary: VocabEntry[];
  achievements: AchievementCatalogRow[];
  userAchievements: EarnedAchievementRow[];
  dinos: DinoRow[];
  collectibles: CollectibleRow[];
  inventoryIds: string[];
  transactions: TransactionRow[];
  now?: Date;
}): ReadingProgressSummary {
  const now = input.now ?? new Date();

  // 1. Deduplicated Completed & In-Progress Books
  const completedBookIds = new Set<number>();
  for (const b of input.userBooks) {
    if (b.status === "completed") completedBookIds.add(b.book_id);
  }
  for (const p of input.progressList) {
    if (p.completed_at || Number(p.percent) >= 95) completedBookIds.add(p.book_id);
  }

  // Per-book chapter aggregation
  const chaptersByBook = new Map<number, ChapterReadRecord[]>();
  for (const ch of input.chapters) {
    const arr = chaptersByBook.get(ch.bookId) ?? [];
    arr.push(ch);
    chaptersByBook.set(ch.bookId, arr);
  }

  // Per-book reading time
  const secondsByBook = new Map<number, number>();
  for (const s of input.sessions) {
    secondsByBook.set(
      s.book_id,
      (secondsByBook.get(s.book_id) ?? 0) + Number(s.active_seconds || 0),
    );
  }

  // Merge book progress metadata across progressList + userBooks (reading/completed)
  const bookMap = new Map<number, BookProgressSummary>();
  for (const p of input.progressList) {
    const isComp = completedBookIds.has(p.book_id);
    const chList = chaptersByBook.get(p.book_id) ?? [];
    const totalChapters = chList.reduce((max, c) => Math.max(max, c.totalChapters), 0);
    bookMap.set(p.book_id, {
      bookId: p.book_id,
      title: p.title,
      authors: p.authors ?? "",
      coverUrl: p.cover_url ?? null,
      percent: isComp ? 100 : Math.min(100, Math.round(Number(p.percent) || 0)),
      completed: isComp,
      page: Number(p.page ?? 0),
      totalPages: Number(p.total_pages ?? 0),
      chaptersRead: chList.length,
      chaptersCompleted: chList.filter((c) => c.completed).length,
      totalChapters,
      minutesRead: Math.round((secondsByBook.get(p.book_id) ?? 0) / 60),
      lastReadAt: p.last_read_at ?? p.completed_at ?? null,
    });
  }

  for (const b of input.userBooks) {
    if (b.status !== "reading" && b.status !== "completed") continue;
    if (!bookMap.has(b.book_id)) {
      const chList = chaptersByBook.get(b.book_id) ?? [];
      const totalChapters = chList.reduce((max, c) => Math.max(max, c.totalChapters), 0);
      const isComp = b.status === "completed";
      bookMap.set(b.book_id, {
        bookId: b.book_id,
        title: b.title,
        authors: b.authors ?? "",
        coverUrl: b.cover_url ?? null,
        percent: isComp ? 100 : 0,
        completed: isComp,
        page: 0,
        totalPages: 0,
        chaptersRead: chList.length,
        chaptersCompleted: chList.filter((c) => c.completed).length,
        totalChapters,
        minutesRead: Math.round((secondsByBook.get(b.book_id) ?? 0) / 60),
        lastReadAt: b.updated_at ?? null,
      });
    }
  }

  const booksTracked = Array.from(bookMap.values()).sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (b.lastReadAt ?? "").localeCompare(a.lastReadAt ?? "");
  });
  const booksCompleted = completedBookIds.size;
  const booksInProgress = booksTracked.filter((b) => !b.completed).length;

  // 2. Chapters Read
  const chaptersRead = input.chapters.length;
  const chaptersCompleted = input.chapters.filter((c) => c.completed).length;

  // 3. Reading Time, Daily 7-Day Activity & Genre Distribution
  let totalActiveSeconds = 0;
  let verifiedSeconds = 0;
  let verifiedSessions = 0;
  let totalPagesRead = 0;

  const dayMap = new Map<string, { seconds: number; sessions: number }>();
  const genreMap = new Map<string, { seconds: number; sessions: number }>();

  for (const s of input.sessions) {
    const secs = Math.max(0, Number(s.active_seconds) || 0);
    totalActiveSeconds += secs;
    totalPagesRead += Math.max(0, Number(s.pages_read) || 0);
    if (s.verified) {
      verifiedSeconds += secs;
      verifiedSessions += 1;
    }

    const parsedDate = new Date(s.started_at);
    if (!Number.isNaN(parsedDate.getTime())) {
      const key = toDayKey(parsedDate);
      const cur = dayMap.get(key) ?? { seconds: 0, sessions: 0 };
      cur.seconds += secs;
      cur.sessions += 1;
      dayMap.set(key, cur);
    }

    const genre = (s.genre ?? "General").trim() || "General";
    const gCur = genreMap.get(genre) ?? { seconds: 0, sessions: 0 };
    gCur.seconds += secs;
    gCur.sessions += 1;
    genreMap.set(genre, gCur);
  }

  const dailyActivity: DailyReadingPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = toDayKey(d);
    const rec = dayMap.get(key) ?? { seconds: 0, sessions: 0 };
    dailyActivity.push({
      date: key,
      label: d.toLocaleDateString(undefined, { weekday: "short" }),
      seconds: rec.seconds,
      minutes: Math.round(rec.seconds / 60),
      sessions: rec.sessions,
    });
  }

  const genreStats: GenreStat[] = Array.from(genreMap.entries())
    .map(([genre, stat]) => ({
      genre,
      minutes: Math.round(stat.seconds / 60),
      sessions: stat.sessions,
      percentOfTime:
        totalActiveSeconds > 0 ? Math.round((stat.seconds / totalActiveSeconds) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || b.sessions - a.sessions);

  // 4. Quiz Results
  const quizList = Object.values(input.quizHistory).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const quizzesTaken = quizList.length;
  const quizAttemptsTotal = quizList.reduce((sum, q) => sum + (q.attempts ?? 1), 0);
  const quizzesPassed = quizList.filter((q) => q.passed).length;
  const averageQuizPercent =
    quizzesTaken > 0
      ? Math.round(
          quizList.reduce((sum, q) => sum + (q.total > 0 ? (q.bestScore / q.total) * 100 : 0), 0) /
            quizzesTaken,
        )
      : null;
  const quizEnergyEarned = quizList.reduce((sum, q) => sum + Number(q.energyEarned || 0), 0);

  // 5. Vocabulary Learned
  const recentVocab = [...input.vocabulary].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const vocabBooksCount = new Set(
    input.vocabulary.map((v) => v.bookId).filter((id): id is number => typeof id === "number"),
  ).size;

  // 6. Achievements & Live Progress Metrics
  const earnedMap = new Map(input.userAchievements.map((u) => [u.achievement_id, u.earned_at]));
  const longestStreak = Number(input.streak?.longest_streak ?? 0);
  const currentStreak = Number(input.streak?.current_streak ?? 0);
  const verifiedMinutes = Math.floor(verifiedSeconds / 60);
  const verifiedGenresCount = new Set(
    input.sessions.filter((s) => s.verified && s.genre).map((s) => s.genre!),
  ).size;
  const passedQuizzesFromLedger = input.transactions.filter((t) =>
    String(t.ref ?? "").startsWith("quiz-pass:"),
  ).length;
  const effectivePassedQuizzes = Math.max(quizzesPassed, passedQuizzesFromLedger);

  const metricValues: Record<string, number> = {
    sessions: verifiedSessions,
    minutes: verifiedMinutes,
    books: booksCompleted,
    streak: longestStreak,
    genres: verifiedGenresCount,
    quizzes: effectivePassedQuizzes,
  };

  const milestones: MilestoneProgress[] = input.achievements.map((a) => {
    const earnedAt = earnedMap.get(a.id) ?? null;
    const rawCurrent = metricValues[a.metric] ?? 0;
    const current = earnedAt
      ? Math.max(rawCurrent, a.threshold)
      : Math.min(rawCurrent, a.threshold);
    const percent = earnedAt
      ? 100
      : a.threshold > 0
        ? Math.min(99, Math.round((rawCurrent / a.threshold) * 100))
        : 0;
    return {
      id: a.id,
      name: a.name,
      description: a.description,
      category: a.category,
      rewardEggs: a.reward_eggs,
      earnedAt,
      current,
      threshold: a.threshold,
      percent,
    };
  });

  const nextMilestones = milestones
    .filter((m) => !m.earnedAt)
    .sort((a, b) => b.percent - a.percent || a.threshold - b.threshold)
    .slice(0, 4);

  // 7. Fossil Energy & Dinosaur Rewards
  const activeDino =
    input.dinos.find((d) => d.id === input.profile?.active_dinosaur_id) ?? input.dinos[0] ?? null;
  const activeDinoStage = stageInfo(activeDino?.xp ?? 0, input.rules);
  const readerLevel = levelInfo(Number(input.profile?.xp ?? 0), input.rules);

  const inventorySet = new Set(input.inventoryIds);
  const totalDinoSpecies = input.collectibles.filter((c) => c.kind === "species").length;
  const dinosUnlockedCount = input.collectibles.filter(
    (c) => c.kind === "species" && inventorySet.has(c.id),
  ).length;
  const totalSkins = input.collectibles.filter((c) => c.kind === "skin").length;
  const skinsUnlockedCount = input.collectibles.filter(
    (c) => c.kind === "skin" && inventorySet.has(c.id),
  ).length;

  const fossilEnergyEarnedTotal = input.transactions
    .filter((t) => t.currency === "energy" && t.amount > 0)
    .reduce((sum, t) => sum + Number(t.amount), 0);

  return {
    booksCompleted,
    booksInProgress,
    booksTracked,
    chaptersRead,
    chaptersCompleted,
    totalActiveSeconds,
    totalMinutes: Math.round(totalActiveSeconds / 60),
    verifiedSeconds,
    verifiedMinutes,
    verifiedSessions,
    totalSessions: input.sessions.length,
    totalPagesRead,
    dailyActivity,
    genreStats,
    quizzesTaken,
    quizAttemptsTotal,
    quizzesPassed,
    averageQuizPercent,
    quizEnergyEarned,
    recentQuizzes: quizList,
    vocabCount: input.vocabulary.length,
    recentVocab,
    vocabBooksCount,
    achievementsUnlocked: earnedMap.size,
    achievementsTotal: input.achievements.length,
    milestones,
    nextMilestones,
    eggs: Number(input.profile?.eggs ?? 0),
    energy: Number(input.profile?.energy ?? 0),
    totalEggsEarned: Number(input.profile?.total_eggs_earned ?? 0),
    readerLevel,
    activeDino,
    activeDinoStage,
    dinosUnlockedCount,
    totalDinoSpecies,
    skinsUnlockedCount,
    totalSkins,
    fossilEnergyEarnedTotal,
    recentRewards: input.transactions.slice(0, 6),
    currentStreak,
    longestStreak,
  };
}
