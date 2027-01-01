import { Link } from "@tanstack/react-router";
import {
  Award,
  BookMarked,
  BookOpenCheck,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Globe,
  Lock,
  MessageSquareHeart,
  Plus,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Bar, Card } from "@/components/brand";
import { Button } from "@/components/ui/button";
import type {
  ChallengeCategory,
  ChallengePeriod,
  ComputedBadge,
  ComputedChallenge,
} from "@/lib/reading-challenges";
import { cn } from "@/lib/utils";

const CATEGORY_META: Record<ChallengeCategory, { icon: LucideIcon; label: string; tint: string }> =
  {
    genre: {
      icon: Compass,
      label: "New Genre",
      tint: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    },
    world: {
      icon: Globe,
      label: "World Stories",
      tint: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    },
    story: {
      icon: BookOpenCheck,
      label: "Story Progress",
      tint: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    },
    vocabulary: {
      icon: BookMarked,
      label: "Vocabulary",
      tint: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
    },
    comprehension: {
      icon: Sparkles,
      label: "Understanding",
      tint: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
    },
    reflection: {
      icon: MessageSquareHeart,
      label: "Reflection & Lex",
      tint: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300",
    },
  };

export function ChallengeCategoryIcon({
  category,
  className,
}: {
  category: ChallengeCategory;
  className?: string;
}) {
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-2xl p-2.5",
        meta.tint,
        className,
      )}
      aria-hidden
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}

export function ChallengesSection({
  weeklyChallenges,
  monthlyChallenges,
  weekDaysLeft,
  monthDaysLeft,
  onToggleJoin,
}: {
  weeklyChallenges: ComputedChallenge[];
  monthlyChallenges: ComputedChallenge[];
  weekDaysLeft: number;
  monthDaysLeft: number;
  onToggleJoin: (challengeId: string, period: ChallengePeriod) => void;
}) {
  const [period, setPeriod] = useState<ChallengePeriod>("weekly");
  const list = period === "weekly" ? weeklyChallenges : monthlyChallenges;
  const joinedCount = list.filter((c) => c.joined).length;
  const daysLeft = period === "weekly" ? weekDaysLeft : monthDaysLeft;

  return (
    <section aria-label="Optional reading challenges" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Optional Reading Challenges</h2>
          <p className="text-sm text-muted-foreground">
            Pick only the goals that sound fun — there’s never any timer or pressure to rush.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Challenge period"
            className="inline-flex items-center gap-1 rounded-2xl bg-muted/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={period === "weekly"}
              onClick={() => setPeriod("weekly")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-4 py-1.5 text-xs font-bold transition",
                period === "weekly"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Weekly ({weeklyChallenges.filter((c) => c.joined).length} joined)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={period === "monthly"}
              onClick={() => setPeriod("monthly")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-4 py-1.5 text-xs font-bold transition",
                period === "monthly"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Monthly ({monthlyChallenges.filter((c) => c.joined).length} joined)
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" aria-hidden />
          {daysLeft} {daysLeft === 1 ? "day" : "days"} left this{" "}
          {period === "weekly" ? "week" : "month"}
        </span>
        <span className="tabular-nums">
          {joinedCount === 0
            ? "Choose any challenge below to track it on your dashboard"
            : `${joinedCount} active ${period} ${joinedCount === 1 ? "challenge" : "challenges"}`}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {list.map((challenge) => {
          const meta = CATEGORY_META[challenge.category];
          return (
            <Card
              key={challenge.id}
              className={cn(
                "flex flex-col gap-4 transition",
                challenge.completed
                  ? "border-primary/70 bg-primary/5"
                  : challenge.joined
                    ? "border-primary/40"
                    : "border-border",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ChallengeCategoryIcon category={challenge.category} />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      {meta.label} · {challenge.period}
                    </div>
                    <h3 className="text-lg font-semibold leading-snug">{challenge.title}</h3>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={challenge.joined ? "secondary" : "outline"}
                  onClick={() => onToggleJoin(challenge.id, challenge.period)}
                  aria-pressed={challenge.joined}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full text-xs font-bold",
                    challenge.joined &&
                      !challenge.completed &&
                      "border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20",
                  )}
                >
                  {challenge.completed ? (
                    <>
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Done
                    </>
                  ) : challenge.joined ? (
                    <>
                      <Check className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Joined
                    </>
                  ) : (
                    <>
                      <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Join
                    </>
                  )}
                </Button>
              </div>

              <div className="space-y-1">
                <p className="text-sm text-foreground">{challenge.description}</p>
                <p className="text-xs italic text-muted-foreground">{challenge.paceNote}</p>
              </div>

              <div className="mt-auto space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground tabular-nums">
                    {challenge.current} / {challenge.target} {challenge.unitLabel}
                  </span>
                  <span className="font-bold text-primary tabular-nums">{challenge.percent}%</span>
                </div>
                <Bar value={challenge.percent} className="h-2.5" />

                {challenge.matchedItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {challenge.matchedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Award className="h-3.5 w-3.5 text-egg-foreground" aria-hidden />
                    Badge: <strong className="text-foreground">{challenge.badgeName}</strong>
                  </span>
                  <Link to={challenge.href} className="font-bold text-primary hover:underline">
                    {challenge.ctaLabel} →
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export function MilestoneBadgesSection({ badges }: { badges: ComputedBadge[] }) {
  const [filter, setFilter] = useState<"all" | "earned" | "locked">("all");
  const earnedCount = badges.filter((b) => b.earned).length;
  const visible = badges.filter((b) => {
    if (filter === "earned") return b.earned;
    if (filter === "locked") return !b.earned;
    return true;
  });

  return (
    <section aria-label="Reading milestone badges" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Milestone Badges</h2>
          <p className="text-sm text-muted-foreground">
            {earnedCount} of {badges.length} earned — kept permanently even when a new week or month
            begins.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter milestone badges"
          className="inline-flex items-center gap-1 rounded-2xl bg-muted/60 p-1"
        >
          {(
            [
              { id: "all", label: `All (${badges.length})` },
              { id: "earned", label: `Earned (${earnedCount})` },
              { id: "locked", label: `To earn (${badges.length - earnedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-bold transition",
                filter === tab.id
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <Card className="text-sm text-muted-foreground">
          {filter === "earned"
            ? "No milestone badges unlocked yet — finish a chapter, save a few words, or join a challenge to earn your first!"
            : "You unlocked every milestone badge! Enjoy your next story at your own pace."}
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((badge) => {
            const meta = CATEGORY_META[badge.category];
            const Icon = badge.earned ? meta.icon : Lock;
            return (
              <Card
                key={badge.id}
                className={cn(
                  "flex items-start gap-3 transition",
                  badge.earned ? "border-primary/60" : "opacity-75",
                )}
              >
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center justify-center rounded-full p-3",
                    badge.earned ? meta.tint : "bg-muted text-muted-foreground",
                  )}
                  aria-hidden
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate font-semibold">{badge.name}</h3>
                    {badge.earned && (
                      <Trophy className="h-3.5 w-3.5 shrink-0 text-egg-foreground" aria-hidden />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {badge.earned ? badge.description : badge.hint}
                  </p>
                  <p className="text-[11px] font-semibold text-primary">
                    {badge.earned && badge.earnedAt
                      ? `Earned ${new Date(badge.earnedAt).toLocaleDateString()}`
                      : meta.label}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
