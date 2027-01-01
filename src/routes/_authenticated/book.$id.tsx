import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  Check,
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  Languages,
  Loader2,
  Trash2,
  WifiOff,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Cover } from "@/components/BookCard";
import { BookInfoContent } from "@/components/BookInfoContent";
import { RelatedBooksSection } from "@/components/RelatedBooksSection";
import { loadClientBookText } from "@/lib/book-text-client";
import { normalizeTitle } from "@/lib/book-display";
import { classifyBookReadingLevel } from "@/lib/reading-level";
import { checkOfflineEligibility, formatByteSize } from "@/lib/offline-books";
import { useBackNavigation } from "@/hooks/use-back-navigation";
import { useOfflineBooks, useOnlineStatus } from "@/hooks/use-offline";
import {
  addBookToCollection,
  createCollection,
  getCollections,
  isFavoriteBook,
  removeBookFromCollection,
  toggleFavoriteBook,
  type CustomCollection,
} from "@/lib/guest-store";
import { Card, EmptyState, Spinner } from "@/components/brand";
import {
  authorsOf,
  contributorsByRole,
  coverOf,
  fetchBook,
  languageLabel,
  readableFormat,
  shortSubjects,
} from "@/lib/gutendex";
import {
  removeFromShelf,
  setShelf,
  useProgressList,
  useRefreshMe,
  useUserBooks,
} from "@/hooks/use-data";

export const Route = createFileRoute("/_authenticated/book/$id")({
  head: () => ({
    meta: [
      { title: "Book details — Bibliosaurus" },
      { property: "og:title", content: "Book details — Bibliosaurus" },
      { name: "description", content: "Book details, subjects, and reading options." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Book details, subjects, and reading options." },
    ],
  }),
  component: BookDetail,
});

function BookDetail() {
  const { id } = Route.useParams();
  const bookId = Number(id);
  const back = useBackNavigation();
  const q = useQuery({
    queryKey: ["gutendex-book", bookId],
    queryFn: () => fetchBook(bookId),
    staleTime: 60 * 60_000,
    enabled: bookId > 0,
    retry: 1,
  });
  const textInfoQuery = useQuery({
    queryKey: ["book-text", bookId],
    queryFn: () => loadClientBookText(bookId),
    staleTime: Infinity,
    enabled: bookId > 0,
    retry: 0,
  });
  const { data: shelf } = useUserBooks();
  const { data: progress } = useProgressList();
  const refresh = useRefreshMe();
  const [favorited, setFavorited] = useState(false);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [newColName, setNewColName] = useState("");
  const [showNewCol, setShowNewCol] = useState(false);
  const isOnline = useOnlineStatus();
  const { offlineBooks, savingBookId, isOffline, saveOffline, removeOffline } = useOfflineBooks();

  useEffect(() => {
    setFavorited(isFavoriteBook(bookId));
    setCollections(getCollections());
  }, [bookId]);

  if (q.isPending) return <Spinner label="Opening the book…" />;
  if (q.isError)
    return (
      <EmptyState
        title="Book not found"
        body={q.error.message}
        action={
          <button
            type="button"
            onClick={back.goBack}
            className="cursor-pointer font-bold text-primary hover:underline"
          >
            Back to {back.label}
          </button>
        }
      />
    );

  const b = q.data;
  const display = normalizeTitle(b.title);
  const roles = contributorsByRole(b);
  const ref = {
    id: b.id,
    title: b.title,
    authors: authorsOf(b),
    cover: coverOf(b),
    subjects: b.subjects,
  };
  const entry = shelf?.find((s) => s.book_id === b.id);
  const prog = progress?.find((p) => p.book_id === b.id);
  const fmt = readableFormat(b);
  const readingLevel = classifyBookReadingLevel(b);
  const savedOfflineRecord = offlineBooks.find((item) => item.id === b.id);
  const bookSavedOffline = isOffline(b.id);
  const offlineEligibility = checkOfflineEligibility(b, {
    hasText: textInfoQuery.data?.ok ?? undefined,
    licenseSummary: textInfoQuery.data?.ok ? textInfoQuery.data.info.licenseSummary : undefined,
  });

  async function handleToggleOffline() {
    if (bookSavedOffline) {
      await removeOffline(b.id);
      toast("Removed from offline reading.");
      return;
    }
    if (!offlineEligibility.allowed) {
      toast.error(offlineEligibility.reason);
      return;
    }
    try {
      const loaded = textInfoQuery.data?.ok ? textInfoQuery.data : await loadClientBookText(b.id);
      if (!loaded.ok) {
        toast.error(loaded.error || "Book text is not available for offline reading.");
        return;
      }
      const saved = await saveOffline(b, {
        text: loaded.text,
        format: loaded.format,
        source: loaded.source,
        info: loaded.info,
      });
      toast.success(`Saved for offline reading (${formatByteSize(saved.byteSize)}).`);
    } catch (err) {
      toast.error((err as Error).message || "Could not save book offline.");
    }
  }

  async function shelve(status: "want" | "saved" | "reading" | "completed") {
    try {
      await setShelf(ref, status);
      toast.success(
        status === "want"
          ? "Moved to Want to Read"
          : status === "completed"
            ? "Moved to Completed"
            : status === "saved"
              ? "Saved to your library"
              : "Moved to Currently Reading",
      );
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function handleToggleCollection(col: CustomCollection) {
    const inCol = col.books.some((item) => item.id === b.id);
    if (inCol) {
      setCollections(removeBookFromCollection(col.id, b.id));
      toast(`Removed from “${col.name}”`);
    } else {
      setCollections(addBookToCollection(col.id, ref));
      toast.success(`Added to “${col.name}”`);
    }
  }

  function handleQuickCreateCollection(e: FormEvent) {
    e.preventDefault();
    try {
      const { created } = createCollection(newColName);
      const next = addBookToCollection(created.id, ref);
      setCollections(next);
      setNewColName("");
      setShowNewCol(false);
      toast.success(`Created “${created.name}” and added this book!`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }
  async function remove() {
    await removeFromShelf(b.id);
    toast("Removed from your library");
    refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={back.goBack}
        aria-label={`Back to ${back.label}`}
        className="mb-4 inline-flex cursor-pointer items-center gap-1 font-bold text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> {back.label}
      </button>
      <div className="grid gap-8 md:grid-cols-[260px_1fr]">
        <div className="mx-auto w-48 md:w-full">
          <Cover src={ref.cover} title={b.title} authors={ref.authors} subjects={b.subjects} />
        </div>
        <div>
          <h1 className="break-words text-3xl font-bold sm:text-4xl">{display.title}</h1>
          {display.subtitle && (
            <p className="mt-1 text-xl font-display text-muted-foreground">{display.subtitle}</p>
          )}
          <p className="mt-1 text-lg text-muted-foreground">by {ref.authors}</p>
          {(roles.illustrators.length > 0 ||
            roles.translators.length > 0 ||
            roles.editors.length > 0 ||
            roles.others.length > 0) && (
            <p className="mt-1 text-sm text-muted-foreground">
              {[
                roles.illustrators.length > 0
                  ? `Illustrated by ${roles.illustrators.join(", ")}`
                  : null,
                roles.translators.length > 0
                  ? `Translated by ${roles.translators.join(", ")}`
                  : null,
                roles.editors.length > 0 ? `Edited by ${roles.editors.join(", ")}` : null,
                roles.others.length > 0 ? `With ${roles.others.join(", ")}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          {b.canonical_id && b.canonical_id !== b.id && (
            <p className="mt-2 text-sm text-muted-foreground">
              Viewing alternate edition #{b.id} ·{" "}
              <Link
                to="/book/$id"
                params={{ id: String(b.canonical_id) }}
                className="font-bold text-primary underline"
              >
                Open primary edition #{b.canonical_id}
              </Link>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 font-semibold">
              <Languages className="h-4 w-4" />
              {b.languages.map(languageLabel).join(", ")}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 font-semibold text-secondary-foreground">
              {readingLevel.badge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 font-semibold">
              <Download className="h-4 w-4" />
              {b.download_count.toLocaleString()} downloads
            </span>
            {prog && (
              <span className="rounded-full bg-secondary px-3 py-1 font-semibold">
                {Math.round(Number(prog.percent))}% read
              </span>
            )}
            {bookSavedOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sage/70 px-3 py-1 font-semibold text-secondary-foreground">
                <HardDrive className="h-4 w-4" aria-hidden />
                Saved offline
                {savedOfflineRecord ? ` · ${formatByteSize(savedOfflineRecord.byteSize)}` : ""}
              </span>
            )}
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-3 py-1 font-semibold text-amber-950">
                <WifiOff className="h-4 w-4" aria-hidden /> Offline
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {fmt ? (
              <Link
                to="/read/$id"
                params={{ id: String(b.id) }}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-lg font-bold text-primary-foreground shadow-[var(--shadow-pop)]"
              >
                <BookOpen className="h-5 w-5" /> {prog ? "Continue reading" : "Start reading"}
              </Link>
            ) : (
              <p className="rounded-2xl bg-muted px-4 py-3 text-sm">
                Sorry — this book has no format Bibliosaurus can display yet.
              </p>
            )}
            <button
              type="button"
              disabled={savingBookId === b.id || (!bookSavedOffline && !offlineEligibility.allowed)}
              title={
                !bookSavedOffline && !offlineEligibility.allowed
                  ? offlineEligibility.reason
                  : undefined
              }
              onClick={() => void handleToggleOffline()}
              className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-3 font-bold transition disabled:cursor-not-allowed disabled:opacity-55 ${
                bookSavedOffline
                  ? "border-primary bg-sage/40 text-foreground hover:border-destructive hover:text-destructive"
                  : "border-border bg-card hover:border-primary"
              }`}
            >
              {savingBookId === b.id ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Saving offline…
                </>
              ) : bookSavedOffline ? (
                <>
                  <HardDrive className="h-4 w-4" aria-hidden /> Remove offline
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden /> Save offline
                </>
              )}
            </button>
            <button
              type="button"
              aria-pressed={favorited}
              onClick={() => {
                const res = toggleFavoriteBook({
                  id: b.id,
                  title: b.title,
                  authors: ref.authors,
                  cover: ref.cover,
                  subjects: b.subjects,
                });
                setFavorited(res.favorited);
                toast.success(res.favorited ? "Added to Favorites ❤️" : "Removed from Favorites");
              }}
              className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-3 font-bold transition ${
                favorited
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card hover:border-primary"
              }`}
            >
              <Heart className={`h-4 w-4 ${favorited ? "fill-current" : ""}`} />
              {favorited ? "Favorited" : "Favorite"}
            </button>
            {entry?.status !== "reading" && (
              <button
                onClick={() => shelve("reading")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-4 py-3 font-bold hover:border-primary"
              >
                Currently reading
              </button>
            )}
            {entry?.status !== "want" && (
              <button
                onClick={() => shelve("want")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-4 py-3 font-bold hover:border-primary"
              >
                Want to read
              </button>
            )}
            {entry?.status !== "completed" && (
              <button
                onClick={() => shelve("completed")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-4 py-3 font-bold hover:border-primary"
              >
                <Check className="h-4 w-4" /> Completed
              </button>
            )}
            {entry?.status !== "saved" && (
              <button
                onClick={() => shelve("saved")}
                className="inline-flex items-center gap-2 rounded-full border-2 border-border bg-card px-4 py-3 font-bold hover:border-primary"
              >
                <Bookmark className="h-4 w-4" /> Save
              </button>
            )}
            {entry && (
              <button
                onClick={remove}
                className="inline-flex items-center gap-2 rounded-full px-4 py-3 font-bold text-destructive hover:bg-muted"
              >
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            )}
          </div>
          {!bookSavedOffline && !offlineEligibility.allowed && (
            <p className="mt-2 text-xs text-muted-foreground">{offlineEligibility.reason}</p>
          )}
          {entry && (
            <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
              <Check className="h-4 w-4" /> On your shelf:{" "}
              {
                (
                  {
                    reading: "Currently reading",
                    want: "Want to read",
                    completed: "Completed",
                    saved: "Saved",
                  } as const
                )[entry.status as "reading"]
              }
            </p>
          )}

          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Collections:
              </span>
              {collections.map((col) => {
                const inCol = col.books.some((item) => item.id === b.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    aria-pressed={inCol}
                    onClick={() => handleToggleCollection(col)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      inCol
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:border-primary"
                    }`}
                  >
                    {inCol ? <Check className="h-3 w-3" aria-hidden /> : "+"} {col.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowNewCol((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs font-semibold text-primary hover:border-primary"
              >
                <FolderPlus className="h-3 w-3" aria-hidden /> New collection
              </button>
            </div>
            {showNewCol && (
              <form onSubmit={handleQuickCreateCollection} className="flex flex-wrap gap-2">
                <input
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  maxLength={50}
                  required
                  placeholder="Collection name…"
                  aria-label="New collection name"
                  className="rounded-full border border-input bg-card px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                >
                  Create & add
                </button>
              </form>
            )}
          </div>

          {b.summaries?.[0] && (
            <Card className="mt-6">
              <h2 className="text-lg font-semibold">About this book</h2>
              <p className="mt-1 text-sm text-muted-foreground">{b.summaries[0]}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Summary provided by the catalog and may be computer-generated.
              </p>
            </Card>
          )}

          {b.subjects.length > 0 && (
            <div className="mt-6">
              <h2 className="text-lg font-semibold">Topics</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {shortSubjects(b.subjects, 8).map((s) => (
                  <Link
                    key={s}
                    to="/explore"
                    search={{ topic: s }}
                    className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground hover:bg-sage"
                  >
                    {s}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <Card className="mt-6">
            <h2 className="text-lg font-semibold">Book Information &amp; Licensing</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Digitization credits, proofreading acknowledgments, transcriber&apos;s notes, and
              required legal notices are kept here so the reading text stays clean.
            </p>
            <div className="mt-3">
              <BookInfoContent
                book={b}
                bookId={b.id}
                sourceInfo={textInfoQuery.data?.ok ? textInfoQuery.data.info : undefined}
                readingLevelBadge={readingLevel.badge}
              />
            </div>
            {b.alternate_editions && b.alternate_editions.length > 0 && (
              <p className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Other Grouped Editions:</span>{" "}
                {b.alternate_editions.slice(0, 6).map((alt, i) => (
                  <span key={alt.id}>
                    {i > 0 ? ", " : ""}
                    <Link
                      to="/book/$id"
                      params={{ id: String(alt.id) }}
                      className="font-semibold text-primary underline"
                    >
                      #{alt.id} ({normalizeTitle(alt.title).title})
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </Card>
        </div>
      </div>

      <RelatedBooksSection book={b} />
    </div>
  );
}
