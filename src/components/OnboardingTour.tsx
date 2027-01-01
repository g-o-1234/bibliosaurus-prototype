import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookMarked,
  Compass,
  Highlighter,
  Layers,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EggBadge, EnergyBadge, Lex } from "@/components/brand";
import {
  markOnboardingCompleted,
  markOnboardingSkipped,
  ONBOARDING_OPEN_EVENT,
  ONBOARDING_STEPS,
  shouldShowOnboarding,
  type OnboardingStepId,
} from "@/lib/onboarding";
import { cn } from "@/lib/utils";

const STEP_ICONS: Record<OnboardingStepId, typeof Compass> = {
  explore: Compass,
  shelf: Layers,
  lex: MessageCircle,
  vocabulary: BookMarked,
  notes: Highlighter,
  achievements: Award,
};

function StepMiniDemo({ stepId }: { stepId: OnboardingStepId }) {
  const [genre, setGenre] = useState("Fantasy");
  const [shelf, setShelf] = useState<"Reading" | "Want to read" | "Favorites">("Reading");
  const [lexReply, setLexReply] = useState<string | null>(null);
  const [wordOpen, setWordOpen] = useState(false);
  const [hlColor, setHlColor] = useState<"yellow" | "green" | "blue">("yellow");

  if (stepId === "explore") {
    const genres = ["Fantasy", "Mystery", "Science", "Adventure"];
    return (
      <div className="rounded-2xl border border-border bg-muted/50 p-3.5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Try picking a genre
        </p>
        <div className="flex flex-wrap gap-1.5">
          {genres.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={genre === g}
              onClick={() => setGenre(g)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-bold transition",
                genre === g
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground hover:border-primary",
              )}
            >
              {g}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground">
          Great pick! We&apos;ll spotlight <strong className="text-foreground">{genre}</strong>{" "}
          classics when you visit Explore Library.
        </p>
      </div>
    );
  }

  if (stepId === "shelf") {
    const shelves = ["Reading", "Want to read", "Favorites"] as const;
    return (
      <div className="rounded-2xl border border-border bg-muted/50 p-3.5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Try organizing a book
        </p>
        <div className="flex flex-wrap gap-1.5">
          {shelves.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={shelf === s}
              onClick={() => setShelf(s)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-bold transition",
                shelf === s
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground hover:border-primary",
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-muted-foreground">
          Sample book moved to <strong className="text-foreground">{shelf}</strong>. You can also
          make custom collections like &ldquo;Bedtime Stories.&rdquo;
        </p>
      </div>
    );
  }

  if (stepId === "lex") {
    const prompts = [
      {
        label: "Why did Alice follow the rabbit?",
        answer: "Good question! What clue at the start made the rabbit seem unusual to her?",
      },
      {
        label: "Explain this in Spanish",
        answer: "¡Claro! You can switch Lex’s language anytime right inside the chat settings.",
      },
    ];
    return (
      <div className="space-y-2 rounded-2xl border border-border bg-muted/50 p-3.5">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Try asking Lex
        </p>
        <div className="flex flex-wrap gap-1.5">
          {prompts.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setLexReply(p.answer)}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold hover:border-primary"
            >
              {p.label}
            </button>
          ))}
        </div>
        {lexReply && (
          <div className="rounded-xl border border-primary/25 bg-card px-3 py-2 text-xs font-medium text-foreground">
            <strong className="text-primary">Lex:</strong> {lexReply}
          </div>
        )}
      </div>
    );
  }

  if (stepId === "vocabulary") {
    return (
      <div className="rounded-2xl border border-border bg-muted/50 p-3.5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Tap the underlined word
        </p>
        <p className="font-serif text-base text-foreground">
          She was a very{" "}
          <button
            type="button"
            onClick={() => setWordOpen((v) => !v)}
            className="rounded bg-primary/15 px-1 font-semibold underline decoration-primary decoration-2 underline-offset-2 hover:bg-primary/25"
          >
            curious
          </button>{" "}
          explorer.
        </p>
        {wordOpen && (
          <div className="mt-2.5 rounded-xl border border-border bg-card p-2.5 text-xs">
            <div className="font-display text-sm font-bold text-foreground">
              curious <span className="font-sans text-[11px] font-normal italic">adjective</span>
            </div>
            <p className="mt-0.5 text-muted-foreground">
              Eager to know or learn something new. Saved with this exact sentence in your
              Vocabulary Notebook!
            </p>
          </div>
        )}
      </div>
    );
  }

  if (stepId === "notes") {
    const swatches = [
      { id: "yellow" as const, label: "Yellow", cls: "bg-amber-200 text-stone-950" },
      { id: "green" as const, label: "Green", cls: "bg-emerald-200 text-emerald-950" },
      { id: "blue" as const, label: "Blue", cls: "bg-sky-200 text-sky-950" },
    ];
    const active = swatches.find((s) => s.id === hlColor) ?? swatches[0]!;
    return (
      <div className="rounded-2xl border border-border bg-muted/50 p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Try a highlight color
          </p>
          <div className="flex gap-1.5">
            {swatches.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Highlight preview in ${s.label}`}
                aria-pressed={hlColor === s.id}
                onClick={() => setHlColor(s.id)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition",
                  s.cls,
                  hlColor === s.id ? "border-foreground ring-2 ring-primary" : "border-border",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <p className="font-serif text-sm text-foreground">
          &ldquo;Begin at the beginning,&rdquo; the King said, &ldquo;
          <span className={cn("rounded px-1 py-0.5", active.cls)}>
            and go on till you come to the end.
          </span>
          &rdquo;
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/50 p-3.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <Sparkles className="h-4 w-4 text-accent" aria-hidden />
        <span>Finish chapters, try new genres, and collect words to unlock badges!</span>
      </div>
      <div className="flex items-center gap-2">
        <EggBadge value={5} />
        <EnergyBadge value={12} />
      </div>
    </div>
  );
}

export function OnboardingTour({
  autoOpen = true,
  defaultOpen = false,
  onFinished,
}: {
  autoOpen?: boolean;
  defaultOpen?: boolean;
  onFinished?: () => void;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [stepIdx, setStepIdx] = useState(0);
  const [visitedIds, setVisitedIds] = useState<string[]>([ONBOARDING_STEPS[0]!.id]);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (autoOpen && shouldShowOnboarding()) {
      setOpen(true);
    }
    const onReplay = () => {
      setStepIdx(0);
      setVisitedIds([ONBOARDING_STEPS[0]!.id]);
      setOpen(true);
    };
    window.addEventListener(ONBOARDING_OPEN_EVENT, onReplay);
    return () => window.removeEventListener(ONBOARDING_OPEN_EVENT, onReplay);
  }, [autoOpen]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleSkip();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, visitedIds]);

  const step = ONBOARDING_STEPS[stepIdx] ?? ONBOARDING_STEPS[0]!;
  const StepIcon = STEP_ICONS[step.id];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === ONBOARDING_STEPS.length - 1;

  function goToStep(nextIdx: number) {
    const clamped = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, nextIdx));
    setStepIdx(clamped);
    const id = ONBOARDING_STEPS[clamped]!.id;
    setVisitedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function handleSkip() {
    markOnboardingSkipped(visitedIds);
    setOpen(false);
    onFinished?.();
  }

  function handleFinish() {
    markOnboardingCompleted(ONBOARDING_STEPS.map((s) => s.id));
    setOpen(false);
    onFinished?.();
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleSkip();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-border bg-card text-card-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
            <StepIcon className="h-4 w-4" aria-hidden />
            <span>
              Quick Tour · {stepIdx + 1} of {ONBOARDING_STEPS.length}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Skip onboarding tour"
            onClick={handleSkip}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div className="flex items-end gap-3">
            <Lex className="h-16 w-16 shrink-0" bob={false} />
            <div className="rounded-2xl rounded-bl-sm border-2 border-secondary bg-background px-3.5 py-2 text-sm font-semibold leading-snug text-foreground">
              {step.lexLine}
            </div>
          </div>

          <div>
            <h2 id={titleId} className="font-display text-2xl font-bold text-foreground">
              {step.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
          </div>

          <StepMiniDemo stepId={step.id} />

          <Link
            to={step.ctaTo}
            onClick={() => {
              markOnboardingSkipped(visitedIds);
              setOpen(false);
            }}
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
          >
            {step.ctaLabel} →
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-5 py-3.5">
          <div className="flex items-center gap-1.5" aria-label="Tour progress">
            {ONBOARDING_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                aria-current={idx === stepIdx ? "step" : undefined}
                onClick={() => goToStep(idx)}
                className={cn(
                  "h-2.5 rounded-full transition-all",
                  idx === stepIdx ? "w-6 bg-primary" : "w-2.5 bg-border hover:bg-primary/50",
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {isFirst ? (
              <button
                type="button"
                onClick={handleSkip}
                className="rounded-full px-3 py-1.5 text-xs font-bold text-muted-foreground hover:bg-muted"
              >
                Skip tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIdx - 1)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-bold hover:bg-muted"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90"
              >
                Start reading!
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIdx + 1)}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90"
              >
                Next <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
