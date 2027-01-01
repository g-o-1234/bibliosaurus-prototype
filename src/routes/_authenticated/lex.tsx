import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Award,
  BookMarked,
  BookOpen,
  Check,
  FolderPlus,
  Languages,
  Loader2,
  Search,
  Trash2,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Bar, Card, EmptyState, LexSays, PageHeader } from "@/components/brand";
import {
  ContextualQuizPanel,
  FlashcardReviewPanel,
  VocabularyProgressPanel,
} from "@/components/VocabularyReviewPanel";
import { useReadingChallenges } from "@/hooks/use-challenges";
import { ENCOURAGEMENTS } from "@/lib/game";
import { lookupWord } from "@/lib/lex.functions";
import { getWordSpeechLang, WORD_LANGUAGES, type WordResult } from "@/lib/lex";
import { cachedResource, saveResource } from "@/lib/resource-cache";
import {
  createVocabCollection,
  deleteVocabCollection,
  getVocabCollections,
  getVocabulary,
  hasSavedVocabWord,
  recordVocabularyReview,
  removeVocabularyWord,
  saveVocabularyWord,
  setVocabularyFamiliar,
  toggleWordInVocabCollection,
  type VocabCollection,
  type VocabEntry,
} from "@/lib/guest-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/lex")({
  head: () => ({
    meta: [
      { title: "Ask Lex — Bibliosaurus" },
      { property: "og:title", content: "Ask Lex — Bibliosaurus" },
      {
        name: "description",
        content:
          "Explore word meanings, translations across 13 languages, collections, flashcards, and your saved vocabulary notebook with Lex.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content:
          "Explore word meanings, translations across 13 languages, collections, flashcards, and your saved vocabulary notebook with Lex.",
      },
    ],
  }),
  component: LexPage,
});

type NotebookTab = "words" | "flashcards" | "quiz" | "progress";
type StatusFilter = "all" | "learning" | "familiar";

function speak(word: string, langCode = "en") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    toast("Audio pronunciation is not supported in this browser.");
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = langCode.includes("-") ? langCode : getWordSpeechLang(langCode);
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch {
    toast("Audio pronunciation unavailable right now.");
  }
}

function LexPage() {
  const [w, setW] = useState("");
  const [mode, setMode] = useState<"define" | "translate">("define");
  const [from, setFrom] = useState("en");
  const [to, setTo] = useState("es");
  const [request, setRequest] = useState<{
    word: string;
    mode: "define" | "translate";
    from: string;
    to: string;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notebook, setNotebook] = useState<VocabEntry[]>([]);
  const [collections, setCollections] = useState<VocabCollection[]>([]);
  const [notebookTab, setNotebookTab] = useState<NotebookTab>("words");
  const [notebookFilter, setNotebookFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [showNewCollection, setShowNewCollection] = useState(false);
  const challenges = useReadingChallenges();

  useEffect(() => {
    const sync = () => {
      setNotebook(getVocabulary());
      setCollections(getVocabCollections());
    };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const call = useServerFn(lookupWord);
  const query = useQuery({
    queryKey: ["lex", request],
    enabled: request !== null,
    staleTime: 7 * 24 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if (!request) throw new Error("Enter a word.");
      const key = "lex:" + JSON.stringify(request);
      const saved = cachedResource<WordResult>(key);
      if (saved && Date.now() - saved.at < 7 * 24 * 60 * 60_000) return saved.value;
      let result: WordResult;
      try {
        const qs = new URLSearchParams(request);
        const httpRes = await fetch(`/api/lex?${qs.toString()}`);
        if (httpRes.ok) {
          result = (await httpRes.json()) as WordResult;
        } else {
          result = await call({ data: request });
        }
      } catch {
        result = await call({ data: request });
      }
      if (result.ok) saveResource(key, result);
      return result;
    },
  });
  const result = query.data;
  const def = result?.ok ? result.definition : undefined;
  const loading = request !== null && query.isFetching;
  const tip = ENCOURAGEMENTS[new Date().getDate() % ENCOURAGEMENTS.length];

  const activeWord = def?.word ?? request?.word ?? "";
  const isSaved = activeWord ? hasSavedVocabWord(activeWord) : false;

  const familiarCount = useMemo(() => notebook.filter((e) => e.familiar).length, [notebook]);

  const filteredNotebook = useMemo(() => {
    const q = notebookFilter.trim().toLowerCase();
    return notebook.filter((entry) => {
      if (statusFilter === "familiar" && !entry.familiar) return false;
      if (statusFilter === "learning" && entry.familiar) return false;
      if (activeCollectionId && !entry.collectionIds?.includes(activeCollectionId)) return false;
      if (!q) return true;
      return (
        entry.word.toLowerCase().includes(q) ||
        entry.definition.toLowerCase().includes(q) ||
        (entry.translation?.toLowerCase().includes(q) ?? false) ||
        (entry.passage?.toLowerCase().includes(q) ?? false) ||
        (entry.bookTitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [notebook, notebookFilter, statusFilter, activeCollectionId]);

  function handleSaveCurrent() {
    if (!result?.ok || !activeWord) return;
    const updated = saveVocabularyWord({
      word: activeWord,
      definition: def?.definition ?? result.translation ?? "",
      pos: def?.pos,
      pronunciation: def?.pronunciation,
      example: def?.example,
      translation: result.translation,
      sourceLang: request?.from ?? "en",
      targetLang: request?.to ?? "en",
      ...(activeCollectionId ? { collectionIds: [activeCollectionId] } : {}),
    });
    setNotebook(updated);
    challenges.refresh();
    toast.success(`Saved “${activeWord}” to your Vocabulary Notebook!`);
  }

  function handleCreateCollection(e: FormEvent) {
    e.preventDefault();
    try {
      const { created, collections: next } = createVocabCollection(newCollectionName);
      setCollections(next);
      setNewCollectionName("");
      setShowNewCollection(false);
      setActiveCollectionId(created.id);
      toast.success(`Created collection “${created.name}”.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create collection.");
    }
  }

  function handleDeleteCollection(col: VocabCollection) {
    const res = deleteVocabCollection(col.id);
    setCollections(res.collections);
    setNotebook(res.vocabulary);
    if (activeCollectionId === col.id) setActiveCollectionId(null);
    toast(`Deleted collection “${col.name}”. Words were kept in your notebook.`);
  }

  function handleToggleFamiliar(entry: VocabEntry) {
    const nextState = !entry.familiar;
    setNotebook(setVocabularyFamiliar(entry.id, nextState));
    toast(
      nextState ? `Marked “${entry.word}” as familiar!` : `Moved “${entry.word}” back to learning.`,
    );
  }

  function handleReview(id: string, remembered: boolean, markFamiliar = false) {
    setNotebook(recordVocabularyReview(id, remembered, markFamiliar));
  }

  function look(e: FormEvent) {
    e.preventDefault();
    const word = w.trim().toLowerCase();
    if (!/^[\p{L}\p{M}'’-]{1,60}$/u.test(word))
      return setErr("Type one word, without spaces or numbers.");
    if (mode === "define" && !/^[a-z'’-]+$/i.test(word))
      return setErr("Type an English word, or choose Translate.");
    if (mode === "translate" && from === to) return setErr("Choose two different languages.");
    setErr(null);
    const next = {
      word,
      mode,
      from: mode === "define" ? "en" : from,
      to: mode === "define" ? "en" : to,
    };
    if (
      JSON.stringify(request) === JSON.stringify(next) &&
      (query.isError || (result && !result.ok))
    )
      query.refetch();
    else setRequest(next);
  }

  const vocabChallenge =
    challenges.challenges.find((c) => c.id === "weekly_word_collector" && c.joined) ??
    challenges.challenges.find((c) => c.id === "monthly_word_bank" && c.joined);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ask Lex & Vocabulary Notebook"
        subtitle="Look up words, translate across all Lex languages, organize collections, and review at your own pace."
      />
      <LexSays>{tip}</LexSays>

      <Card className="flex flex-wrap items-center justify-between gap-4 py-3.5">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Trophy className="h-4 w-4 text-egg-foreground" aria-hidden />
            {challenges.earnedBadges.length}/{challenges.badges.length} milestone badges
          </span>
          {vocabChallenge ? (
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <Award className="h-4 w-4 text-primary" aria-hidden />
              <span>
                <strong className="text-foreground">{vocabChallenge.title}:</strong>{" "}
                {vocabChallenge.current}/{vocabChallenge.target} {vocabChallenge.unitLabel}
              </span>
              <div className="w-20">
                <Bar value={vocabChallenge.percent} className="h-2" />
              </div>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              {challenges.joinedChallenges.length > 0
                ? `${challenges.joinedChallenges.length} active reading ${challenges.joinedChallenges.length === 1 ? "challenge" : "challenges"}`
                : "Optional word & reading challenges waiting in Achievements"}
            </span>
          )}
        </div>
        <Link to="/achievements" className="text-xs font-bold text-primary hover:underline">
          View challenges & badges →
        </Link>
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Word helper mode">
          <Button
            variant={mode === "define" ? "default" : "outline"}
            aria-pressed={mode === "define"}
            onClick={() => {
              setMode("define");
              setRequest(null);
              setErr(null);
            }}
            className="rounded-full"
          >
            <BookOpen aria-hidden />
            Meaning
          </Button>
          <Button
            variant={mode === "translate" ? "default" : "outline"}
            aria-pressed={mode === "translate"}
            onClick={() => {
              setMode("translate");
              setRequest(null);
              setErr(null);
            }}
            className="rounded-full"
          >
            <Languages aria-hidden />
            Translate
          </Button>
        </div>
        <form onSubmit={look} className="space-y-3">
          {mode === "translate" && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-semibold">
                From
                <select
                  aria-label="Source language"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setRequest(null);
                  }}
                  className="mt-1 block w-full rounded-full border-2 border-input bg-card px-3 py-2"
                >
                  {WORD_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                To
                <select
                  aria-label="Target language"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setRequest(null);
                  }}
                  className="mt-1 block w-full rounded-full border-2 border-input bg-card px-3 py-2"
                >
                  {WORD_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={w}
              onChange={(e) => setW(e.target.value)}
              maxLength={60}
              dir="auto"
              placeholder="Type a tricky word…"
              aria-label="Word"
              className="min-w-0 flex-1 rounded-full border-2 border-input bg-card px-4 py-2"
            />
            <Button type="submit" disabled={loading} className="rounded-full px-5 font-bold">
              {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}
              {mode === "define" ? "Explain" : "Translate word"}
            </Button>
          </div>
        </form>
        {loading && (
          <p role="status" className="mt-3 text-muted-foreground">
            Lex is {mode === "define" ? "looking up your word" : "finding a translation"}…
          </p>
        )}
        {(err || query.error || (result && !result.ok)) && (
          <div role="alert" className="mt-3 text-destructive">
            <p>{err ?? query.error?.message ?? (result && !result.ok ? result.message : "")}</p>
            {!err && (
              <Button
                variant="outline"
                onClick={() => query.refetch()}
                disabled={loading}
                className="mt-2 rounded-full"
              >
                Try again
              </Button>
            )}
          </div>
        )}
        {!loading && result?.ok && result.translation && (
          <div className="mt-4 rounded-2xl bg-secondary p-4" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">
                  {request?.word} · {WORD_LANGUAGES.find((l) => l.code === request?.to)?.label}
                </p>
                <h2 dir="auto" className="mt-1 break-words text-2xl font-bold">
                  {result.translation}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    speak(request?.word ?? "", getWordSpeechLang(request?.from ?? "en"))
                  }
                  className="rounded-full"
                >
                  <Volume2 className="h-4 w-4" aria-hidden /> Listen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isSaved ? "secondary" : "default"}
                  onClick={handleSaveCurrent}
                  className="rounded-full font-bold"
                >
                  <BookMarked className="h-4 w-4" aria-hidden />
                  {isSaved ? "Saved ✓" : "Save to Notebook"}
                </Button>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Translation from{" "}
              <a
                href="https://mymemory.translated.net/"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                MyMemory
              </a>
            </p>
          </div>
        )}
        {def && (
          <div className="mt-4 animate-pop rounded-2xl bg-secondary p-4" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-2xl font-bold">
                  {def.word} <span className="text-sm font-normal italic">{def.pos}</span>
                </h2>
                {def.pronunciation && (
                  <p className="mt-1 text-sm text-muted-foreground">{def.pronunciation}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => speak(def.word, "en-US")}
                  className="rounded-full"
                >
                  <Volume2 className="h-4 w-4" aria-hidden /> Listen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={isSaved ? "secondary" : "default"}
                  onClick={handleSaveCurrent}
                  className="rounded-full font-bold"
                >
                  <BookMarked className="h-4 w-4" aria-hidden />
                  {isSaved ? "Saved ✓" : "Save to Notebook"}
                </Button>
              </div>
            </div>
            <p className="mt-2">{def.definition}</p>
            {def.example && <p className="mt-2 text-sm italic">Example: “{def.example}”</p>}
            <p className="mt-3 text-xs text-muted-foreground">
              <a href={def.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                {def.source}
              </a>
              {def.licenseUrl && (
                <>
                  {" "}
                  ·{" "}
                  <a href={def.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                    License
                  </a>
                </>
              )}
            </p>
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <BookMarked className="h-5 w-5 text-primary" aria-hidden />
              Vocabulary Notebook ({notebook.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              {familiarCount} familiar · {notebook.length - familiarCount} still learning · stored
              locally in this browser
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Vocabulary notebook views"
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-muted/60 p-1"
          >
            {(
              [
                { id: "words", label: "Words" },
                { id: "flashcards", label: "Flashcards" },
                { id: "quiz", label: "Context quiz" },
                { id: "progress", label: "Progress" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={notebookTab === tab.id}
                onClick={() => setNotebookTab(tab.id)}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
                  notebookTab === tab.id
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Shared filters & collections bar (for Words, Flashcards, and Context Quiz) */}
        {notebook.length > 0 && notebookTab !== "progress" && (
          <div className="space-y-3 border-b border-border/70 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${notebook.length})` },
                    { id: "learning", label: `Learning (${notebook.length - familiarCount})` },
                    { id: "familiar", label: `Familiar (${familiarCount})` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={statusFilter === s.id}
                    onClick={() => setStatusFilter(s.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold transition",
                      statusFilter === s.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {notebookTab === "words" && (
                <input
                  value={notebookFilter}
                  onChange={(e) => setNotebookFilter(e.target.value)}
                  placeholder="Filter words or passages…"
                  aria-label="Filter vocabulary notebook"
                  className="rounded-full border-2 border-input bg-card px-3 py-1.5 text-xs"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={activeCollectionId === null}
                onClick={() => setActiveCollectionId(null)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                  activeCollectionId === null
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                All collections
              </button>
              {collections.map((col) => {
                const count = notebook.filter((e) => e.collectionIds?.includes(col.id)).length;
                const active = activeCollectionId === col.id;
                return (
                  <span key={col.id} className="inline-flex items-center">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveCollectionId(active ? null : col.id)}
                      className={cn(
                        "rounded-l-lg px-2.5 py-1 text-xs font-semibold transition",
                        active
                          ? "bg-primary/15 text-primary"
                          : "bg-muted/60 text-foreground/80 hover:bg-muted",
                      )}
                    >
                      {col.name} ({count})
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete collection ${col.name}`}
                      onClick={() => handleDeleteCollection(col)}
                      className={cn(
                        "rounded-r-lg px-1.5 py-1 text-xs text-muted-foreground transition hover:text-destructive",
                        active ? "bg-primary/15" : "bg-muted/60 hover:bg-muted",
                      )}
                    >
                      <X className="h-3 w-3" aria-hidden />
                    </button>
                  </span>
                );
              })}

              {showNewCollection ? (
                <form
                  onSubmit={handleCreateCollection}
                  className="inline-flex items-center gap-1.5"
                >
                  <input
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    maxLength={40}
                    placeholder="Collection name…"
                    aria-label="New vocabulary collection name"
                    className="w-36 rounded-lg border border-input bg-background px-2 py-1 text-xs"
                    autoFocus
                  />
                  <Button type="submit" size="sm" className="h-7 rounded-lg px-2.5 text-xs">
                    Add
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewCollection(false);
                      setNewCollectionName("");
                    }}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewCollection(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1 text-xs font-semibold text-primary hover:border-primary/60"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden />
                  New collection
                </button>
              )}
            </div>
          </div>
        )}

        {notebookTab === "progress" ? (
          <VocabularyProgressPanel entries={notebook} collections={collections} />
        ) : notebook.length === 0 ? (
          <EmptyState
            title="Your Vocabulary Notebook is empty"
            body="Tap unfamiliar words inside the reader or search above to save definitions, passages, and translations here."
          />
        ) : notebookTab === "flashcards" ? (
          <FlashcardReviewPanel
            entries={filteredNotebook}
            onReview={handleReview}
            onSpeak={speak}
          />
        ) : notebookTab === "quiz" ? (
          <ContextualQuizPanel
            entries={filteredNotebook}
            allEntries={notebook}
            onReview={(id, remembered) => handleReview(id, remembered, false)}
          />
        ) : filteredNotebook.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved words match your current filter.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {filteredNotebook.map((entry) => (
              <li
                key={entry.id}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border p-4 transition",
                  entry.familiar
                    ? "border-primary/40 bg-primary/5"
                    : "border-border bg-background/60",
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 dir="auto" className="font-display text-lg font-bold">
                        {entry.word}{" "}
                        {entry.pos && (
                          <span className="text-xs font-normal italic text-muted-foreground">
                            {entry.pos}
                          </span>
                        )}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {entry.pronunciation && <span>{entry.pronunciation}</span>}
                        {entry.sourceLang && entry.sourceLang !== "en" && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
                            {WORD_LANGUAGES.find((l) => l.code === entry.sourceLang)?.label ??
                              entry.sourceLang}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={
                          entry.familiar
                            ? `Mark ${entry.word} as still learning`
                            : `Mark ${entry.word} as familiar`
                        }
                        onClick={() => handleToggleFamiliar(entry)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition",
                          entry.familiar
                            ? "bg-primary/15 text-primary"
                            : "bg-muted text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Check className="h-3 w-3" aria-hidden />
                        {entry.familiar ? "Familiar" : "Mark familiar"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Pronounce ${entry.word}`}
                        onClick={() => speak(entry.word, getWordSpeechLang(entry.sourceLang))}
                        className="rounded-full p-1.5 text-primary hover:bg-secondary"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.word} from notebook`}
                        onClick={() => {
                          setNotebook(removeVocabularyWord(entry.id));
                          toast(`Removed “${entry.word}” from notebook.`);
                        }}
                        className="rounded-full p-1.5 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <p dir="auto" className="mt-2 text-sm">
                    {entry.definition}
                  </p>
                  {entry.translation && entry.translation !== entry.definition && (
                    <p dir="auto" className="mt-1 text-xs text-muted-foreground">
                      Translation: <strong className="text-foreground">{entry.translation}</strong>
                    </p>
                  )}
                  {entry.passage && (
                    <p
                      dir="auto"
                      className="mt-2 rounded-xl bg-muted/50 px-2.5 py-1.5 text-xs italic text-foreground/85"
                    >
                      Passage: “{entry.passage}”
                    </p>
                  )}
                  {entry.example && entry.example !== entry.passage && (
                    <p dir="auto" className="mt-1.5 text-xs italic text-muted-foreground">
                      Example: “{entry.example}”
                    </p>
                  )}
                </div>

                <div className="mt-3 space-y-2 border-t border-border/60 pt-2.5">
                  {collections.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      {collections.map((col) => {
                        const inCol = Boolean(entry.collectionIds?.includes(col.id));
                        return (
                          <button
                            key={col.id}
                            type="button"
                            aria-pressed={inCol}
                            onClick={() =>
                              setNotebook(toggleWordInVocabCollection(entry.id, col.id))
                            }
                            className={cn(
                              "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition",
                              inCol
                                ? "border-primary/50 bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {inCol ? "✓ " : "+ "}
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {entry.bookId && entry.bookTitle ? (
                        <>
                          From{" "}
                          <Link
                            to="/read/$id"
                            params={{ id: String(entry.bookId) }}
                            className="font-semibold text-primary hover:underline"
                          >
                            {entry.bookTitle}
                          </Link>
                          {entry.chapterTitle ? ` · ${entry.chapterTitle}` : ""}
                          {entry.pageNumber ? ` · p. ${entry.pageNumber}` : ""}
                        </>
                      ) : (
                        `Saved ${new Date(entry.savedAt).toLocaleDateString()}`
                      )}
                    </span>
                    {(entry.reviewCount ?? 0) > 0 && (
                      <span className="tabular-nums">
                        {entry.correctCount ?? 0}/{entry.reviewCount} recalled
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
