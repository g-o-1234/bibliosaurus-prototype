import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookMarked, BookOpen, Languages, Loader2, Search, Trash2, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, LexSays, PageHeader } from "@/components/brand";
import { ENCOURAGEMENTS } from "@/lib/game";
import { lookupWord } from "@/lib/lex.functions";
import { WORD_LANGUAGES, type WordResult } from "@/lib/lex";
import { cachedResource, saveResource } from "@/lib/resource-cache";
import {
  getVocabulary,
  hasSavedVocabWord,
  removeVocabularyWord,
  saveVocabularyWord,
  type VocabEntry,
} from "@/lib/guest-store";

export const Route = createFileRoute("/_authenticated/lex")({
  head: () => ({
    meta: [
      { title: "Ask Lex — Bibliosaurus" },
      { property: "og:title", content: "Ask Lex — Bibliosaurus" },
      {
        name: "description",
        content:
          "Explore word meanings, translations, and your saved vocabulary notebook with Lex.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content:
          "Explore word meanings, translations, and your saved vocabulary notebook with Lex.",
      },
    ],
  }),
  component: LexPage,
});

function speak(word: string, lang = "en-US") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    toast("Audio pronunciation is not supported in this browser.");
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = lang;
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
  const [notebookFilter, setNotebookFilter] = useState("");

  useEffect(() => {
    setNotebook(getVocabulary());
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

  const filteredNotebook = useMemo(() => {
    const q = notebookFilter.trim().toLowerCase();
    if (!q) return notebook;
    return notebook.filter(
      (entry) =>
        entry.word.toLowerCase().includes(q) ||
        entry.definition.toLowerCase().includes(q) ||
        (entry.translation ?? "").toLowerCase().includes(q),
    );
  }, [notebook, notebookFilter]);

  function handleSaveCurrent() {
    if (!result?.ok || !activeWord) return;
    const updated = saveVocabularyWord({
      word: activeWord,
      definition: def?.definition ?? result.translation ?? "",
      pos: def?.pos,
      pronunciation: def?.pronunciation,
      example: def?.example,
      translation: result.translation,
    });
    setNotebook(updated);
    toast.success(`Saved “${activeWord}” to your Vocabulary Notebook!`);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ask Lex & Vocabulary Notebook"
        subtitle="Look up tricky words, hear how they sound, and save them for later."
      />
      <LexSays>{tip}</LexSays>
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
                <h2 className="mt-1 break-words text-2xl font-bold">{result.translation}</h2>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => speak(request?.word ?? "", request?.from ?? "en")}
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <BookMarked className="h-5 w-5 text-primary" aria-hidden />
              Vocabulary Notebook ({notebook.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Tap any word while reading or look up a word above to save it locally in this browser.
            </p>
          </div>
          {notebook.length > 0 && (
            <input
              value={notebookFilter}
              onChange={(e) => setNotebookFilter(e.target.value)}
              placeholder="Filter saved words…"
              aria-label="Filter vocabulary notebook"
              className="rounded-full border-2 border-input bg-card px-3 py-1.5 text-sm"
            />
          )}
        </div>

        {notebook.length === 0 ? (
          <EmptyState
            title="Your Vocabulary Notebook is empty"
            body="Tap unfamiliar words inside the reader or search above to save definitions and examples here."
          />
        ) : filteredNotebook.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved words match “{notebookFilter}”.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {filteredNotebook.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-background/60 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold">
                        {entry.word}{" "}
                        {entry.pos && (
                          <span className="text-xs font-normal italic text-muted-foreground">
                            {entry.pos}
                          </span>
                        )}
                      </h3>
                      {entry.pronunciation && (
                        <p className="text-xs text-muted-foreground">{entry.pronunciation}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Pronounce ${entry.word}`}
                        onClick={() => speak(entry.word)}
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
                  <p className="mt-2 text-sm">{entry.definition}</p>
                  {entry.example && (
                    <p className="mt-1.5 text-xs italic text-muted-foreground">“{entry.example}”</p>
                  )}
                </div>
                {entry.bookId && entry.bookTitle && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    From{" "}
                    <Link
                      to="/book/$id"
                      params={{ id: String(entry.bookId) }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {entry.bookTitle}
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
