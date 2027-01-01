import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  HelpCircle,
  Lock,
  MapPin,
  Pause,
  PawPrint,
  Play,
  Trophy,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Bar, DinoArt } from "@/components/brand";
import { PrehistoricAtmosphere } from "@/components/PrehistoricAtmosphere";
import {
  DiscoverableCreaturesGrid,
  PrehistoricCreatureDialog,
} from "@/components/PrehistoricCreatureCard";
import { PrehistoricDiscoveryActivities } from "@/components/PrehistoricDiscoveryActivities";
import { usePrehistoricExploration } from "@/hooks/use-prehistoric-exploration";
import { getCreaturesForMap, type PrehistoricCreature } from "@/lib/prehistoric-creatures";
import { getActivitiesForMap, type MapDiscoveryActivity } from "@/lib/prehistoric-exploration";
import {
  CLASSIC_VALLEY_MAP,
  PREHISTORIC_MAPS,
  type PrehistoricMap,
  type PrehistoricMapId,
} from "@/lib/prehistoric-maps";
import { EXPLORATION_REWARD_AMOUNTS, type MapUnlockStatus } from "@/lib/prehistoric-progression";
import { cn } from "@/lib/utils";

type MapArtworkProps = {
  map: PrehistoricMap;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  decorative?: boolean;
  sizes?: string;
};

/**
 * Displays a prehistoric map's storybook illustration using responsive WebP
 * srcSet assets (mobile 640w / desktop 1280w) inside a themed gradient
 * fallback container so the card stays visually complete if an image fails.
 */
function MapArtwork({
  map,
  className,
  imgClassName,
  priority = false,
  decorative = false,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
}: MapArtworkProps) {
  const [failed, setFailed] = useState(false);
  const hasResponsivePair = map.coverThumb !== map.coverImage;

  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{ background: map.theme.fallbackGradient }}
    >
      {!failed ? (
        <img
          src={hasResponsivePair && !priority ? map.coverThumb : map.coverImage}
          srcSet={hasResponsivePair ? `${map.coverThumb} 640w, ${map.coverImage} 1280w` : undefined}
          sizes={hasResponsivePair ? sizes : undefined}
          alt={decorative ? "" : map.coverAlt}
          loading={priority ? "eager" : "lazy"}
          decoding={priority ? "sync" : "async"}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-6 text-center">
          <span className="font-display text-lg font-bold" style={{ color: map.theme.accentInk }}>
            {map.name}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Compact strip shown at the top of Dinosaur World so students can jump
 * directly to the five prehistoric maps or open the full map-selection screen
 * without disturbing the existing Dinosaur Map layout.
 */
export function PrehistoricWorldStrip({
  onOpenGallery,
  onSelectMap,
  onOpenJournal,
  mapStatuses,
}: {
  onOpenGallery: () => void;
  onSelectMap: (id: PrehistoricMapId) => void;
  onOpenJournal?: () => void;
  mapStatuses?: Record<PrehistoricMapId, MapUnlockStatus> | undefined;
}) {
  const { getMapStats, overallStats } = usePrehistoricExploration();
  const unlockedCount = mapStatuses
    ? PREHISTORIC_MAPS.filter((m) => m.id !== "valley" && mapStatuses[m.id].unlocked).length
    : PREHISTORIC_MAPS.length;

  return (
    <section aria-label="Prehistoric maps" className="space-y-3 border-b border-border/80 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">Prehistoric Maps</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {unlockedCount} of {PREHISTORIC_MAPS.length} maps unlocked ·{" "}
            {overallStats.creaturesFound} of {overallStats.creaturesTotal} creatures discovered (
            {overallStats.creaturesPercent}%)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenJournal && (
            <button
              type="button"
              onClick={onOpenJournal}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-4 py-1.5 text-sm font-bold text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
              <span>Collection journal</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-primary bg-card px-4 py-1.5 text-sm font-bold text-primary transition hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Compass className="h-4 w-4 shrink-0" aria-hidden />
            <span>Browse all maps</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {PREHISTORIC_MAPS.map((map) => {
          const stats = map.id === "valley" ? null : getMapStats(map.id);
          const status = mapStatuses?.[map.id];
          const locked = Boolean(status && !status.unlocked);
          return (
            <button
              key={map.id}
              type="button"
              onClick={() => onSelectMap(map.id)}
              className={cn(
                "group overflow-hidden rounded-2xl border text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                locked && "border-dashed opacity-90",
              )}
              style={{
                backgroundColor: map.theme.surface,
                borderColor: map.theme.border,
              }}
            >
              <div className="relative">
                <MapArtwork
                  map={map}
                  decorative
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 220px"
                  className="aspect-[16/9] w-full"
                  imgClassName={cn(
                    "transition-transform duration-200 group-hover:scale-[1.03]",
                    locked && "opacity-60 grayscale",
                  )}
                />
                {locked && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center bg-black/20"
                  >
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm">
                      <Lock className="h-4 w-4" />
                    </span>
                  </span>
                )}
              </div>
              <div className="space-y-1 px-3 py-2">
                <p
                  className="truncate font-display text-sm font-semibold"
                  style={{ color: map.theme.ink }}
                >
                  {map.name}
                </p>
                {locked && status ? (
                  <p
                    className="truncate text-[11px] font-semibold tabular-nums"
                    style={{ color: map.theme.mutedInk }}
                  >
                    Locked · Achievement or {status.energyRequired} energy
                  </p>
                ) : stats ? (
                  <p
                    className="truncate text-[11px] font-medium tabular-nums"
                    style={{ color: map.theme.mutedInk }}
                  >
                    {stats.creaturesFound}/{stats.creaturesTotal} found · {stats.creaturesPercent}%
                  </p>
                ) : (
                  <p className="truncate text-[11px]" style={{ color: map.theme.mutedInk }}>
                    {map.eraLabel}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Full map-selection screen where students browse the five new prehistoric
 * maps plus a return link to the preserved Dinosaur Valley map.
 */
export function PrehistoricMapGallery({
  onSelectMap,
  onReturnToValley,
  onOpenJournal,
  mapStatuses,
  energyMilestoneTotal,
}: {
  onSelectMap: (id: PrehistoricMapId) => void;
  onReturnToValley: () => void;
  onOpenJournal?: () => void;
  mapStatuses?: Record<PrehistoricMapId, MapUnlockStatus> | undefined;
  energyMilestoneTotal?: number | undefined;
}) {
  const { getMapStats, overallStats } = usePrehistoricExploration();
  const unlockedCount = mapStatuses
    ? PREHISTORIC_MAPS.filter((m) => m.id !== "valley" && mapStatuses[m.id].unlocked).length
    : PREHISTORIC_MAPS.length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <button
            type="button"
            onClick={onReturnToValley}
            className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span>Back to Dinosaur Valley</span>
          </button>
          <h1 className="text-balance font-display text-3xl font-bold text-foreground sm:text-4xl">
            Prehistoric Maps
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">
            Unlock prehistoric worlds naturally through reading achievements and Fossil Energy
            milestones—unlocking never spends your energy.
          </p>
        </div>
        {onOpenJournal ? (
          <button
            type="button"
            onClick={onOpenJournal}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-primary bg-card px-4 py-1.5 text-sm font-bold text-primary transition hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
            <span>Open Collection Journal</span>
          </button>
        ) : (
          <p className="text-sm font-semibold text-muted-foreground tabular-nums">
            5 prehistoric worlds · 1 classic valley
          </p>
        )}
      </div>

      {/* Overall completion tracker */}
      <section
        aria-label="Overall prehistoric map completion"
        className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">
              Your exploration progress
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums sm:text-sm">
              {unlockedCount} of {PREHISTORIC_MAPS.length} maps unlocked ·{" "}
              {overallStats.mapsCompleted} of {overallStats.mapsTotal} maps complete ·{" "}
              {overallStats.landmarksVisited} of {overallStats.landmarksTotal} landmarks visited
              {typeof energyMilestoneTotal === "number"
                ? ` · ${energyMilestoneTotal} Fossil Energy milestone`
                : ""}
            </p>
          </div>
          <p className="text-sm font-bold text-foreground tabular-nums">
            {overallStats.creaturesFound} of {overallStats.creaturesTotal} creatures ·{" "}
            {overallStats.creaturesPercent}%
          </p>
        </div>
        <Bar value={overallStats.creaturesPercent} />
      </section>

      {/* Five new prehistoric worlds + classic Dinosaur Valley */}
      <div
        className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        role="list"
        aria-label="Prehistoric world maps"
      >
        {PREHISTORIC_MAPS.map((map) => {
          const stats = map.id === "valley" ? null : getMapStats(map.id);
          const status = mapStatuses?.[map.id];
          const locked = Boolean(status && !status.unlocked);

          return (
            <article
              key={map.id}
              role="listitem"
              className={cn(
                "flex h-full flex-col overflow-hidden rounded-3xl border transition-transform duration-150 hover:-translate-y-0.5",
                locked && "border-dashed",
              )}
              style={{
                backgroundColor: map.theme.surface,
                borderColor: map.theme.border,
                boxShadow: locked ? undefined : "var(--shadow-soft)",
              }}
            >
              <button
                type="button"
                onClick={() => onSelectMap(map.id)}
                aria-label={locked ? `Preview locked ${map.name} map` : `Open ${map.name} map`}
                className="relative block w-full overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
              >
                <MapArtwork
                  map={map}
                  priority
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
                  className="aspect-[16/9] w-full"
                  imgClassName={cn(
                    "transition-transform duration-200 hover:scale-[1.03]",
                    locked && "opacity-65 grayscale",
                  )}
                />
                {locked && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center bg-black/25"
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-background/95 px-3.5 py-1.5 text-xs font-bold text-foreground shadow-sm">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Locked preview</span>
                    </span>
                  </div>
                )}
              </button>
              <div className="flex flex-1 flex-col p-5">
                <div
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold"
                  style={{ color: map.theme.mutedInk }}
                >
                  <span>{map.eraLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{map.timeSpan}</span>
                </div>
                <h2
                  className="mt-1.5 font-display text-2xl font-bold"
                  style={{ color: map.theme.ink }}
                >
                  {map.name}
                </h2>
                <p
                  className="mt-2 flex-1 text-sm leading-relaxed"
                  style={{ color: map.theme.mutedInk }}
                >
                  {map.shortDescription}
                </p>

                {locked && status ? (
                  <div
                    className="mt-4 space-y-2 border-t pt-3"
                    style={{ borderColor: map.theme.border }}
                  >
                    <p className="text-xs font-bold" style={{ color: map.theme.ink }}>
                      How to unlock (choose either path)
                    </p>
                    <p className="text-xs leading-snug" style={{ color: map.theme.mutedInk }}>
                      {status.achievementName} reading achievement · or {status.energyRequired}{" "}
                      Fossil Energy milestone ({status.energyCurrent}/{status.energyRequired})
                    </p>
                    <Bar value={status.energyPercent} className="h-2" tone="energy" />
                  </div>
                ) : (
                  stats && (
                    <div className="mt-4 space-y-1.5">
                      <div
                        className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums"
                        style={{ color: map.theme.ink }}
                      >
                        <span>
                          {stats.creaturesFound} of {stats.creaturesTotal} discovered
                        </span>
                        <span style={{ color: map.theme.mutedInk }}>{stats.creaturesPercent}%</span>
                      </div>
                      <Bar value={stats.creaturesPercent} className="h-2" />
                    </div>
                  )
                )}

                <div className="mt-4 flex items-center justify-between gap-3 pt-1">
                  <span
                    className="truncate text-xs font-medium"
                    style={{ color: map.theme.mutedInk }}
                  >
                    {locked
                      ? "No energy spent to unlock"
                      : `${getCreaturesForMap(map.id).length} creatures · ${map.landmarks.length} landmarks`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectMap(map.id)}
                    className={cn(
                      "inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      locked && "border bg-transparent",
                    )}
                    style={
                      locked
                        ? { borderColor: map.theme.border, color: map.theme.ink }
                        : { backgroundColor: map.theme.accent, color: map.theme.accentInk }
                    }
                  >
                    <span>{locked ? "See how to unlock" : "Explore"}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {/* Preserved original Dinosaur Map card completes the 2x3 desktop grid cleanly */}
        <article
          role="listitem"
          className="flex h-full flex-col overflow-hidden rounded-3xl border transition-transform duration-150 hover:-translate-y-0.5"
          style={{
            backgroundColor: CLASSIC_VALLEY_MAP.theme.surface,
            borderColor: CLASSIC_VALLEY_MAP.theme.border,
            boxShadow: "var(--shadow-soft)",
          }}
        >
          <button
            type="button"
            onClick={onReturnToValley}
            aria-label="Open Dinosaur Valley classic map"
            className="block w-full overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
          >
            <MapArtwork
              map={CLASSIC_VALLEY_MAP}
              priority
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
              className="aspect-[16/9] w-full"
              imgClassName="transition-transform duration-200 hover:scale-[1.03]"
            />
          </button>
          <div className="flex flex-1 flex-col p-5">
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold"
              style={{ color: CLASSIC_VALLEY_MAP.theme.mutedInk }}
            >
              <span>{CLASSIC_VALLEY_MAP.eraLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{CLASSIC_VALLEY_MAP.timeSpan}</span>
            </div>
            <h2
              className="mt-1.5 font-display text-2xl font-bold"
              style={{ color: CLASSIC_VALLEY_MAP.theme.ink }}
            >
              {CLASSIC_VALLEY_MAP.name}
            </h2>
            <p
              className="mt-2 flex-1 text-sm leading-relaxed"
              style={{ color: CLASSIC_VALLEY_MAP.theme.mutedInk }}
            >
              {CLASSIC_VALLEY_MAP.shortDescription}
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 pt-2">
              <span
                className="truncate text-xs font-medium"
                style={{ color: CLASSIC_VALLEY_MAP.theme.mutedInk }}
              >
                Feed &amp; care habitat
              </span>
              <button
                type="button"
                onClick={onReturnToValley}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                style={{
                  backgroundColor: CLASSIC_VALLEY_MAP.theme.accent,
                  color: CLASSIC_VALLEY_MAP.theme.accentInk,
                }}
              >
                <span>Open home</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}

/**
 * Interactive stage view for one of the five new prehistoric world maps.
 * Includes ambient environmental motion (pauseable & reduced-motion aware),
 * zoomable hotspot inspection, and a structured Environmental Field Guide.
 */
export function PrehistoricMapDetail({
  map,
  dinoSpecies,
  dinoSkin,
  dinoStage,
  dinoScale,
  dinoNickname,
  onSelectMap,
  onOpenGallery,
  onReturnToValley,
  onOpenJournal,
  unlockStatus,
  mapStatuses,
  onCreatureDiscovered,
  onActivityCompleted,
}: {
  map: PrehistoricMap;
  dinoSpecies: string;
  dinoSkin?: string | null | undefined;
  dinoStage: number;
  dinoScale: number;
  dinoNickname?: string | undefined;
  onSelectMap: (id: PrehistoricMapId) => void;
  onOpenGallery: () => void;
  onReturnToValley: () => void;
  onOpenJournal?: () => void;
  unlockStatus?: MapUnlockStatus | undefined;
  mapStatuses?: Record<PrehistoricMapId, MapUnlockStatus> | undefined;
  onCreatureDiscovered?: ((creature: PrehistoricCreature) => void) | undefined;
  onActivityCompleted?: ((activity: MapDiscoveryActivity) => void) | undefined;
}) {
  const {
    discoveredIds,
    visitedLandmarkIds,
    completedActivityIds,
    discoveryDates,
    markCreatureDiscovered,
    markLandmarkVisited,
    markActivityCompleted,
    getMapStats,
  } = usePrehistoricExploration();

  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>(map.landmarks[0]!.id);
  const [stageLayer, setStageLayer] = useState<"creatures" | "landmarks">("creatures");
  const [selectedCreature, setSelectedCreature] = useState<PrehistoricCreature | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);

  const creatures = getCreaturesForMap(map.id);
  const activities = getActivitiesForMap(map.id);
  const mapStats = map.id === "valley" ? null : getMapStats(map.id);

  useEffect(() => {
    setSelectedLandmarkId(map.landmarks[0]!.id);
    setSelectedCreature(null);
    setZoomed(false);
  }, [map.id, map.landmarks]);

  const openCreature = useCallback(
    (creature: PrehistoricCreature) => {
      setSelectedCreature(creature);
      const isNew = markCreatureDiscovered(creature.id);
      if (isNew) {
        onCreatureDiscovered?.(creature);
      }
    },
    [markCreatureDiscovered, onCreatureDiscovered],
  );

  const handleCompleteActivity = useCallback(
    (activityId: string) => {
      const wasDone = completedActivityIds.has(activityId);
      markActivityCompleted(activityId);
      if (!wasDone) {
        const act = activities.find((a) => a.id === activityId);
        if (act) onActivityCompleted?.(act);
      }
    },
    [completedActivityIds, markActivityCompleted, activities, onActivityCompleted],
  );

  const inspectLandmark = useCallback(
    (landmarkId: string) => {
      const beforeDone = new Set(completedActivityIds);
      setSelectedLandmarkId(landmarkId);
      markLandmarkVisited(landmarkId, map.id);
      const visitedAfter = new Set(visitedLandmarkIds);
      visitedAfter.add(landmarkId);
      const mapVisitedCount = map.landmarks.filter((lm) => visitedAfter.has(lm.id)).length;
      for (const act of activities) {
        if (
          act.kind === "landmarks" &&
          mapVisitedCount >= act.requiredCount &&
          !beforeDone.has(act.id)
        ) {
          onActivityCompleted?.(act);
        }
      }
    },
    [
      completedActivityIds,
      visitedLandmarkIds,
      markLandmarkVisited,
      map.id,
      map.landmarks,
      activities,
      onActivityCompleted,
    ],
  );

  const activeIndex = Math.max(
    0,
    map.landmarks.findIndex((lm) => lm.id === selectedLandmarkId),
  );
  const activeLandmark = map.landmarks[activeIndex] ?? map.landmarks[0]!;

  const currentIdx = PREHISTORIC_MAPS.findIndex((m) => m.id === map.id);
  const prevMap =
    PREHISTORIC_MAPS[(currentIdx - 1 + PREHISTORIC_MAPS.length) % PREHISTORIC_MAPS.length]!;
  const nextMap = PREHISTORIC_MAPS[(currentIdx + 1) % PREHISTORIC_MAPS.length]!;

  const handleHotspotTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = map.landmarks[(activeIndex + 1) % map.landmarks.length]!;
      inspectLandmark(next.id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = map.landmarks[(activeIndex - 1 + map.landmarks.length) % map.landmarks.length]!;
      inspectLandmark(prev.id);
    }
  };

  // Dedicated calm preview view when a map has not been unlocked yet
  if (unlockStatus && !unlockStatus.unlocked) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap text-sm font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span>Back to all maps</span>
          </button>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <button
            type="button"
            onClick={onReturnToValley}
            className="min-h-[40px] whitespace-nowrap text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline"
          >
            Dinosaur Valley
          </button>
        </div>

        <section
          aria-label={`${map.name} locked preview`}
          className="overflow-hidden rounded-3xl border border-dashed"
          style={{
            backgroundColor: map.theme.surface,
            borderColor: map.theme.border,
          }}
        >
          <div className="relative h-64 w-full sm:h-80">
            <MapArtwork
              map={map}
              priority
              sizes="(max-width: 1024px) 100vw, 1100px"
              className="h-full w-full"
              imgClassName="opacity-65 grayscale"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-transparent"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md">
                <Lock className="h-6 w-6" aria-hidden />
              </span>
              <p className="mt-3 text-xs font-semibold tracking-wide text-white/90">
                {map.eraLabel} · {map.timeSpan}
              </p>
              <h1 className="mt-1 text-balance font-display text-3xl font-bold sm:text-4xl">
                {map.name}
              </h1>
              <p className="mt-2 max-w-xl text-sm text-white/90 sm:text-base">
                {map.shortDescription}
              </p>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold" style={{ color: map.theme.ink }}>
                How to unlock {map.name}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: map.theme.mutedInk }}>
                Reach either milestone below at your own pace. Unlocking a map is free—no Fossil
                Energy or Dino Eggs are ever spent.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2 border-t pt-4" style={{ borderColor: map.theme.border }}>
                <div
                  className="flex items-center gap-2 text-xs font-bold"
                  style={{ color: map.theme.ink }}
                >
                  <Trophy
                    className="h-4 w-4 shrink-0"
                    style={{ color: map.theme.accent }}
                    aria-hidden
                  />
                  <span>Option 1 · Reading achievement</span>
                </div>
                <p className="font-display text-lg font-bold" style={{ color: map.theme.ink }}>
                  {unlockStatus.achievementName}
                </p>
                <p className="text-sm" style={{ color: map.theme.mutedInk }}>
                  {unlockStatus.achievementDescription}
                </p>
                <p className="text-xs font-semibold" style={{ color: map.theme.mutedInk }}>
                  Status: {unlockStatus.achievementEarned ? "Earned" : "Not yet earned"}
                </p>
              </div>

              <div className="space-y-2.5 border-t pt-4" style={{ borderColor: map.theme.border }}>
                <div
                  className="flex items-center gap-2 text-xs font-bold"
                  style={{ color: map.theme.ink }}
                >
                  <Zap
                    className="h-4 w-4 shrink-0"
                    style={{ color: map.theme.accent }}
                    aria-hidden
                  />
                  <span>Option 2 · Fossil Energy milestone</span>
                </div>
                <p
                  className="font-display text-lg font-bold tabular-nums"
                  style={{ color: map.theme.ink }}
                >
                  {unlockStatus.energyCurrent} of {unlockStatus.energyRequired} Fossil Energy
                </p>
                <Bar value={unlockStatus.energyPercent} tone="energy" className="h-2.5" />
                <p className="text-xs" style={{ color: map.theme.mutedInk }}>
                  {unlockStatus.energyPercent}% toward milestone · Feeding your dinosaur never
                  lowers this count.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs font-medium" style={{ color: map.theme.mutedInk }}>
                Take your time reading books you enjoy—this world will stay ready whenever you reach
                either goal.
              </p>
              <button
                type="button"
                onClick={onOpenGallery}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 text-sm font-bold transition hover:opacity-90"
                style={{ backgroundColor: map.theme.accent, color: map.theme.accentInk }}
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                <span>Explore unlocked maps</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Navigation header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap text-sm font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span>All maps</span>
          </button>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <button
            type="button"
            onClick={onReturnToValley}
            className="min-h-[40px] whitespace-nowrap text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Dinosaur Valley
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectMap(prevMap.id)}
            aria-label={`Previous map: ${prevMap.name}`}
            className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="hidden sm:inline">{prevMap.name}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectMap(nextMap.id)}
            aria-label={`Next map: ${nextMap.name}`}
            className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="hidden sm:inline">{nextMap.name}</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </button>
        </div>
      </div>

      {/* Distinctive World Header & Stage Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div
            className="flex flex-wrap items-center gap-x-2 text-xs font-semibold sm:text-sm"
            style={{ color: map.theme.mutedInk }}
          >
            <span>{map.eraLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{map.timeSpan}</span>
            <span aria-hidden="true">·</span>
            <span>{map.climateNote}</span>
          </div>
          <h1
            className="text-balance font-display text-3xl font-bold sm:text-4xl"
            style={{ color: map.theme.ink }}
          >
            {map.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {creatures.length > 0 && (
            <div
              role="group"
              aria-label="Map layer"
              className="inline-flex rounded-full border p-0.5"
              style={{
                backgroundColor: map.theme.surface,
                borderColor: map.theme.border,
              }}
            >
              <button
                type="button"
                aria-pressed={stageLayer === "creatures"}
                onClick={() => {
                  setStageLayer("creatures");
                  setZoomed(false);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                style={
                  stageLayer === "creatures"
                    ? { backgroundColor: map.theme.accent, color: map.theme.accentInk }
                    : { color: map.theme.ink }
                }
              >
                <PawPrint className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Creatures ({creatures.length})</span>
              </button>
              <button
                type="button"
                aria-pressed={stageLayer === "landmarks"}
                onClick={() => setStageLayer("landmarks")}
                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                style={
                  stageLayer === "landmarks"
                    ? { backgroundColor: map.theme.accent, color: map.theme.accentInk }
                    : { color: map.theme.ink }
                }
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Landmarks ({map.landmarks.length})</span>
              </button>
            </div>
          )}
          <button
            type="button"
            aria-pressed={zoomed}
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            style={{
              backgroundColor: zoomed ? map.theme.accent : map.theme.surface,
              borderColor: zoomed ? map.theme.accent : map.theme.border,
              color: zoomed ? map.theme.accentInk : map.theme.ink,
            }}
          >
            {zoomed ? (
              <>
                <ZoomOut className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Reset view</span>
              </>
            ) : (
              <>
                <ZoomIn className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Zoom to hotspot</span>
              </>
            )}
          </button>
          <button
            type="button"
            aria-pressed={motionPaused}
            onClick={() => setMotionPaused((p) => !p)}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            style={{
              backgroundColor: map.theme.surface,
              borderColor: map.theme.border,
              color: map.theme.ink,
            }}
          >
            {motionPaused ? (
              <>
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Play motion</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Pause motion</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive Landscape Stage */}
      <div
        className="relative overflow-hidden rounded-3xl border"
        style={{
          borderColor: map.theme.border,
          background: map.theme.fallbackGradient,
          boxShadow: "var(--shadow-soft)",
        }}
      >
        <div
          className="relative h-72 w-full sm:h-96 lg:h-[28rem]"
          style={{
            transform: zoomed ? "scale(1.4)" : "scale(1)",
            transformOrigin: `${activeLandmark.x}% ${activeLandmark.y}%`,
            transition: "transform 420ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <MapArtwork
            map={map}
            priority
            sizes="(max-width: 1024px) 100vw, 1100px"
            className="h-full w-full"
          />

          {/* Bespoke ambient environmental overlay */}
          <PrehistoricAtmosphere mapId={map.id} paused={motionPaused} />

          {/* Subtle bottom gradient for crisp foreground depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/35 to-transparent"
          />

          {/* Player's active dinosaur visiting this world */}
          {!zoomed && (
            <DinoArt
              species={dinoSpecies}
              skin={dinoSkin}
              stage={dinoStage}
              scale={dinoScale}
              className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto h-40 w-40 sm:h-56 sm:w-56 lg:h-60 lg:w-60"
            />
          )}

          {/* Interactive creature discovery pins */}
          {!zoomed &&
            stageLayer === "creatures" &&
            creatures.map((creature) => {
              const found = discoveredIds.has(creature.id);
              return (
                <button
                  key={creature.id}
                  type="button"
                  aria-label={`Discover ${creature.name}`}
                  onClick={() => openCreature(creature)}
                  style={{
                    left: `${creature.mapX}%`,
                    top: `${creature.mapY}%`,
                    backgroundColor: map.theme.surface,
                    color: map.theme.ink,
                    borderColor: found ? map.theme.accent : map.theme.border,
                  }}
                  className={cn(
                    "group absolute z-10 inline-flex min-h-[44px] min-w-[44px] -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full border-2 p-1 text-xs font-bold shadow-md transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:pr-3",
                    !found && "border-dashed",
                  )}
                >
                  <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-9 sm:w-9">
                    <img
                      src={creature.illustration}
                      alt=""
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className={cn(
                        "h-full w-full object-cover",
                        !found && "opacity-45 grayscale contrast-90",
                      )}
                    />
                    {!found && (
                      <HelpCircle className="absolute h-4 w-4 text-foreground/85" aria-hidden />
                    )}
                  </span>
                  <span className="hidden sm:inline">{found ? creature.name : "Hidden"}</span>
                  {found && (
                    <CheckCircle2
                      className="hidden h-3.5 w-3.5 shrink-0 sm:inline"
                      style={{ color: map.theme.accent }}
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}

          {/* Interactive environmental hotspot pins */}
          {!zoomed &&
            stageLayer === "landmarks" &&
            map.landmarks.map((landmark) => {
              const active = landmark.id === activeLandmark.id;
              const visited = visitedLandmarkIds.has(landmark.id);
              return (
                <button
                  key={landmark.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Inspect landmark: ${landmark.title}`}
                  onClick={() => inspectLandmark(landmark.id)}
                  style={{
                    left: `${landmark.x}%`,
                    top: `${landmark.y}%`,
                    backgroundColor: active ? map.theme.accent : map.theme.surface,
                    color: active ? map.theme.accentInk : map.theme.ink,
                    borderColor: active
                      ? map.theme.surface
                      : visited
                        ? map.theme.accent
                        : map.theme.border,
                  }}
                  className={cn(
                    "absolute z-10 inline-flex min-h-[40px] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-xs font-bold shadow-md transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                    active ? "scale-105" : "hover:scale-105",
                  )}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="hidden md:inline">{landmark.title}</span>
                  {visited && !active && (
                    <CheckCircle2
                      className="hidden h-3.5 w-3.5 shrink-0 md:inline"
                      style={{ color: map.theme.accent }}
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Map completion progress bar */}
      {mapStats && (
        <section
          aria-label={`${map.name} exploration progress`}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-4 py-3.5 sm:px-5"
          style={{
            backgroundColor: map.theme.surface,
            borderColor: map.theme.border,
          }}
        >
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <div
              className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums"
              style={{ color: map.theme.ink }}
            >
              <span>
                {mapStats.creaturesFound} of {mapStats.creaturesTotal} creatures ·{" "}
                {mapStats.creaturesPercent}% complete
              </span>
              <span className="font-medium" style={{ color: map.theme.mutedInk }}>
                {mapStats.landmarksVisited} of {mapStats.landmarksTotal} landmarks ·{" "}
                {mapStats.activitiesDone} of {mapStats.activitiesTotal} activities · +
                {EXPLORATION_REWARD_AMOUNTS.creatureDiscoveryEnergy} energy per creature
              </span>
            </div>
            <Bar value={mapStats.creaturesPercent} className="h-2.5" />
          </div>
          {onOpenJournal && (
            <button
              type="button"
              onClick={onOpenJournal}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              style={{ borderColor: map.theme.border, color: map.theme.ink }}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>Collection journal</span>
            </button>
          )}
        </section>
      )}

      {/* Discoverable creatures field-guide grid */}
      <DiscoverableCreaturesGrid
        creatures={creatures}
        discoveredIds={discoveredIds}
        theme={map.theme}
        mapName={map.name}
        onSelectCreature={openCreature}
      />

      {/* Optional self-paced discovery activities */}
      <PrehistoricDiscoveryActivities
        mapName={map.name}
        activities={activities}
        visitedLandmarkCount={mapStats?.landmarksVisited ?? 0}
        completedActivityIds={completedActivityIds}
        theme={map.theme}
        onCompleteActivity={handleCompleteActivity}
        onExploreLandmarks={() => {
          setStageLayer("landmarks");
          setZoomed(false);
          window.scrollTo?.({ top: 0, behavior: "smooth" });
        }}
      />

      {/* World overview, active landmark field note, and environmental guide */}
      <section
        aria-label={`${map.name} field notes`}
        className="space-y-6 rounded-3xl border p-5 sm:p-6"
        style={{
          backgroundColor: map.theme.surface,
          borderColor: map.theme.border,
          color: map.theme.ink,
        }}
      >
        <div className="grid gap-6 lg:grid-cols-5 lg:items-start">
          <div className="space-y-2 lg:col-span-3">
            <h2 className="font-display text-xl font-bold" style={{ color: map.theme.ink }}>
              About this world
            </h2>
            <p
              className="max-w-2xl text-sm leading-relaxed sm:text-base"
              style={{ color: map.theme.mutedInk }}
            >
              {map.worldIntro}
            </p>
            <p className="pt-1 text-xs font-semibold" style={{ color: map.theme.mutedInk }}>
              {dinoNickname ? `${dinoNickname} is visiting ` : "Currently viewing "}
              {map.name} · {map.atmosphereLabel}
            </p>
          </div>

          <div
            className="space-y-3 border-t pt-4 lg:col-span-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6"
            style={{ borderColor: map.theme.border }}
          >
            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Map landmarks"
              onKeyDown={handleHotspotTabKey}
            >
              {map.landmarks.map((lm) => {
                const isSelected = lm.id === activeLandmark.id;
                return (
                  <button
                    key={lm.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => inspectLandmark(lm.id)}
                    className="min-h-[36px] whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    style={
                      isSelected
                        ? { backgroundColor: map.theme.accent, color: map.theme.accentInk }
                        : { color: map.theme.mutedInk, backgroundColor: "rgba(0,0,0,0.045)" }
                    }
                  >
                    {lm.title}
                  </button>
                );
              })}
            </div>
            <div>
              <p className="text-xs font-semibold" style={{ color: map.theme.mutedInk }}>
                {activeLandmark.kind} · Hotspot {activeIndex + 1} of {map.landmarks.length}
              </p>
              <h3
                className="mt-0.5 font-display text-lg font-bold"
                style={{ color: map.theme.ink }}
              >
                {activeLandmark.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: map.theme.mutedInk }}>
                {activeLandmark.note}
              </p>
            </div>
          </div>
        </div>

        {/* Structured Environmental Details (unboxed, clean hairline grid) */}
        <dl
          className="grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-2 lg:grid-cols-4"
          style={{ borderColor: map.theme.border }}
        >
          <div>
            <dt className="text-xs font-bold" style={{ color: map.theme.ink }}>
              Vegetation
            </dt>
            <dd className="mt-1 text-sm leading-snug" style={{ color: map.theme.mutedInk }}>
              {map.environment.vegetation}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold" style={{ color: map.theme.ink }}>
              Terrain
            </dt>
            <dd className="mt-1 text-sm leading-snug" style={{ color: map.theme.mutedInk }}>
              {map.environment.terrain}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold" style={{ color: map.theme.ink }}>
              {map.environment.waterOrSkyLabel}
            </dt>
            <dd className="mt-1 text-sm leading-snug" style={{ color: map.theme.mutedInk }}>
              {map.environment.waterOrSky}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold" style={{ color: map.theme.ink }}>
              Geology
            </dt>
            <dd className="mt-1 text-sm leading-snug" style={{ color: map.theme.mutedInk }}>
              {map.environment.geology}
            </dd>
          </div>
        </dl>
      </section>

      {/* Quick switch strip between all five maps and classic Dinosaur Valley */}
      <nav aria-label="Switch prehistoric map" className="space-y-2.5">
        <p className="text-sm font-semibold text-foreground">Jump to another map</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {[CLASSIC_VALLEY_MAP, ...PREHISTORIC_MAPS].map((m) => {
            const isCurrent = m.id === map.id;
            const locked = Boolean(mapStatuses && m.id !== "valley" && !mapStatuses[m.id].unlocked);
            return (
              <button
                key={m.id}
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => (m.id === "valley" ? onReturnToValley() : onSelectMap(m.id))}
                className={cn(
                  "overflow-hidden rounded-2xl border-2 text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  isCurrent ? "scale-[1.01] shadow-sm" : "hover:-translate-y-0.5",
                  locked && "border-dashed opacity-80",
                )}
                style={{
                  backgroundColor: m.theme.surface,
                  borderColor: isCurrent ? m.theme.accent : m.theme.border,
                }}
              >
                <div className="relative">
                  <MapArtwork
                    map={m}
                    decorative
                    sizes="(max-width: 640px) 50vw, 180px"
                    className="aspect-[16/9] w-full"
                    imgClassName={locked ? "grayscale opacity-60" : ""}
                  />
                  {locked && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 flex items-center justify-center bg-black/20"
                    >
                      <Lock className="h-4 w-4 text-white drop-shadow" />
                    </span>
                  )}
                </div>
                <div className="px-2.5 py-2">
                  <p
                    className="truncate font-display text-xs font-bold"
                    style={{ color: m.theme.ink }}
                  >
                    {m.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Accessible creature field-guide dialog */}
      <PrehistoricCreatureDialog
        creature={selectedCreature}
        creaturesInMap={creatures}
        theme={map.theme}
        discoveredAt={selectedCreature ? discoveryDates[selectedCreature.id] : undefined}
        onOpenChange={(open) => {
          if (!open) setSelectedCreature(null);
        }}
        onSelectCreature={openCreature}
      />
    </div>
  );
}
