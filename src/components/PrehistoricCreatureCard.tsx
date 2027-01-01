import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle } from "lucide-react";
import { Bar } from "@/components/brand";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PrehistoricCreature } from "@/lib/prehistoric-creatures";
import { formatDiscoveryDate } from "@/lib/prehistoric-exploration";
import type { PrehistoricMapTheme } from "@/lib/prehistoric-maps";
import { cn } from "@/lib/utils";

/**
 * Clean storybook illustration frame with a dimmed silhouette state for
 * undiscovered creatures and graceful fallback if an asset ever fails.
 */
export function CreatureArtwork({
  creature,
  undiscovered = false,
  className,
}: {
  creature: PrehistoricCreature;
  undiscovered?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {!failed ? (
        <img
          src={creature.illustration}
          alt={undiscovered ? `Silhouette of an undiscovered creature` : creature.illustrationAlt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full object-contain transition duration-200",
            undiscovered && "opacity-45 grayscale contrast-90",
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm font-bold text-muted-foreground">
          {undiscovered ? "Undiscovered creature" : creature.name}
        </div>
      )}
      {undiscovered && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-foreground/40 bg-background/85 text-foreground/80 shadow-sm">
            <HelpCircle className="h-5 w-5" />
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Accessible field-guide dialog displaying full scientific details for a clicked
 * prehistoric creature, with explicit non-dinosaur classification for marine
 * reptiles and pterosaurs and prev/next creature navigation.
 */
export function PrehistoricCreatureDialog({
  creature,
  creaturesInMap,
  theme,
  discoveredAt,
  onOpenChange,
  onSelectCreature,
}: {
  creature: PrehistoricCreature | null;
  creaturesInMap: PrehistoricCreature[];
  theme: PrehistoricMapTheme;
  discoveredAt?: string | undefined;
  onOpenChange: (open: boolean) => void;
  onSelectCreature: (creature: PrehistoricCreature) => void;
}) {
  if (!creature) return null;

  const idx = creaturesInMap.findIndex((c) => c.id === creature.id);
  const prevCreature =
    idx >= 0
      ? creaturesInMap[(idx - 1 + creaturesInMap.length) % creaturesInMap.length]
      : undefined;
  const nextCreature = idx >= 0 ? creaturesInMap[(idx + 1) % creaturesInMap.length] : undefined;
  const formattedDate = formatDiscoveryDate(discoveredAt);

  return (
    <Dialog open={Boolean(creature)} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-3xl border p-0"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        {/* Seamless portrait header matching the map's storybook palette */}
        <div className="relative border-b" style={{ borderColor: theme.border }}>
          <CreatureArtwork creature={creature} className="aspect-[16/10] w-full sm:aspect-[16/9]" />
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <DialogHeader className="space-y-1 text-left">
            <p className="text-xs font-semibold" style={{ color: theme.mutedInk }}>
              {creature.classification}
              {formattedDate ? ` · Discovered ${formattedDate}` : ""}
            </p>
            <DialogTitle
              className="font-display text-2xl font-bold sm:text-3xl"
              style={{ color: theme.ink }}
            >
              {creature.name}
            </DialogTitle>
            <DialogDescription className="text-sm" style={{ color: theme.mutedInk }}>
              Pronounced <span className="font-semibold">{creature.pronunciation}</span>
              {!creature.isDinosaur && (
                <>
                  {" "}
                  ·{" "}
                  <span className="font-semibold" style={{ color: theme.ink }}>
                    Not a dinosaur
                  </span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {/* Clean unboxed 2x2 scientific fact grid */}
          <dl
            className="grid grid-cols-1 gap-x-6 gap-y-3 border-y py-4 sm:grid-cols-2"
            style={{ borderColor: theme.border }}
          >
            <div>
              <dt className="text-xs font-bold" style={{ color: theme.ink }}>
                Geological period
              </dt>
              <dd className="mt-0.5 text-sm leading-snug" style={{ color: theme.mutedInk }}>
                {creature.period}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold" style={{ color: theme.ink }}>
                Diet
              </dt>
              <dd className="mt-0.5 text-sm leading-snug" style={{ color: theme.mutedInk }}>
                <span className="font-semibold" style={{ color: theme.ink }}>
                  {creature.diet}:
                </span>{" "}
                {creature.dietDetail}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold" style={{ color: theme.ink }}>
                Habitat
              </dt>
              <dd className="mt-0.5 text-sm leading-snug" style={{ color: theme.mutedInk }}>
                {creature.habitat}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold" style={{ color: theme.ink }}>
                Approximate size
              </dt>
              <dd
                className="mt-0.5 text-sm leading-snug tabular-nums"
                style={{ color: theme.mutedInk }}
              >
                {creature.approximateSize}
              </dd>
            </div>
          </dl>

          {/* Educational facts */}
          <div className="space-y-2">
            <h3 className="font-display text-base font-bold" style={{ color: theme.ink }}>
              Interesting facts
            </h3>
            <ul
              className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed"
              style={{ color: theme.mutedInk }}
            >
              {creature.facts.map((fact, i) => (
                <li key={i}>{fact}</li>
              ))}
            </ul>
          </div>

          {/* Prev / Next creature switcher */}
          {creaturesInMap.length > 1 && prevCreature && nextCreature && (
            <div
              className="flex items-center justify-between gap-3 border-t pt-4"
              style={{ borderColor: theme.border }}
            >
              <button
                type="button"
                onClick={() => onSelectCreature(prevCreature)}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                style={{
                  borderColor: theme.border,
                  color: theme.ink,
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{prevCreature.name}</span>
              </button>
              <span
                className="text-xs font-semibold tabular-nums"
                style={{ color: theme.mutedInk }}
              >
                {idx + 1} of {creaturesInMap.length}
              </span>
              <button
                type="button"
                onClick={() => onSelectCreature(nextCreature)}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                style={{
                  backgroundColor: theme.accent,
                  color: theme.accentInk,
                }}
              >
                <span>{nextCreature.name}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Responsive grid of discoverable creature cards shown below the map stage.
 */
export function DiscoverableCreaturesGrid({
  creatures,
  discoveredIds,
  theme,
  mapName,
  onSelectCreature,
}: {
  creatures: PrehistoricCreature[];
  discoveredIds: Set<string>;
  theme: PrehistoricMapTheme;
  mapName: string;
  onSelectCreature: (creature: PrehistoricCreature) => void;
}) {
  if (creatures.length === 0) return null;

  const discoveredCount = creatures.filter((c) => discoveredIds.has(c.id)).length;
  const percent = creatures.length > 0 ? Math.round((discoveredCount / creatures.length) * 100) : 0;
  const nonDinosaurNote = creatures.every((c) => !c.isDinosaur)
    ? creatures[0]?.classification.includes("Pterosaur")
      ? "Pterosaurs were flying reptiles, not dinosaurs."
      : "Marine reptiles swam in prehistoric seas and were not dinosaurs."
    : null;

  return (
    <section aria-label={`Creatures of ${mapName}`} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-foreground">
            Discoverable creatures in {mapName}
          </h2>
          <p className="text-sm text-muted-foreground">
            Select any silhouette or discovered card at your own pace.
            {nonDinosaurNote ? ` ${nonDinosaurNote}` : ""}
          </p>
        </div>
        <div className="w-full max-w-xs space-y-1">
          <div className="flex items-center justify-between gap-3 text-xs font-bold tabular-nums">
            <span className="text-foreground">
              {discoveredCount} of {creatures.length} discovered
            </span>
            <span className="text-muted-foreground">{percent}% complete</span>
          </div>
          <Bar value={percent} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {creatures.map((creature) => {
          const found = discoveredIds.has(creature.id);
          return (
            <button
              key={creature.id}
              type="button"
              aria-label={
                found
                  ? `Revisit ${creature.name} (discovered)`
                  : `Discover ${creature.name} (undiscovered)`
              }
              onClick={() => onSelectCreature(creature)}
              className={cn(
                "group flex h-full flex-col overflow-hidden rounded-3xl border-2 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                !found && "border-dashed",
              )}
              style={{
                backgroundColor: theme.surface,
                borderColor: found ? theme.accent : theme.border,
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
                  <h3 className="font-display text-lg font-bold" style={{ color: theme.ink }}>
                    {found ? creature.name : "Undiscovered creature"}
                  </h3>
                  {found ? (
                    <CheckCircle2
                      className="mt-1 h-4 w-4 shrink-0"
                      style={{ color: theme.accent }}
                      aria-label="Discovered"
                    />
                  ) : (
                    <HelpCircle
                      className="mt-1 h-4 w-4 shrink-0 opacity-60"
                      style={{ color: theme.mutedInk }}
                      aria-label="Not yet discovered"
                    />
                  )}
                </div>
                <p className="mt-0.5 text-xs font-medium" style={{ color: theme.mutedInk }}>
                  {found
                    ? `Discovered · ${creature.diet} · ${creature.isDinosaur ? "Dinosaur" : "Not a dinosaur"}`
                    : `Not yet discovered · ${creature.diet}`}
                </p>
                <p className="mt-2 text-xs leading-snug" style={{ color: theme.mutedInk }}>
                  {found
                    ? creature.approximateSize.split("·")[0]?.trim()
                    : "Click to reveal its illustration and field-guide facts."}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
