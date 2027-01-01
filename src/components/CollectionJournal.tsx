import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Lock,
} from "lucide-react";
import { Bar, Card, DinoArt } from "@/components/brand";
import { ExplorationBadgesSection } from "@/components/ExplorationBadgesSection";
import { CreatureArtwork, PrehistoricCreatureDialog } from "@/components/PrehistoricCreatureCard";
import { usePrehistoricExploration } from "@/hooks/use-prehistoric-exploration";
import {
  getCreaturesForMap,
  PREHISTORIC_CREATURES,
  type PrehistoricCreature,
} from "@/lib/prehistoric-creatures";
import { formatDiscoveryDate, type PrehistoricMapKey } from "@/lib/prehistoric-exploration";
import {
  getPrehistoricMapById,
  PREHISTORIC_MAPS,
  type PrehistoricMapId,
} from "@/lib/prehistoric-maps";
import {
  evaluateExplorationBadges,
  type ExplorationBadgeStatus,
} from "@/lib/prehistoric-progression";
import { cn } from "@/lib/utils";

export type ExistingCollectible = {
  id: string;
  kind: string;
  name: string;
  description: string;
  cost_energy: number;
};

export type ExistingDino = {
  id: string;
  species_id: string;
  nickname: string;
  xp: number;
  skin_id?: string | null;
};

/**
 * Unified Collection Journal combining the Prehistoric Field Journal (all 17
 * discoverable map creatures) with the student's existing Dinosaur Collection
 * read directly from useCollectibles/useInventory/useDinos (no duplication).
 */
export function CollectionJournal({
  collectibles = [],
  ownedIds = new Set<string>(),
  userDinos = [],
  activeDinoId,
  badges: badgesProp,
  onSelectMap,
  onOpenGallery,
  onReturnToValley,
}: {
  collectibles?: ExistingCollectible[];
  ownedIds?: Set<string>;
  userDinos?: ExistingDino[];
  activeDinoId?: string | null | undefined;
  badges?: ExplorationBadgeStatus[] | undefined;
  onSelectMap: (id: PrehistoricMapId) => void;
  onOpenGallery: () => void;
  onReturnToValley: () => void;
}) {
  const { discoveredIds, discoveryDates, getMapStats, overallStats } = usePrehistoricExploration();
  const [tab, setTab] = useState<"journal" | "companions" | "badges">("journal");
  const [mapFilter, setMapFilter] = useState<"all" | PrehistoricMapKey>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "discovered" | "undiscovered">("all");
  const [selectedCreature, setSelectedCreature] = useState<PrehistoricCreature | null>(null);

  const badges = useMemo(
    () => badgesProp ?? evaluateExplorationBadges(discoveredIds),
    [badgesProp, discoveredIds],
  );
  const earnedBadgeCount = badges.filter((b) => b.earned).length;

  const activeDino = userDinos.find((d) => d.id === activeDinoId);
  const ownedCount = collectibles.filter((c) => ownedIds.has(c.id)).length;
  const companionsPercent =
    collectibles.length > 0 ? Math.round((ownedCount / collectibles.length) * 100) : 0;

  const filteredCreatures = useMemo(() => {
    return PREHISTORIC_CREATURES.filter((c) => {
      if (mapFilter !== "all" && c.mapId !== mapFilter) return false;
      const found = discoveredIds.has(c.id);
      if (statusFilter === "discovered" && !found) return false;
      if (statusFilter === "undiscovered" && found) return false;
      return true;
    });
  }, [mapFilter, statusFilter, discoveredIds]);

  const dialogMap = selectedCreature ? getPrehistoricMapById(selectedCreature.mapId) : null;
  const dialogCreatures = selectedCreature
    ? getCreaturesForMap(selectedCreature.mapId).filter((c) => discoveredIds.has(c.id))
    : [];

  return (
    <div className="space-y-6">
      {/* Top navigation & page heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReturnToValley}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap text-sm font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span>Back to Dinosaur Valley</span>
          </button>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <button
            type="button"
            onClick={onOpenGallery}
            className="min-h-[40px] whitespace-nowrap text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Prehistoric Maps
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-balance font-display text-3xl font-bold text-foreground sm:text-4xl">
            Collection Journal
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Revisit discovered prehistoric creatures and their facts whenever you like, alongside
            your companion collection from Dinosaur Valley.
          </p>
        </div>

        {/* Section switcher tabs */}
        <div
          role="tablist"
          aria-label="Journal sections"
          className="flex flex-wrap gap-1 rounded-2xl border border-border bg-card p-1 sm:inline-flex sm:flex-nowrap sm:rounded-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "journal"}
            onClick={() => setTab("journal")}
            className={cn(
              "inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-4",
              tab === "journal"
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted",
            )}
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              Field Journal ({overallStats.creaturesFound}/{overallStats.creaturesTotal})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "companions"}
            onClick={() => setTab("companions")}
            className={cn(
              "inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-4",
              tab === "companions"
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted",
            )}
          >
            <span>
              Companions ({ownedCount}/{collectibles.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "badges"}
            onClick={() => setTab("badges")}
            className={cn(
              "inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-4",
              tab === "badges"
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-muted",
            )}
          >
            <Award className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              Badges ({earnedBadgeCount}/{badges.length})
            </span>
          </button>
        </div>
      </div>

      {tab === "badges" ? (
        <ExplorationBadgesSection
          badges={badges}
          title="Explorer badges"
          subtitle="Optional bonuses for completing maps or discovering groups of creatures."
          action={
            <button
              type="button"
              onClick={onOpenGallery}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Explore maps</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </button>
          }
        />
      ) : tab === "journal" ? (
        <div className="space-y-6">
          {/* Overall discovery progress */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground">
                  Prehistoric exploration progress
                </h2>
                <p className="text-sm text-muted-foreground">
                  Explore at your own pace—every discovery saves automatically to your account.
                </p>
              </div>
              <p className="text-sm font-bold text-foreground tabular-nums">
                {overallStats.creaturesFound} of {overallStats.creaturesTotal} creatures ·{" "}
                {overallStats.creaturesPercent}%
              </p>
            </div>
            <Bar value={overallStats.creaturesPercent} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums">
              <span>
                {overallStats.mapsCompleted} of {overallStats.mapsTotal} maps complete
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {overallStats.landmarksVisited} of {overallStats.landmarksTotal} landmarks visited
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {overallStats.activitiesDone} of {overallStats.activitiesTotal} optional activities
                done
              </span>
            </div>

            {/* Per-map breakdown bars */}
            <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-5">
              {PREHISTORIC_MAPS.map((map) => {
                if (map.id === "valley") return null;
                const mapId = map.id;
                const stats = getMapStats(mapId);
                const active = mapFilter === mapId;
                return (
                  <button
                    key={mapId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMapFilter(active ? "all" : mapId)}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-2xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      active ? "border-primary bg-primary/5" : "border-border hover:bg-muted/60",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-display text-sm font-bold text-foreground">
                        {map.name.replace(" Period", "").replace("Prehistoric ", "")}
                      </span>
                      <span className="text-xs font-bold text-muted-foreground tabular-nums">
                        {stats.creaturesPercent}%
                      </span>
                    </div>
                    <Bar value={stats.creaturesPercent} className="h-2" />
                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                      {stats.creaturesFound} of {stats.creaturesTotal} found
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter creatures by discovery status"
              className="flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  ["all", `All (${PREHISTORIC_CREATURES.length})`],
                  ["discovered", `Discovered (${overallStats.creaturesFound})`],
                  [
                    "undiscovered",
                    `Undiscovered (${overallStats.creaturesTotal - overallStats.creaturesFound})`,
                  ],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    "min-h-[38px] whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    statusFilter === value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-muted",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {mapFilter !== "all" && (
              <button
                type="button"
                onClick={() => setMapFilter("all")}
                className="min-h-[38px] text-xs font-bold text-primary hover:underline"
              >
                Show all maps
              </button>
            )}
          </div>

          {/* Journal cards */}
          {filteredCreatures.length === 0 ? (
            <Card className="py-10 text-center">
              <p className="font-display text-lg font-bold text-foreground">
                No creatures match this filter yet
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Visit any prehistoric map to uncover more creatures at your own pace.
              </p>
              <button
                type="button"
                onClick={onOpenGallery}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                <span>Explore Prehistoric Maps</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredCreatures.map((creature) => {
                const map = getPrehistoricMapById(creature.mapId);
                const found = discoveredIds.has(creature.id);
                const dateLabel = formatDiscoveryDate(discoveryDates[creature.id]);

                return (
                  <button
                    key={creature.id}
                    type="button"
                    onClick={() => (found ? setSelectedCreature(creature) : onSelectMap(map.id))}
                    className={cn(
                      "group flex h-full flex-col overflow-hidden rounded-3xl border-2 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      !found && "border-dashed",
                    )}
                    style={{
                      backgroundColor: map.theme.surface,
                      borderColor: found ? map.theme.accent : map.theme.border,
                      boxShadow: found ? "var(--shadow-soft)" : undefined,
                    }}
                  >
                    <CreatureArtwork
                      creature={creature}
                      undiscovered={!found}
                      className="aspect-[4/3] w-full transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          className="font-display text-lg font-bold"
                          style={{ color: map.theme.ink }}
                        >
                          {found ? creature.name : "Undiscovered creature"}
                        </h3>
                        {found ? (
                          <CheckCircle2
                            className="mt-1 h-4 w-4 shrink-0"
                            style={{ color: map.theme.accent }}
                            aria-label="Discovered"
                          />
                        ) : (
                          <HelpCircle
                            className="mt-1 h-4 w-4 shrink-0 opacity-60"
                            style={{ color: map.theme.mutedInk }}
                            aria-label="Undiscovered"
                          />
                        )}
                      </div>
                      <p
                        className="mt-0.5 text-xs font-medium"
                        style={{ color: map.theme.mutedInk }}
                      >
                        {map.name} ·{" "}
                        {found
                          ? creature.isDinosaur
                            ? "Dinosaur"
                            : "Not a dinosaur"
                          : "Visit map"}
                      </p>
                      <p
                        className="mt-2 flex-1 text-xs leading-snug"
                        style={{ color: map.theme.mutedInk }}
                      >
                        {found
                          ? dateLabel
                            ? `Discovered ${dateLabel} · Tap to revisit facts`
                            : "Discovered · Tap to revisit facts"
                          : `Explore ${map.name} to reveal this creature.`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Existing Dinosaur Collection (read directly from useCollectibles/useInventory/useDinos) */
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground">
                  Dinosaur Valley companions &amp; skins
                </h2>
                <p className="text-sm text-muted-foreground">
                  Synced directly with your Dinosaur World collection. Unlock, switch, or equip
                  items inside Dinosaur Valley.
                </p>
              </div>
              <p className="text-sm font-bold text-foreground tabular-nums">
                {ownedCount} of {collectibles.length} unlocked · {companionsPercent}%
              </p>
            </div>
            <Bar value={companionsPercent} tone="accent" />
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {collectibles.map((c) => {
              const owned = ownedIds.has(c.id);
              const myDino = userDinos.find((d) => d.species_id === c.id);
              const isActive = c.kind === "species" && myDino?.id === activeDino?.id;
              return (
                <Card
                  key={c.id}
                  className={cn(
                    "flex h-full flex-col p-3.5 sm:p-5",
                    !owned && "border-dashed opacity-85",
                  )}
                >
                  {c.kind === "species" ? (
                    <DinoArt species={c.id} className={cn("h-28", !owned && "grayscale")} />
                  ) : (
                    <DinoArt
                      species={activeDino?.species_id ?? "sproutling"}
                      skin={c.id}
                      className={cn("h-28", !owned && "grayscale")}
                    />
                  )}
                  <h3 className="mt-2 font-display font-bold text-foreground">{c.name}</h3>
                  <p className="mt-0.5 flex-1 text-xs leading-snug text-muted-foreground">
                    {c.description}
                  </p>
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-bold">
                    {owned ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                        <span className="text-primary">
                          {isActive
                            ? "Active companion"
                            : activeDino?.skin_id === c.id
                              ? "Equipped skin"
                              : "Unlocked"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-muted-foreground tabular-nums">
                          {c.cost_energy} energy in Valley
                        </span>
                      </>
                    )}
                  </p>
                </Card>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onReturnToValley}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
            >
              <span>Manage in Dinosaur Valley</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </button>
          </div>
        </div>
      )}

      {selectedCreature && dialogMap && (
        <PrehistoricCreatureDialog
          creature={selectedCreature}
          creaturesInMap={dialogCreatures.length > 0 ? dialogCreatures : [selectedCreature]}
          theme={dialogMap.theme}
          discoveredAt={discoveryDates[selectedCreature.id]}
          onOpenChange={(open) => {
            if (!open) setSelectedCreature(null);
          }}
          onSelectCreature={(c) => setSelectedCreature(c)}
        />
      )}
    </div>
  );
}
