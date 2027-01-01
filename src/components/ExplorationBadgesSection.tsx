import { Award, CheckCircle2, Lock } from "lucide-react";
import { Bar, Card } from "@/components/brand";
import type { ExplorationBadgeStatus } from "@/lib/prehistoric-progression";
import { cn } from "@/lib/utils";

/**
 * Displays optional badges for completing prehistoric maps or discovering
 * scientific creature groups. Reused in both CollectionJournal and Achievements.
 */
export function ExplorationBadgesSection({
  badges,
  title = "Optional explorer badges",
  subtitle = "Earned at your own pace by discovering creatures across the prehistoric maps.",
  action,
}: {
  badges: ExplorationBadgeStatus[];
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <section aria-label={title} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">{title}</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {earnedCount} of {badges.length} earned · {subtitle}
          </p>
        </div>
        {action}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {badges.map((badge) => (
          <Card
            key={badge.id}
            className={cn(
              "flex h-full flex-col gap-3",
              badge.earned ? "border-primary" : "border-dashed opacity-85",
            )}
          >
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                  badge.earned ? "bg-egg text-egg-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {badge.earned ? (
                  <Award className="h-5 w-5" aria-hidden />
                ) : (
                  <Lock className="h-4 w-4" aria-hidden />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-muted-foreground">{badge.category}</p>
                <h3 className="font-display text-base font-bold leading-snug text-foreground">
                  {badge.name}
                </h3>
              </div>
            </div>

            <p className="flex-1 text-xs leading-relaxed text-muted-foreground">
              {badge.description}
            </p>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                {badge.earned ? (
                  <span className="inline-flex items-center gap-1 text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>Earned · +{badge.rewardEggs} eggs</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {badge.progress} of {badge.requiredCount} found
                  </span>
                )}
                <span className="text-muted-foreground">{badge.percent}%</span>
              </div>
              <Bar
                value={badge.percent}
                className="h-2"
                tone={badge.earned ? "primary" : "energy"}
              />
              {!badge.earned && (
                <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  Optional bonus: +{badge.rewardEggs} Dino Eggs
                </p>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
