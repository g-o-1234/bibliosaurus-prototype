import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Compass, Globe, Lock, Trophy } from "lucide-react";
import { Card, LexSays, PageHeader } from "@/components/brand";
import { ChallengesSection, MilestoneBadgesSection } from "@/components/ChallengesPanel";
import { ExplorationBadgesSection } from "@/components/ExplorationBadgesSection";
import { useReadingChallenges } from "@/hooks/use-challenges";
import { useAchievements, useUserAchievements } from "@/hooks/use-data";
import { usePrehistoricExploration } from "@/hooks/use-prehistoric-exploration";
import { evaluateExplorationBadges } from "@/lib/prehistoric-progression";

export const Route = createFileRoute("/_authenticated/achievements")({
  head: () => ({
    meta: [
      { title: "Challenges & Achievements — Bibliosaurus" },
      { property: "og:title", content: "Challenges & Achievements — Bibliosaurus" },
      {
        name: "description",
        content:
          "Optional weekly and monthly reading challenges, milestone badges, and reading achievements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content:
          "Optional weekly and monthly reading challenges, milestone badges, and reading achievements.",
      },
    ],
  }),
  component: Achievements,
});

function Achievements() {
  const { data: all } = useAchievements();
  const { data: mine } = useUserAchievements();
  const challenges = useReadingChallenges();
  const { discoveredIds } = usePrehistoricExploration();
  const explorationBadges = evaluateExplorationBadges(discoveredIds);
  const got = new Map(mine?.map((m) => [m.achievement_id, m.earned_at]));

  const lexMessage =
    challenges.earnedBadges.length > 0 && challenges.joinedChallenges.length > 0
      ? `You’ve unlocked ${challenges.earnedBadges.length} milestone ${challenges.earnedBadges.length === 1 ? "badge" : "badges"} and joined ${challenges.joinedChallenges.length} optional ${challenges.joinedChallenges.length === 1 ? "challenge" : "challenges"}. Enjoy every chapter at your own pace!`
      : challenges.joinedChallenges.length > 0
        ? `Nice pick! Take your time with your active challenges — curiosity and understanding matter way more than reading fast.`
        : `Reading challenges are completely optional! Pick a genre to taste, a country to visit through stories, or a few new words to collect whenever it sounds fun.`;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Challenges & Achievements"
        subtitle={`${challenges.earnedBadges.length} milestone badges · ${challenges.joinedChallenges.length} active challenges · ${got.size} of ${all?.length ?? 0} library awards`}
      />

      <LexSays>{lexMessage}</LexSays>

      {/* Compact Explorer Highlights */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 py-4">
          <span className="rounded-2xl bg-emerald-100 p-2.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Globe className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <div className="text-xl font-bold tabular-nums">
              {challenges.countriesDiscovered.length}
            </div>
            <div className="text-xs text-muted-foreground">
              {challenges.countriesDiscovered.length === 1
                ? "Country discovered"
                : "Countries discovered"}
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 py-4">
          <span className="rounded-2xl bg-amber-100 p-2.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <Compass className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <div className="text-xl font-bold tabular-nums">{challenges.genresExplored.length}</div>
            <div className="text-xs text-muted-foreground">
              {challenges.genresExplored.length === 1 ? "Genre explored" : "Genres explored"}
            </div>
          </div>
        </Card>

        <Card className="flex items-center gap-3 py-4">
          <span className="rounded-2xl bg-egg p-2.5 text-egg-foreground">
            <Trophy className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <div className="text-xl font-bold tabular-nums">
              {challenges.earnedBadges.length}/{challenges.badges.length}
            </div>
            <div className="text-xs text-muted-foreground">Milestone badges earned</div>
          </div>
        </Card>
      </div>

      {/* Optional Weekly & Monthly Reading Challenges */}
      <ChallengesSection
        weeklyChallenges={challenges.weeklyChallenges}
        monthlyChallenges={challenges.monthlyChallenges}
        weekDaysLeft={challenges.weekDaysLeft}
        monthDaysLeft={challenges.monthDaysLeft}
        onToggleJoin={challenges.toggleJoin}
      />

      {/* Permanent Milestone Badges */}
      <MilestoneBadgesSection badges={challenges.badges} />

      {/* Existing Library Achievements (preserved intact) */}
      <section aria-label="Library achievements" className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold">Library Achievements</h2>
          <p className="text-sm text-muted-foreground">
            {got.size} of {all?.length ?? 0} earned from your reading library
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {all?.map((a) => {
            const e = got.get(a.id);
            return (
              <Card key={a.id} className={e ? "border-primary" : "opacity-70"}>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full p-3 ${e ? "bg-egg text-egg-foreground" : "bg-muted text-muted-foreground"}`}
                  >
                    {e ? <Trophy /> : <Lock />}
                  </span>
                  <div>
                    <h3 className="font-semibold">{a.name}</h3>
                    <p className="text-sm text-muted-foreground">{a.description}</p>
                    <p className="text-xs">
                      {e
                        ? `Earned ${new Date(e).toLocaleDateString()}`
                        : `Reward: ${a.reward_eggs} eggs`}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
      {/* Optional Prehistoric Map Explorer Badges */}
      <ExplorationBadgesSection
        badges={explorationBadges}
        title="Prehistoric Explorer Badges"
        subtitle="Optional bonuses for exploring prehistoric maps and creature groups."
        action={
          <Link
            to="/world"
            search={{ view: "journal" }}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-primary hover:underline"
          >
            <span>Open Collection Journal</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        }
      />
    </div>
  );
}
