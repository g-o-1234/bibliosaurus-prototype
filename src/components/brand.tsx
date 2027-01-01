import type { ReactNode } from "react";
import { Egg, Zap } from "lucide-react";
import lexImg from "@/assets/lex.png";
import { SKIN_FILTERS, SPECIES_ART } from "@/lib/game";
import { cn } from "@/lib/utils";

export function Lex({ className, bob = true }: { className?: string; bob?: boolean }) {
  return (
    <img
      src={lexImg}
      alt="Lex the reading dinosaur"
      width={1024}
      height={1024}
      className={cn("select-none object-contain drop-shadow-md", bob && "animate-bob", className)}
    />
  );
}

export function LexSays({
  children,
  className,
  size = "md",
}: {
  children: ReactNode;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={cn("flex items-end gap-3", className)}>
      <Lex
        className={size === "sm" ? "h-16 w-16 shrink-0" : "h-24 w-24 shrink-0 sm:h-28 sm:w-28"}
      />
      <div className="relative mb-4 rounded-2xl rounded-bl-sm border-2 border-secondary bg-card px-4 py-3 text-sm font-semibold leading-snug text-card-foreground shadow-[var(--shadow-soft)] sm:text-base">
        {children}
      </div>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-xl font-bold tracking-tight", className)}>
      Biblio<span className="text-accent">saurus</span>
    </span>
  );
}

export function DinoArt({
  species,
  skin,
  stage,
  scale = 1,
  className,
}: {
  species: string;
  skin?: string | null | undefined;
  stage?: number;
  scale?: number;
  className?: string;
}) {
  if (stage === 0) {
    return (
      <div
        className={cn("flex items-center justify-center", className)}
        aria-label="A dinosaur egg waiting to hatch"
      >
        <svg
          viewBox="0 0 100 120"
          className="h-3/4 w-3/4 animate-bob drop-shadow-lg"
          style={{ filter: skin ? SKIN_FILTERS[skin] : undefined }}
        >
          <ellipse
            cx="50"
            cy="65"
            rx="38"
            ry="50"
            className="fill-egg stroke-egg-foreground"
            strokeWidth="3"
          />
          <circle cx="35" cy="50" r="7" className="fill-sage" />
          <circle cx="62" cy="38" r="5" className="fill-sage" />
          <circle cx="60" cy="80" r="9" className="fill-sage" />
          <path
            d="M28 70 l8 -6 l6 8 l8 -8 l7 7 l9 -6"
            className="stroke-egg-foreground"
            strokeWidth="2.5"
            fill="none"
          />
        </svg>
      </div>
    );
  }
  return (
    <div className={cn("flex items-end justify-center", className)}>
      <img
        src={SPECIES_ART[species] ?? SPECIES_ART["sproutling"]}
        alt={`${species} companion`}
        width={1024}
        height={1024}
        className="h-full w-full object-contain drop-shadow-xl transition-transform duration-700"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "bottom center",
          filter: skin ? SKIN_FILTERS[skin] : undefined,
        }}
      />
    </div>
  );
}

export function EggBadge({ value, className }: { value: number | undefined; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-egg px-3 py-1 text-sm font-bold text-egg-foreground",
        className,
      )}
    >
      <Egg className="h-4 w-4" aria-hidden /> {value ?? "–"}
      <span className="sr-only">Dino Eggs</span>
    </span>
  );
}

export function EnergyBadge({
  value,
  className,
}: {
  value: number | undefined;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-energy px-3 py-1 text-sm font-bold text-energy-foreground",
        className,
      )}
    >
      <Zap className="h-4 w-4" aria-hidden /> {value ?? "–"}
      <span className="sr-only">Fossil Energy</span>
    </span>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Bar({
  value,
  className,
  tone = "primary",
}: {
  value: number;
  className?: string;
  tone?: "primary" | "accent" | "energy";
}) {
  const toneCls = tone === "accent" ? "bg-accent" : tone === "energy" ? "bg-energy" : "bg-primary";
  return (
    <div
      className={cn("h-3 w-full overflow-hidden rounded-full bg-muted", className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-700", toneCls)}
        style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-border bg-card/60 px-6 py-10 text-center">
      <Lex className="h-24 w-24" />
      <h3 className="mt-3 text-xl font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="flex items-center justify-center gap-3 py-12 text-muted-foreground"
      role="status"
    >
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      {label}
    </div>
  );
}
