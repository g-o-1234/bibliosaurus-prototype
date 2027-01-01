import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookCard } from "@/components/BookCard";
import { useProfile } from "@/hooks/use-data";
import { useOnlineStatus } from "@/hooks/use-offline";
import {
  authorsOf,
  catalogRetryDelay,
  coverOf,
  fetchPage,
  getCachedCatalogBooks,
  shouldRetryCatalog,
  type GBook,
} from "@/lib/gutendex";
import { getAllOfflineBooks } from "@/lib/offline-books";
import {
  getRelatedBooks,
  readActiveExploreFilters,
  selectRelatedBookQueries,
} from "@/lib/related-books";

export function RelatedBooksSection({ book }: { book: GBook }) {
  const { data: profile } = useProfile();
  const isOnline = useOnlineStatus();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const exploreFilters = useMemo(() => readActiveExploreFilters(), []);
  const ageFilter = exploreFilters.age || null;
  const effectiveLang =
    exploreFilters.lang ?? profile?.preferred_language ?? book.languages?.[0] ?? "en";

  const queryUrls = useMemo(
    () =>
      selectRelatedBookQueries(book, {
        ageFilter,
        language: effectiveLang,
      }),
    [book, ageFilter, effectiveLang],
  );

  const relatedQuery = useQuery({
    queryKey: [
      "related-books",
      book.id,
      effectiveLang,
      ageFilter ?? "auto",
      isOnline ? "online" : "offline",
    ],
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: isOnline ? shouldRetryCatalog : false,
    retryDelay: catalogRetryDelay,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      // Offline mode: strictly recommend books that are already saved offline.
      if (!isOnline) {
        const offlineCandidates = await getAllOfflineBooks();
        return getRelatedBooks(book, offlineCandidates, {
          limit: 6,
          ageFilter,
          language: effectiveLang,
        });
      }

      // Online mode: check already-cached Gutendex metadata first to avoid unnecessary requests.
      const byId = new Map<number, GBook>();
      for (const cached of getCachedCatalogBooks()) {
        if (cached?.id && !byId.has(cached.id)) byId.set(cached.id, cached);
      }

      const cachedMatches = getRelatedBooks(book, [...byId.values()], {
        limit: 6,
        ageFilter,
        language: effectiveLang,
      });

      const distinctCachedAuthors = new Set(
        cachedMatches.map((m) => m.book.authors?.[0]?.name ?? "").filter(Boolean),
      );
      const cacheIsSufficient = cachedMatches.length >= 6 && distinctCachedAuthors.size >= 3;

      if (!cacheIsSufficient && queryUrls.length > 0) {
        const settled = await Promise.allSettled(queryUrls.map((url) => fetchPage(url, signal)));
        for (const res of settled) {
          if (res.status !== "fulfilled") continue;
          for (const candidate of res.value.results ?? []) {
            if (candidate?.id && !byId.has(candidate.id)) {
              byId.set(candidate.id, candidate);
            }
          }
        }
      }

      return getRelatedBooks(book, [...byId.values()], {
        limit: 6,
        ageFilter,
        language: effectiveLang,
      });
    },
  });

  const items = relatedQuery.data ?? [];

  const updateScrollButtons = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
    updateScrollButtons();
  }, [book.id, updateScrollButtons]);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollerRef.current;
    if (!el) return;
    const onResize = () => updateScrollButtons();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [items.length, updateScrollButtons]);

  function scrollByDirection(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    const amount = Math.max(240, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * amount, behavior: "smooth" });
  }

  // Gracefully hide the section when loading fails or no genuinely relevant books are found.
  if (relatedQuery.isError || (!relatedQuery.isPending && items.length === 0)) {
    return null;
  }

  return (
    <section
      aria-labelledby="you-might-also-like-heading"
      className="mt-10 border-t border-border pt-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          id="you-might-also-like-heading"
          className="flex items-center gap-2 text-xl font-bold text-foreground"
        >
          <Sparkles className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <span>You Might Also Like</span>
        </h2>

        {items.length > 0 && (
          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              aria-label="Scroll recommendations left"
              disabled={!canScrollLeft}
              onClick={() => scrollByDirection(-1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-foreground transition hover:border-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Scroll recommendations right"
              disabled={!canScrollRight}
              onClick={() => scrollByDirection(1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-foreground transition hover:border-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>

      {relatedQuery.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading similar books"
          className="flex gap-3 overflow-hidden pb-2"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-36 shrink-0 p-2 sm:w-44">
              <div className="aspect-[2/3] animate-pulse rounded-xl bg-muted" />
              <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-muted" />
              <div className="mt-1.5 h-2.5 w-1/2 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={updateScrollButtons}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]"
        >
          {items.map(({ book: recBook }) => (
            <div key={recBook.id} className="w-36 shrink-0 snap-start sm:w-44 md:w-48">
              <BookCard
                id={recBook.id}
                title={recBook.title}
                authors={authorsOf(recBook)}
                subjects={recBook.subjects}
                bookshelves={recBook.bookshelves}
                cover={coverOf(recBook)}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
