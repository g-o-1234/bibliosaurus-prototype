import { CheckCircle2, RotateCw, Sparkles, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar } from "@/components/brand";
import { Button } from "@/components/ui/button";
import type { VocabCollection, VocabEntry } from "@/lib/guest-store";
import { getWordSpeechLang } from "@/lib/lex";
import { buildContextualExercise, buildVocabularyProgressSummary } from "@/lib/vocabulary-notebook";
import { cn } from "@/lib/utils";

export function FlashcardReviewPanel({
  entries,
  onReview,
  onSpeak,
}: {
  entries: VocabEntry[];
  onReview: (id: string, remembered: boolean, markFamiliar: boolean) => void;
  onSpeak: (word: string, lang?: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionDone, setSessionDone] = useState(0);
  const [sessionGotIt, setSessionGotIt] = useState(0);

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl bg-muted/50 p-5 text-sm text-muted-foreground">
        No words match this filter for flashcards. Save a few words or switch collections above to
        practice.
      </div>
    );
  }

  const safeIdx = index % entries.length;
  const current = entries[safeIdx]!;
  const speechLang = getWordSpeechLang(current.sourceLang);

  function handleRate(remembered: boolean) {
    onReview(current.id, remembered, remembered && (current.correctCount ?? 0) >= 1);
    setSessionDone((n) => n + 1);
    if (remembered) setSessionGotIt((n) => n + 1);
    setFlipped(false);
    setIndex((i) => (i + 1) % entries.length);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">
          Card {safeIdx + 1} of {entries.length}
        </span>
        {sessionDone > 0 && (
          <span className="font-semibold text-primary tabular-nums">
            Session: {sessionGotIt}/{sessionDone} recalled
          </span>
        )}
      </div>

      <div
        className={cn(
          "flex min-h-[14rem] flex-col justify-between rounded-3xl border-2 p-6 text-center transition",
          flipped ? "border-primary/50 bg-primary/5" : "border-border bg-background",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {current.familiar ? "Familiar" : "Learning"}
          </span>
          <button
            type="button"
            onClick={() => onSpeak(current.word, speechLang)}
            aria-label={`Pronounce ${current.word}`}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-primary hover:bg-secondary"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden /> Listen
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="my-4 flex flex-1 flex-col items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={flipped ? "Show word front" : "Reveal meaning"}
        >
          {!flipped ? (
            <>
              <div dir="auto" className="font-display text-3xl font-bold text-foreground">
                {current.word}
              </div>
              {current.pronunciation && (
                <div className="text-sm text-muted-foreground">{current.pronunciation}</div>
              )}
              {(current.passage || current.example) && (
                <p dir="auto" className="mt-2 max-w-md text-xs italic text-muted-foreground">
                  “{current.passage ?? current.example}”
                </p>
              )}
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                <RotateCw className="h-3.5 w-3.5" aria-hidden /> Tap to reveal meaning
              </span>
            </>
          ) : (
            <div className="max-w-lg space-y-2">
              <div dir="auto" className="text-sm font-bold text-primary">
                {current.word} {current.pos ? `(${current.pos})` : ""}
              </div>
              <p dir="auto" className="text-lg font-semibold text-foreground">
                {current.definition}
              </p>
              {current.translation && current.translation !== current.definition && (
                <p dir="auto" className="text-sm text-muted-foreground">
                  Translation: <strong className="text-foreground">{current.translation}</strong>
                </p>
              )}
              {current.bookTitle && (
                <p className="pt-1 text-xs text-muted-foreground">
                  From {current.bookTitle}
                  {current.chapterTitle ? ` · ${current.chapterTitle}` : ""}
                  {current.pageNumber ? ` · p. ${current.pageNumber}` : ""}
                </p>
              )}
            </div>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {!flipped ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setFlipped(true)}
              className="rounded-full"
            >
              Show answer
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleRate(false)}
                className="rounded-full"
              >
                Still learning
              </Button>
              <Button
                type="button"
                onClick={() => handleRate(true)}
                className="rounded-full font-bold"
              >
                <CheckCircle2 className="mr-1 h-4 w-4" aria-hidden /> Got it!
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ContextualQuizPanel({
  entries,
  allEntries,
  onReview,
}: {
  entries: VocabEntry[];
  allEntries: VocabEntry[];
  onReview: (id: string, remembered: boolean) => void;
}) {
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);

  const safeIdx = entries.length > 0 ? step % entries.length : 0;
  const exercise = useMemo(() => {
    if (entries.length === 0) return null;
    const target = entries[safeIdx]!;
    return buildContextualExercise(target, allEntries, step);
  }, [entries, allEntries, safeIdx, step]);

  if (!exercise) {
    return (
      <div className="rounded-2xl bg-muted/50 p-5 text-sm text-muted-foreground">
        Save at least one word to try contextual fill-in-the-blank practice.
      </div>
    );
  }

  const isCorrect = selected === exercise.correctAnswer;

  function handleChoose(choice: string) {
    if (selected !== null || !exercise) return;
    setSelected(choice);
    const right = choice === exercise.correctAnswer;
    setAnswered((n) => n + 1);
    if (right) setScore((n) => n + 1);
    onReview(exercise.entry.id, right);
  }

  function handleNext() {
    setSelected(null);
    setStep((s) => s + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {exercise.usedRealPassage ? "From your saved reading passage" : "Meaning check"} · Word{" "}
          {safeIdx + 1} of {entries.length}
        </span>
        {answered > 0 && (
          <span className="font-semibold text-primary tabular-nums">
            Score: {score}/{answered}
          </span>
        )}
      </div>

      <div className="space-y-4 rounded-3xl border border-border bg-background p-5">
        <p dir="auto" className="text-base leading-relaxed text-foreground">
          {exercise.promptSentence}
        </p>
        {exercise.entry.bookTitle && (
          <p className="text-xs text-muted-foreground">
            {exercise.entry.bookTitle}
            {exercise.entry.chapterTitle ? ` · ${exercise.entry.chapterTitle}` : ""}
            {exercise.entry.pageNumber ? ` · p. ${exercise.entry.pageNumber}` : ""}
          </p>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          {exercise.options.map((opt) => {
            const isPicked = selected === opt;
            const isRightOpt = opt === exercise.correctAnswer;
            return (
              <button
                key={opt}
                type="button"
                disabled={selected !== null}
                onClick={() => handleChoose(opt)}
                dir="auto"
                className={cn(
                  "rounded-2xl border-2 px-4 py-2.5 text-left text-sm font-semibold transition",
                  selected === null
                    ? "border-border bg-card hover:border-primary/60"
                    : isRightOpt
                      ? "border-primary bg-primary/10 text-primary"
                      : isPicked
                        ? "border-destructive bg-destructive/10 text-destructive"
                        : "border-border/50 opacity-60",
                )}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {selected !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
            <div className="text-sm">
              {isCorrect ? (
                <p className="font-semibold text-primary">
                  <Sparkles className="mr-1 inline h-4 w-4" aria-hidden /> Nice match! “
                  {exercise.entry.word}” — {exercise.entry.definition}
                </p>
              ) : (
                <p className="text-foreground">
                  Close! The word here is <strong>{exercise.entry.word}</strong> (
                  {exercise.entry.definition}).
                </p>
              )}
            </div>
            <Button type="button" size="sm" onClick={handleNext} className="rounded-full font-bold">
              Next word →
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function VocabularyProgressPanel({
  entries,
  collections,
}: {
  entries: VocabEntry[];
  collections: VocabCollection[];
}) {
  const stats = useMemo(
    () => buildVocabularyProgressSummary(entries, collections),
    [entries, collections],
  );
  const maxBar = Math.max(1, ...stats.weeklyActivity.map((w) => Math.max(w.saved, w.reviewed)));

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="text-2xl font-bold tabular-nums">{stats.totalWords}</div>
          <div className="text-xs text-muted-foreground">Words saved</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="text-2xl font-bold text-primary tabular-nums">{stats.familiarWords}</div>
          <div className="text-xs text-muted-foreground">Marked familiar</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="text-2xl font-bold tabular-nums">{stats.totalReviews}</div>
          <div className="text-xs text-muted-foreground">Practice reviews</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="text-2xl font-bold tabular-nums">
            {stats.totalReviews > 0 ? `${stats.accuracyPercent}%` : "—"}
          </div>
          <div className="text-xs text-muted-foreground">Review recall</div>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-border bg-background p-4">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="font-semibold">Familiarity progress</span>
          <span className="text-xs font-bold text-primary tabular-nums">
            {stats.familiarWords}/{stats.totalWords} ({stats.masteryPercent}%)
          </span>
        </div>
        <Bar value={stats.masteryPercent} className="h-2.5" />
        <p className="text-xs text-muted-foreground">
          {stats.wordsWithPassage} saved with book passages · {stats.collectionsCount}{" "}
          {stats.collectionsCount === 1 ? "collection" : "collections"}
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
        <h3 className="text-sm font-semibold">4-week activity</h3>
        <div className="grid grid-cols-4 gap-3">
          {stats.weeklyActivity.map((bucket) => (
            <div key={bucket.label} className="flex flex-col items-center gap-1.5">
              <div className="flex h-24 w-full items-end justify-center gap-1.5">
                <div
                  title={`${bucket.saved} saved`}
                  style={{ height: `${Math.max(4, Math.round((bucket.saved / maxBar) * 100))}%` }}
                  className={cn(
                    "w-4 rounded-t-md transition-all",
                    bucket.saved > 0 ? "bg-primary" : "bg-muted",
                  )}
                />
                <div
                  title={`${bucket.reviewed} reviewed`}
                  style={{
                    height: `${Math.max(4, Math.round((bucket.reviewed / maxBar) * 100))}%`,
                  }}
                  className={cn(
                    "w-4 rounded-t-md transition-all",
                    bucket.reviewed > 0 ? "bg-egg-foreground/70" : "bg-muted/70",
                  )}
                />
              </div>
              <span className="text-center text-[10px] font-medium text-muted-foreground">
                {bucket.label}
              </span>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {bucket.saved}s · {bucket.reviewed}r
              </span>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-primary" aria-hidden /> Saved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-egg-foreground/70" aria-hidden /> Reviewed
          </span>
        </div>
      </div>
    </div>
  );
}
