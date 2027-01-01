import { useState } from "react";
import { CheckCircle2, Compass, HelpCircle } from "lucide-react";
import { Bar } from "@/components/brand";
import type {
  ClueActivity,
  LandmarkActivity,
  MapDiscoveryActivity,
} from "@/lib/prehistoric-exploration";
import type { PrehistoricMapTheme } from "@/lib/prehistoric-maps";
import { cn } from "@/lib/utils";

function ClueActivityCard({
  activity,
  completed,
  theme,
  onComplete,
}: {
  activity: ClueActivity;
  completed: boolean;
  theme: PrehistoricMapTheme;
  onComplete: (activityId: string) => void;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const answeredCorrectly = completed || selectedIdx === activity.correctIndex;
  const answeredWrong = !completed && selectedIdx !== null && selectedIdx !== activity.correctIndex;

  const choose = (index: number) => {
    setSelectedIdx(index);
    if (index === activity.correctIndex && !completed) {
      onComplete(activity.id);
    }
  };

  return (
    <div
      className="flex flex-col justify-between gap-4 border-t pt-4 sm:pt-5"
      style={{ borderColor: theme.border }}
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold" style={{ color: theme.mutedInk }}>
            Optional clue · No rush
          </p>
          {answeredCorrectly && (
            <span
              className="inline-flex items-center gap-1 text-xs font-bold"
              style={{ color: theme.accent }}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>Completed</span>
            </span>
          )}
        </div>
        <h3 className="font-display text-lg font-bold" style={{ color: theme.ink }}>
          {activity.title}
        </h3>
        <p className="text-sm leading-relaxed" style={{ color: theme.mutedInk }}>
          {activity.prompt}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {activity.options.map((option, idx) => {
          const isChosen = selectedIdx === idx;
          const isCorrectChoice = answeredCorrectly && idx === activity.correctIndex;
          return (
            <button
              key={option}
              type="button"
              onClick={() => choose(idx)}
              className={cn(
                "min-h-[40px] rounded-full border px-4 py-1.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                isCorrectChoice ? "shadow-sm" : "hover:opacity-85",
              )}
              style={
                isCorrectChoice
                  ? {
                      backgroundColor: theme.accent,
                      borderColor: theme.accent,
                      color: theme.accentInk,
                    }
                  : isChosen
                    ? {
                        backgroundColor: "rgba(0,0,0,0.08)",
                        borderColor: theme.ink,
                        color: theme.ink,
                      }
                    : {
                        backgroundColor: "transparent",
                        borderColor: theme.border,
                        color: theme.ink,
                      }
              }
            >
              {option}
            </button>
          );
        })}
      </div>

      {answeredCorrectly && (
        <p className="text-sm leading-relaxed" style={{ color: theme.ink }}>
          {activity.explanation}
        </p>
      )}
      {answeredWrong && (
        <p className="text-sm" style={{ color: theme.mutedInk }}>
          Good guess! Try another option whenever you like—no score is lost.
        </p>
      )}
    </div>
  );
}

function LandmarkActivityCard({
  activity,
  visitedCount,
  completed,
  theme,
  onExploreLandmarks,
}: {
  activity: LandmarkActivity;
  visitedCount: number;
  completed: boolean;
  theme: PrehistoricMapTheme;
  onExploreLandmarks: () => void;
}) {
  const shownCount = Math.min(visitedCount, activity.requiredCount);
  const percent = Math.round((shownCount / activity.requiredCount) * 100);

  return (
    <div
      className="flex flex-col justify-between gap-4 border-t pt-4 sm:pt-5"
      style={{ borderColor: theme.border }}
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold" style={{ color: theme.mutedInk }}>
            Optional exploration · Self-paced
          </p>
          {completed ? (
            <span
              className="inline-flex items-center gap-1 text-xs font-bold"
              style={{ color: theme.accent }}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>Completed</span>
            </span>
          ) : (
            <span className="text-xs font-bold tabular-nums" style={{ color: theme.mutedInk }}>
              {shownCount} of {activity.requiredCount} visited
            </span>
          )}
        </div>
        <h3 className="font-display text-lg font-bold" style={{ color: theme.ink }}>
          {activity.title}
        </h3>
        <p className="text-sm leading-relaxed" style={{ color: theme.mutedInk }}>
          {activity.description}
        </p>
      </div>

      <div className="space-y-3">
        <Bar value={percent} className="h-2.5" />
        {!completed && (
          <button
            type="button"
            onClick={onExploreLandmarks}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-bold transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            style={{ borderColor: theme.border, color: theme.ink }}
          >
            <Compass className="h-4 w-4 shrink-0" aria-hidden />
            <span>Explore landmarks</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Calm, unhurried optional discovery activities for a prehistoric map.
 */
export function PrehistoricDiscoveryActivities({
  mapName,
  activities,
  visitedLandmarkCount,
  completedActivityIds,
  theme,
  onCompleteActivity,
  onExploreLandmarks,
}: {
  mapName: string;
  activities: MapDiscoveryActivity[];
  visitedLandmarkCount: number;
  completedActivityIds: Set<string>;
  theme: PrehistoricMapTheme;
  onCompleteActivity: (activityId: string) => void;
  onExploreLandmarks: () => void;
}) {
  if (activities.length === 0) return null;
  const doneCount = activities.filter((a) => completedActivityIds.has(a.id)).length;

  return (
    <section
      aria-label={`Optional discovery activities for ${mapName}`}
      className="space-y-4 rounded-3xl border p-5 sm:p-6"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 shrink-0" style={{ color: theme.accent }} aria-hidden />
            <h2 className="font-display text-xl font-bold" style={{ color: theme.ink }}>
              Optional discovery activities
            </h2>
          </div>
          <p className="text-sm" style={{ color: theme.mutedInk }}>
            Try these whenever you feel curious—each completed activity earns +5 Fossil Energy once.
          </p>
        </div>
        <span className="text-xs font-bold tabular-nums" style={{ color: theme.mutedInk }}>
          {doneCount} of {activities.length} completed
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {activities.map((activity) =>
          activity.kind === "clue" ? (
            <ClueActivityCard
              key={activity.id}
              activity={activity}
              completed={completedActivityIds.has(activity.id)}
              theme={theme}
              onComplete={onCompleteActivity}
            />
          ) : (
            <LandmarkActivityCard
              key={activity.id}
              activity={activity}
              visitedCount={visitedLandmarkCount}
              completed={completedActivityIds.has(activity.id)}
              theme={theme}
              onExploreLandmarks={onExploreLandmarks}
            />
          ),
        )}
      </div>
    </section>
  );
}
