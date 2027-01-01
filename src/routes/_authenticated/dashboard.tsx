import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Award,
  BookCheck,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Clock,
  Egg,
  Flame,
  GraduationCap,
  Layers,
  Lock,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BookCard } from "@/components/BookCard";
import { ChallengeCategoryIcon } from "@/components/ChallengesPanel";
import {
  Bar,
  Card,
  DinoArt,
  EggBadge,
  EmptyState,
  EnergyBadge,
  LexSays,
  PageHeader,
} from "@/components/brand";
import { useReadingChallenges } from "@/hooks/use-challenges";
import {
  rpc,
  useAchievements,
  useAction,
  useCollectibles,
  useDinos,
  useInventory,
  useProfile,
  useProgressList,
  useRules,
  useSessions,
  useStreak,
  useTransactions,
  useUserAchievements,
  useUserBooks,
} from "@/hooks/use-data";
import { normalizeTitle } from "@/lib/book-display";
import { lexGreeting } from "@/lib/game";
import {
  getChaptersRead,
  getQuizHistory,
  getVocabulary,
  type ChapterReadRecord,
  type QuizAttemptRecord,
  type VocabEntry,
} from "@/lib/guest-store";
import { getCanonicalAliasMap, migrateDuplicateBookReferences } from "@/lib/book-migration";
import { requestOpenOnboarding } from "@/lib/onboarding";
import { buildReadingProgressSummary, formatDuration } from "@/lib/progress-stats";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Reading Progress Dashboard — Bibliosaurus" },
      { property: "og:title", content: "Reading Progress Dashboard — Bibliosaurus" },
      {
        name: "description",
        content:
          "Track books completed, chapters read, reading time, quiz scores, vocabulary learned, achievements, and dinosaur rewards.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content:
          "Track books completed, chapters read, reading time, quiz scores, vocabulary learned, achievements, and dinosaur rewards.",
      },
    ],
  }),
  component: Dashboard,
});

type DetailTab = "learning" | "achievements";

function Dashboard() {
  const { data: profile } = useProfile();
  const { data: rules } = useRules();
  const { data: streak } = useStreak();
  const { data: progress } = useProgressList();
  const { data: userBooks } = useUserBooks();
  const { data: sessions } = useSessions();
  const { data: dinos } = useDinos();
  const { data: collectibles } = useCollectibles();
  const { data: inventory } = useInventory();
  const { data: achievements } = useAchievements();
  const { data: userAchievements } = useUserAchievements();
  const { data: transactions } = useTransactions(30);
  const readingChallenges = useReadingChallenges();

  const [chapters, setChapters] = useState<ChapterReadRecord[]>([]);
  const [quizHistory, setQuizHistory] = useState<Record<string, QuizAttemptRecord>>({});
  const [vocabulary, setVocabulary] = useState<VocabEntry[]>([]);
  const [detailTab, setDetailTab] = useState<DetailTab>("learning");

  useEffect(() => {
    const syncLocalProgress = () => {
      migrateDuplicateBookReferences(getCanonicalAliasMap());
      setChapters(getChaptersRead());
      setQuizHistory(getQuizHistory());
      setVocabulary(getVocabulary());
    };
    syncLocalProgress();
    window.addEventListener("focus", syncLocalProgress);
    window.addEventListener("storage", syncLocalProgress);
    return () => {
      window.removeEventListener("focus", syncLocalProgress);
      window.removeEventListener("storage", syncLocalProgress);
    };
  }, []);

  const convertEgg = useAction(
    (n: number) => rpc<{ energy_gained: number }>("convert_eggs", { p_eggs: n }),
    { success: (x) => toast.success(`+${x.energy_gained} Fossil Energy ⚡`) },
  );
  const feedDino = useAction(
    async (n: number) => {
      await rpc("feed_dinosaur", { p_energy: n });
      return n;
    },
    {
      success: (spent) =>
        toast("Fed your dinosaur!", {
          description: `-${spent} Fossil Energy spent · +${spent * (rules?.map?.["dino_xp_per_energy"] ?? 1)} Growth XP`,
        }),
    },
  );

  const rulesMap = useMemo(() => rules?.map ?? {}, [rules]);

  const summary = useMemo(
    () =>
      buildReadingProgressSummary({
        profile: profile ?? null,
        rules: rulesMap,
        streak: streak ?? null,
        userBooks: userBooks ?? [],
        progressList: progress ?? [],
        sessions: sessions ?? [],
        chapters,
        quizHistory,
        vocabulary,
        achievements: achievements ?? [],
        userAchievements: userAchievements ?? [],
        dinos: dinos ?? [],
        collectibles: collectibles ?? [],
        inventoryIds: (inventory ?? []).map((i) => i.collectible_id),
        transactions: transactions ?? [],
      }),
    [
      profile,
      rulesMap,
      streak,
      userBooks,
      progress,
      sessions,
      chapters,
      quizHistory,
      vocabulary,
      achievements,
      userAchievements,
      dinos,
      collectibles,
      inventory,
      transactions,
    ],
  );

  const current = progress?.filter((x) => !x.completed_at) ?? [];
  const maxDailyMins = Math.max(10, ...summary.dailyActivity.map((d) => d.minutes));
  const energyPerEgg = rulesMap["energy_per_egg"] ?? 3;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title={`Welcome back, ${profile?.display_name ?? "reader"}!`}
          subtitle="Track your reading trail, chapters, quizzes, words learned, and dinosaur rewards."
        />
        <div className="flex flex-wrap items-center gap-2">
          <EggBadge value={summary.eggs} />
          <EnergyBadge value={summary.energy} />
          <button
            type="button"
            onClick={requestOpenOnboarding}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-foreground hover:border-primary hover:text-primary"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Quick tour
          </button>
        </div>
      </div>

      <LexSays>
        {lexGreeting(profile?.display_name ?? "reader", {
          streak: summary.currentStreak,
          hasReading: current.length > 0,
          hour: new Date().getHours(),
        })}
      </LexSays>

      {current[0] && (
        <Link
          to="/read/$id"
          params={{ id: String(current[0].book_id) }}
          className="flex items-center justify-between gap-4 rounded-3xl bg-primary p-5 text-primary-foreground shadow-[var(--shadow-pop)] transition hover:opacity-95"
        >
          <div className="flex items-center gap-3">
            <BookOpen className="h-8 w-8 shrink-0" aria-hidden />
            <div>
              <div className="text-xl font-bold">Continue reading</div>
              <div className="opacity-90">
                {normalizeTitle(current[0].title).fullTitle} ·{" "}
                <span className="tabular-nums">{Math.round(Number(current[0].percent))}%</span>
              </div>
            </div>
          </div>
          <span className="hidden shrink-0 whitespace-nowrap rounded-full bg-primary-foreground/15 px-4 py-1.5 text-sm font-bold sm:inline-block">
            Open reader →
          </span>
        </Link>
      )}

      {/* Reading Progress KPI Grid */}
      <section aria-label="Reading progress metrics">
        <h2 className="mb-3 text-xl font-semibold">Reading progress overview</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Books completed</span>
              <BookCheck className="h-4 w-4 text-primary" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {summary.booksCompleted}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.booksInProgress} in progress · {summary.booksTracked.length} total tracked
            </p>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Chapters read</span>
              <Layers className="h-4 w-4 text-primary" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {summary.chaptersRead}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.chaptersCompleted} finished · {summary.totalPagesRead} pages turned
            </p>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Reading time</span>
              <Clock className="h-4 w-4 text-primary" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {formatDuration(summary.totalActiveSeconds)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.verifiedMinutes}m verified · {summary.verifiedSessions} verified sessions
            </p>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Quiz results</span>
              <GraduationCap className="h-4 w-4 text-primary" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {summary.averageQuizPercent !== null ? `${summary.averageQuizPercent}%` : "—"}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.quizzesTaken > 0
                ? `${summary.quizzesPassed}/${summary.quizzesTaken} passed · +${summary.quizEnergyEarned} Fossil Energy`
                : "Take a chapter quiz while reading to earn Fossil Energy"}
            </p>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Vocabulary learned</span>
              <BookMarked className="h-4 w-4 text-primary" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {summary.vocabCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.vocabCount > 0 ? (
                <>
                  Across {Math.max(1, summary.vocabBooksCount)}{" "}
                  {summary.vocabBooksCount === 1 ? "book" : "books"} ·{" "}
                  <Link to="/lex" className="font-bold text-primary hover:underline">
                    Review notebook
                  </Link>
                </>
              ) : (
                <Link to="/lex" className="font-bold text-primary hover:underline">
                  Look up words with Lex →
                </Link>
              )}
            </p>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-muted-foreground">
              <span>Achievements & streak</span>
              <Flame className="h-4 w-4 text-accent" aria-hidden />
            </div>
            <div className="mt-2 font-display text-3xl font-bold tabular-nums">
              {summary.achievementsUnlocked}
              <span className="text-lg font-semibold text-muted-foreground">
                /{summary.achievementsTotal}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {summary.currentStreak}-day streak · Best: {summary.longestStreak} days
            </p>
          </Card>
        </div>
      </section>

      {/* Two-Column Activity + Dinosaur & Fossil Energy Rewards */}
      <div className="grid items-stretch gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col gap-6">
          {/* 7-Day Reading Activity & Genre Breakdown */}
          <Card className="flex-1 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">7-day reading activity</h2>
                <p className="text-xs text-muted-foreground">
                  Active reading minutes recorded across your recent sessions
                </p>
              </div>
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                {summary.dailyActivity.reduce((a, d) => a + d.minutes, 0)}m this week
              </span>
            </div>

            <div className="grid grid-cols-7 items-end gap-2 pt-2">
              {summary.dailyActivity.map((day) => {
                const heightPct =
                  day.minutes > 0 ? Math.max(12, (day.minutes / maxDailyMins) * 100) : 6;
                return (
                  <div key={day.date} className="flex flex-col items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {day.minutes > 0 ? `${day.minutes}m` : "0m"}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center rounded-xl bg-muted/50 p-1">
                      <div
                        title={`${day.label} (${day.date}): ${day.minutes}m across ${day.sessions} sessions`}
                        className={cn(
                          "w-full rounded-lg transition-all",
                          day.minutes > 0 ? "bg-primary" : "bg-muted-foreground/20",
                        )}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-foreground">{day.label}</span>
                  </div>
                );
              })}
            </div>

            {summary.genreStats.length > 0 && (
              <div className="border-t border-border pt-4">
                <h3 className="text-sm font-semibold">Reading by topic</h3>
                <div className="mt-2.5 space-y-2">
                  {summary.genreStats.slice(0, 4).map((g) => (
                    <div key={g.genre} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">{g.genre}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {g.minutes}m · {g.sessions} {g.sessions === 1 ? "session" : "sessions"} (
                          {g.percentOfTime}%)
                        </span>
                      </div>
                      <Bar value={g.percentOfTime} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Book & Chapter Breakdown */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Book & chapter progress</h2>
              <Link to="/shelf" className="text-xs font-bold text-primary hover:underline">
                My Library →
              </Link>
            </div>
            {summary.booksTracked.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Open a book in{" "}
                <Link to="/explore" className="font-bold text-primary hover:underline">
                  Explore Library
                </Link>{" "}
                to start tracking chapters and pages.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {summary.booksTracked.slice(0, 5).map((b) => (
                  <li key={b.bookId} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <Link
                        to="/read/$id"
                        params={{ id: String(b.bookId) }}
                        className="truncate font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {normalizeTitle(b.title).fullTitle}
                      </Link>
                      <span className="shrink-0 text-xs font-bold text-primary tabular-nums">
                        {b.completed ? "Completed" : `${b.percent}%`}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {b.totalChapters > 0
                          ? `${b.chaptersRead}/${b.totalChapters} chapters read (${b.chaptersCompleted} finished)`
                          : `${b.chaptersRead} chapters tracked`}
                      </span>
                      {b.minutesRead > 0 && (
                        <>
                          <span aria-hidden>·</span>
                          <span>{b.minutesRead}m read</span>
                        </>
                      )}
                      {b.totalPages > 0 && (
                        <>
                          <span aria-hidden>·</span>
                          <span>
                            Page {Math.min(b.page + 1, b.totalPages)} of {b.totalPages}
                          </span>
                        </>
                      )}
                    </div>
                    <Bar
                      value={b.percent}
                      tone={b.completed ? "primary" : "accent"}
                      className="mt-2 h-2"
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* Right: Dinosaur & Fossil Energy Rewards Integration */}
        <Card className="flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Fossil Energy & dinosaur rewards</h2>
              <Link to="/world" className="text-xs font-bold text-primary hover:underline">
                Dinosaur World →
              </Link>
            </div>

            <div className="flex flex-col items-center rounded-2xl bg-muted/40 p-4 sm:flex-row sm:items-end sm:gap-4">
              <DinoArt
                species={summary.activeDino?.species_id ?? "sproutling"}
                skin={summary.activeDino?.skin_id}
                stage={summary.activeDinoStage.stage}
                scale={summary.activeDinoStage.scale}
                className="h-32 w-32 shrink-0"
              />
              <div className="w-full flex-1 space-y-2 text-center sm:text-left">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    {summary.activeDino?.nickname ?? "Sprout"}
                  </h3>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {summary.activeDinoStage.name} · {summary.activeDino?.xp ?? 0} Growth XP
                    {summary.activeDinoStage.next
                      ? ` · ${summary.activeDinoStage.toNext} XP to next stage`
                      : " · Max stage"}
                  </p>
                </div>
                <Bar value={summary.activeDinoStage.progress} />
                <div className="pt-1 text-xs text-muted-foreground tabular-nums">
                  Reader Level {summary.readerLevel.level} ({summary.readerLevel.toNext} XP to level{" "}
                  {summary.readerLevel.level + 1})
                </div>
                <Bar value={summary.readerLevel.progress} tone="energy" className="h-2" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl border border-border p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Egg className="h-3.5 w-3.5 text-egg-foreground" aria-hidden /> Dino Eggs
                </div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums">
                  {summary.eggs}
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  {summary.totalEggsEarned} earned lifetime
                </div>
              </div>
              <div className="rounded-2xl border border-border p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Zap className="h-3.5 w-3.5 text-energy-foreground" aria-hidden /> Fossil Energy
                </div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums">
                  {summary.energy}
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  {summary.dinosUnlockedCount}/{summary.totalDinoSpecies} dinos ·{" "}
                  {summary.skinsUnlockedCount}/{summary.totalSkins} skins
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={convertEgg.isPending || summary.eggs < 1}
                onClick={() => convertEgg.mutate(1)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                Convert 1 Egg → +{energyPerEgg} Energy
              </button>
              <button
                type="button"
                disabled={feedDino.isPending || summary.energy < 5}
                onClick={() => feedDino.mutate(5)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-foreground transition hover:border-primary disabled:opacity-40"
              >
                <Zap className="h-3.5 w-3.5 text-energy-foreground" aria-hidden />
                Feed Dino (-5 Energy)
              </button>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Recent reward activity</h3>
            {summary.recentRewards.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Read books and pass chapter quizzes to earn Dino Eggs and Fossil Energy.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border text-xs">
                {summary.recentRewards.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="truncate text-foreground">{tx.reason}</span>
                    <span
                      className={cn(
                        "shrink-0 font-bold tabular-nums",
                        tx.amount > 0 ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {tx.amount > 0 ? "+" : ""}
                      {tx.amount} {tx.currency}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Optional Reading Challenges & Milestone Badges */}
      <section
        aria-label="Active reading challenges and badges"
        className="grid gap-6 lg:grid-cols-2"
      >
        <Card className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Award className="h-5 w-5 text-primary" aria-hidden />
                Active reading challenges
              </h2>
              <p className="text-xs text-muted-foreground">
                Optional goals you chose to join — go at your own pace.
              </p>
            </div>
            <Link
              to="/achievements"
              className="shrink-0 text-xs font-bold text-primary hover:underline"
            >
              Choose challenges →
            </Link>
          </div>

          {readingChallenges.joinedChallenges.length === 0 ? (
            <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
              You haven’t joined any weekly or monthly challenges yet.{" "}
              <Link to="/achievements" className="font-bold text-primary hover:underline">
                Browse optional challenges
              </Link>{" "}
              like exploring a new genre, reading stories from different countries, or collecting
              new words.
            </div>
          ) : (
            <ul className="space-y-3">
              {readingChallenges.joinedChallenges.slice(0, 4).map((ch) => (
                <li key={ch.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ChallengeCategoryIcon category={ch.category} className="p-2" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{ch.title}</div>
                        <div className="text-[11px] text-muted-foreground capitalize">
                          {ch.period} · {ch.daysLeft}d left
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-primary tabular-nums">
                      {ch.completed ? "Done!" : `${ch.current}/${ch.target} ${ch.unitLabel}`}
                    </span>
                  </div>
                  <Bar value={ch.percent} className="h-2" />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Trophy className="h-5 w-5 text-egg-foreground" aria-hidden />
                Milestone badges ({readingChallenges.earnedBadges.length}/
                {readingChallenges.badges.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Celebrations for variety, curiosity, and understanding.
              </p>
            </div>
            <Link
              to="/achievements"
              className="shrink-0 text-xs font-bold text-primary hover:underline"
            >
              View all →
            </Link>
          </div>

          {readingChallenges.earnedBadges.length === 0 ? (
            <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
              No milestone badges yet — save a few new words, explore a genre, or ask Lex about a
              chapter to earn your first!
            </div>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {readingChallenges.earnedBadges.slice(0, 4).map((badge) => (
                <li key={badge.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ChallengeCategoryIcon category={badge.category} className="rounded-full p-2" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{badge.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {badge.description}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {badge.earnedAt ? new Date(badge.earnedAt).toLocaleDateString() : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {/* Tabbed Deep-Dive: Quiz Results & Vocabulary vs Achievements */}
      <section aria-label="Detailed learning progress" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Progress breakdown tabs"
            className="inline-flex items-center gap-1 rounded-2xl bg-muted/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === "learning"}
              onClick={() => setDetailTab("learning")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-4 py-1.5 text-xs font-bold transition",
                detailTab === "learning"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Quizzes & Vocabulary
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === "achievements"}
              onClick={() => setDetailTab("achievements")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-4 py-1.5 text-xs font-bold transition",
                detailTab === "achievements"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Achievements & Milestones ({summary.achievementsUnlocked}/{summary.achievementsTotal})
            </button>
          </div>
          <Link to="/achievements" className="text-xs font-bold text-primary hover:underline">
            All achievements →
          </Link>
        </div>

        {detailTab === "learning" ? (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Quiz Results */}
            <Card className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <Award className="h-5 w-5 text-primary" aria-hidden />
                  Quiz results ({summary.recentQuizzes.length})
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {summary.quizAttemptsTotal} total{" "}
                  {summary.quizAttemptsTotal === 1 ? "attempt" : "attempts"}
                </span>
              </div>
              {summary.recentQuizzes.length === 0 ? (
                <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
                  No quizzes completed yet. Open any book and tap <strong>Chapter quiz</strong> to
                  earn Fossil Energy and Dino Eggs.
                </div>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {summary.recentQuizzes.slice(0, 8).map((q) => {
                    const pct = q.total > 0 ? Math.round((q.bestScore / q.total) * 100) : 0;
                    return (
                      <li key={q.key} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <Link
                            to="/read/$id"
                            params={{ id: String(q.bookId) }}
                            className="block truncate font-semibold hover:text-primary hover:underline"
                          >
                            {q.chapterTitle}
                          </Link>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {q.bookTitle ? `${q.bookTitle} · ` : `Book #${q.bookId} · `}
                            {q.passed ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-primary">
                                <CheckCircle2 className="h-3 w-3" aria-hidden /> Passed
                              </span>
                            ) : (
                              <span>Needs review</span>
                            )}
                            {q.energyEarned > 0 ? ` · +${q.energyEarned} energy` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <div className="font-bold">
                            {q.bestScore}/{q.total} ({pct}%)
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(q.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Vocabulary Learned */}
            <Card className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <BookMarked className="h-5 w-5 text-primary" aria-hidden />
                  Vocabulary learned ({summary.vocabCount})
                </h3>
                <Link to="/lex" className="text-xs font-bold text-primary hover:underline">
                  Open notebook →
                </Link>
              </div>
              {summary.recentVocab.length === 0 ? (
                <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
                  No words saved yet. Tap any unfamiliar word while reading or search in{" "}
                  <Link to="/lex" className="font-bold text-primary hover:underline">
                    Ask Lex
                  </Link>{" "}
                  to build your personal word bank.
                </div>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {summary.recentVocab.slice(0, 8).map((v) => (
                    <li key={v.id} className="py-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display font-bold">
                          {v.word}{" "}
                          {v.pos && (
                            <span className="font-sans text-xs font-normal italic text-muted-foreground">
                              {v.pos}
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {new Date(v.savedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {v.definition}
                      </p>
                      {v.bookTitle && v.bookId && (
                        <Link
                          to="/book/$id"
                          params={{ id: String(v.bookId) }}
                          className="mt-1 inline-block text-xs font-semibold text-primary hover:underline"
                        >
                          From {v.bookTitle}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Next Milestones */}
            <Card className="space-y-3">
              <h3 className="flex items-center gap-2 text-lg font-semibold">
                <Lock className="h-5 w-5 text-muted-foreground" aria-hidden />
                Next milestones
              </h3>
              {summary.nextMilestones.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You unlocked every available achievement badge! 🎉
                </p>
              ) : (
                <ul className="space-y-3">
                  {summary.nextMilestones.map((m) => (
                    <li key={m.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <div className="font-semibold">{m.name}</div>
                          <p className="text-xs text-muted-foreground">{m.description}</p>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-primary tabular-nums">
                          {m.current}/{m.threshold} · +{m.rewardEggs} eggs
                        </span>
                      </div>
                      <Bar value={m.percent} className="h-2" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Unlocked Achievements */}
            <Card className="space-y-3">
              <h3 className="flex items-center gap-2 text-lg font-semibold">
                <Trophy className="h-5 w-5 text-egg-foreground" aria-hidden />
                Unlocked badges ({summary.achievementsUnlocked})
              </h3>
              <ul className="divide-y divide-border text-sm">
                {summary.milestones
                  .filter((m) => m.earnedAt)
                  .slice(0, 6)
                  .map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <div className="font-semibold">{m.name}</div>
                        <div className="text-xs text-muted-foreground">{m.description}</div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {m.earnedAt ? new Date(m.earnedAt).toLocaleDateString() : ""}
                      </span>
                    </li>
                  ))}
              </ul>
            </Card>
          </div>
        )}
      </section>

      {/* Recently Opened Books Shelf */}
      <section aria-label="Recently opened books">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold">Recently opened</h2>
          <Link to="/shelf" className="text-sm font-bold text-primary hover:underline">
            View all in My Library →
          </Link>
        </div>
        {progress?.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            {progress.slice(0, 6).map((b) => (
              <BookCard
                key={b.book_id}
                id={b.book_id}
                title={b.title}
                authors={b.authors ?? ""}
                cover={b.cover_url}
                progress={Number(b.percent)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Your trail starts here"
            body="Open any book in the library to begin."
            action={
              <Link
                to="/explore"
                className="rounded-full bg-primary px-5 py-2 font-bold text-primary-foreground"
              >
                Explore books
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
