import { useQuery } from "@tanstack/react-query";
import {
  Compass,
  Heart,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingUp,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BookCard } from "@/components/BookCard";
import { Button } from "@/components/ui/button";
import { useProfile, useProgressList, useSessions, useUserBooks } from "@/hooks/use-data";
import { getFavorites } from "@/lib/guest-store";
import {
  authorsOf,
  buildBrowseUrl,
  catalogRetryDelay,
  coverOf,
  fetchPage,
  shouldRetryCatalog,
  type GBook,
} from "@/lib/gutendex";
import { AGE_RANGES, type AgeRange } from "@/lib/reading-level";
import {
  buildReaderTasteProfile,
  buildRecommendationShelves,
  getSavedReadingInterests,
  RECOMMENDATION_INTERESTS,
  saveReadingInterests,
  selectRecommendationTopics,
  type InterestId,
  type RecommendationShelf,
} from "@/lib/recommendations";
import { cn } from "@/lib/utils";

function shelfIcon(kind: RecommendationShelf["kind"]) {
  switch (kind) {
    case "because_you_enjoyed":
      return <Heart className="h-4 w-4 text-primary" aria-hidden />;
    case "selected_interests":
      return <Sparkles className="h-4 w-4 text-primary" aria-hidden />;
    case "explore_new":
      return <Compass className="h-4 w-4 text-primary" aria-hidden />;
    default:
      return <TrendingUp className="h-4 w-4 text-primary" aria-hidden />;
  }
}

export function RecommendationsSection({
  activeLanguage,
  activeAge,
  isFilteredBrowse,
}: {
  activeLanguage: string;
  activeAge: AgeRange | "";
  isFilteredBrowse: boolean;
}) {
  const { data: profile } = useProfile();
  const { data: userBooks } = useUserBooks();
  const { data: progressList } = useProgressList();
  const { data: sessions } = useSessions();

  const [selectedInterests, setSelectedInterests] = useState<InterestId[]>([]);
  const [favoriteTick, setFavoriteTick] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [collapsed, setCollapsed] = useState(isFilteredBrowse);

  // Sync collapse gently when the student toggles between browsing and searching
  useEffect(() => {
    setCollapsed(isFilteredBrowse);
  }, [isFilteredBrowse]);

  // Load saved interests for the active profile
  useEffect(() => {
    setSelectedInterests(getSavedReadingInterests(profile?.id));
  }, [profile?.id]);

  const favorites = useMemo(() => {
    void favoriteTick;
    return getFavorites();
  }, [favoriteTick]);

  const tasteProfile = useMemo(
    () =>
      buildReaderTasteProfile({
        shelfBooks: userBooks,
        progressList,
        sessions,
        favorites,
        selectedInterests,
        explicitAge: activeAge || null,
      }),
    [userBooks, progressList, sessions, favorites, selectedInterests, activeAge],
  );

  const topics = useMemo(() => selectRecommendationTopics(tasteProfile), [tasteProfile]);
  const queryLang = activeLanguage === "all" ? undefined : activeLanguage;
  const queryKey = useMemo(
    () => ["recommendations", queryLang ?? "all", tasteProfile.targetAge, topics.join(",")],
    [queryLang, tasteProfile.targetAge, topics],
  );

  const recQuery = useQuery({
    queryKey,
    enabled: !collapsed,
    staleTime: 20 * 60_000,
    gcTime: 60 * 60_000,
    retry: shouldRetryCatalog,
    retryDelay: catalogRetryDelay,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      // Query real live catalog topics + one popular age-matched shelf in parallel
      const urls = [
        buildBrowseUrl({
          language: queryLang,
          age: tasteProfile.targetAge,
        }),
        ...topics.map((topic) =>
          buildBrowseUrl({
            topic,
            language: queryLang,
            age: tasteProfile.targetAge,
          }),
        ),
      ];

      const settled = await Promise.allSettled(urls.map((url) => fetchPage(url, signal)));
      const fulfilled = settled.filter(
        (res): res is PromiseFulfilledResult<Awaited<ReturnType<typeof fetchPage>>> =>
          res.status === "fulfilled",
      );

      if (fulfilled.length === 0) {
        const firstErr = settled.find((r) => r.status === "rejected") as
          PromiseRejectedResult | undefined;
        throw firstErr?.reason instanceof Error
          ? firstErr.reason
          : new Error("The live library could not be reached right now.");
      }

      const byId = new Map<number, GBook>();
      for (const pageRes of fulfilled) {
        for (const book of pageRes.value.results ?? []) {
          if (book?.id && !byId.has(book.id)) byId.set(book.id, book);
        }
      }
      return [...byId.values()];
    },
  });

  const shelves = useMemo(() => {
    if (!recQuery.data) return [];
    return buildRecommendationShelves({
      candidates: recQuery.data,
      profile: tasteProfile,
      itemsPerShelf: 4,
      shuffleSeed,
    });
  }, [recQuery.data, tasteProfile, shuffleSeed]);

  function toggleInterest(id: InterestId) {
    setSelectedInterests((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      saveReadingInterests(next, profile?.id);
      return next;
    });
  }

  const targetAgeInfo = AGE_RANGES.find((a) => a.id === tasteProfile.targetAge);

  if (collapsed) {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card/80 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden />
          <span>Personalized recommendations</span>
          {selectedInterests.length > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              · {selectedInterests.length} interest{selectedInterests.length === 1 ? "" : "s"} saved
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCollapsed(false)}
          className="rounded-full font-bold text-primary hover:bg-secondary"
        >
          Show picks for you
          <ChevronDown className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="recs-heading"
      className="mt-5 rounded-3xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="recs-heading"
            className="flex items-center gap-2 text-xl font-bold text-foreground"
          >
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            Picked for you
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Tailored from your reading history, saved books, and interests
            {targetAgeInfo ? ` · matched for ${targetAgeInfo.label}` : ""}. Completed books are
            skipped.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShuffleSeed((s) => s + 1)}
            disabled={recQuery.isPending || shelves.length === 0}
            className="rounded-full font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Refresh picks
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(true)}
            className="rounded-full text-muted-foreground"
            aria-expanded={!collapsed}
          >
            Hide
            <ChevronUp className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      {/* Student interest selector */}
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Your interests
          </span>
          {selectedInterests.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedInterests([]);
                saveReadingInterests([], profile?.id);
              }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Clear interests
            </button>
          )}
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Select your reading interests"
        >
          {RECOMMENDATION_INTERESTS.map((interest) => {
            const active = selectedInterests.includes(interest.id);
            return (
              <button
                key={interest.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleInterest(interest.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-ring",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-background text-foreground hover:border-primary/50 hover:bg-secondary",
                )}
              >
                <span aria-hidden className="mr-1">
                  {interest.emoji}
                </span>
                {interest.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shelves */}
      <div className="mt-6 space-y-7">
        {recQuery.isPending ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading recommendations">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              Finding books that fit your reading taste…
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-2">
                  <div className="aspect-[2/3] animate-pulse rounded-xl bg-muted" />
                  <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-muted" />
                  <div className="mt-1.5 h-2.5 w-full animate-pulse rounded bg-muted" />
                </div>
              ))}
            </div>
          </div>
        ) : recQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <div>
              <p className="font-bold">Could not load personalized picks right now.</p>
              <p className="text-xs opacity-90">{(recQuery.error as Error).message}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => recQuery.refetch()}
              className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              Try again
            </Button>
          </div>
        ) : shelves.length === 0 ? (
          <div className="rounded-2xl bg-muted/70 p-4 text-sm text-muted-foreground">
            No extra age-matched recommendations were found for this language and age filter. Try
            picking another interest or broadening the age range above.
          </div>
        ) : (
          shelves.map((shelf) => (
            <div key={shelf.id}>
              <div className="mb-2.5">
                <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
                  {shelfIcon(shelf.kind)}
                  {shelf.title}
                </h3>
                <p className="text-xs text-muted-foreground">{shelf.subtitle}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {shelf.items.map(({ book, reason }) => (
                  <div key={book.id} className="flex flex-col">
                    <BookCard
                      id={book.id}
                      title={book.title}
                      authors={authorsOf(book)}
                      subjects={book.subjects}
                      bookshelves={book.bookshelves}
                      cover={coverOf(book)}
                      onFavoriteChange={() => setFavoriteTick((t) => t + 1)}
                    />
                    <p className="mx-2 mt-1 rounded-xl bg-muted/80 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
                      {reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
