import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Info, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookCard, BookGridSkeleton } from "@/components/BookCard";
import { EmptyState, PageHeader } from "@/components/brand";
import { RecentSearchesDropdown } from "@/components/RecentSearchesDropdown";
import { RecommendationsSection } from "@/components/RecommendationsSection";
import { ACCOUNT_CHANGE_EVENT } from "@/lib/account-switcher";
import {
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
} from "@/lib/recent-searches";
import {
  authorsOf,
  buildBrowseUrl,
  catalogRetryDelay,
  coverOf,
  editionLabel,
  fetchPage,
  fetchSearchPage,
  groupEditions,
  LANGUAGES,
  shouldRetryCatalog,
  TOPICS,
  uniqueBooks,
  languageLabel,
} from "@/lib/gutendex";
import { useProfile } from "@/hooks/use-data";
import { AGE_RANGES, isValidAgeRange, type AgeRange } from "@/lib/reading-level";
import { saveActiveExploreFilters } from "@/lib/related-books";

type S = {
  q?: string | undefined;
  topic?: string | undefined;
  lang?: string | undefined;
  age?: AgeRange | undefined;
};

export const Route = createFileRoute("/_authenticated/explore")({
  validateSearch: (s: Record<string, unknown>): S => ({
    q: typeof s["q"] === "string" ? s["q"] : undefined,
    topic: typeof s["topic"] === "string" ? s["topic"] : undefined,
    lang: typeof s["lang"] === "string" ? s["lang"] : undefined,
    age: typeof s["age"] === "string" && isValidAgeRange(s["age"]) ? s["age"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Explore the Library — Bibliosaurus" },
      { property: "og:title", content: "Explore the Library — Bibliosaurus" },
      { name: "description", content: "Search and browse thousands of classic books." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Search and browse thousands of classic books." },
    ],
  }),
  component: Explore,
});

function Explore() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/explore" });
  const { data: profile } = useProfile();
  const lang = search.lang ?? profile?.preferred_language ?? "en";
  const topic = search.topic ?? "";
  const age = search.age ?? "";
  const [q, setQ] = useState(search.q ?? "");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const listboxId = "explore-recent-searches";
  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const syncRecent = () => {
      setRecentSearches(getRecentSearches());
    };
    const onAccountChange = () => {
      syncRecent();
      setActiveIndex(-1);
      setDropdownOpen(false);
    };
    syncRecent();
    window.addEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
    window.addEventListener("storage", syncRecent);
    return () => {
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
      window.removeEventListener("storage", syncRecent);
    };
  }, []);
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [dropdownOpen]);
  useEffect(() => {
    saveActiveExploreFilters({ age, lang });
  }, [age, lang]);
  // Debounce typing: search only after a pause, not on every keystroke.
  useEffect(() => {
    const next = q.trim() || undefined;
    if (next === (search.q ?? undefined) || (next && next.length < 2)) return;
    const t = setTimeout(
      () => navigate({ search: (s) => ({ ...s, q: next }), replace: true }),
      450,
    );
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const startUrl = buildBrowseUrl({
    search: search.q,
    topic,
    language: lang === "all" ? undefined : lang,
    age: age || undefined,
  });
  const query = useInfiniteQuery({
    queryKey: ["gutendex", startUrl],
    queryFn: ({ pageParam, signal }) =>
      pageParam === startUrl ? fetchSearchPage(pageParam, signal) : fetchPage(pageParam, signal),
    initialPageParam: startUrl,
    getNextPageParam: (last, _pages, _lastParam, params) =>
      last.next && !params.includes(last.next) ? last.next : undefined,
    placeholderData: (prev) => prev,
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: shouldRetryCatalog,
    retryDelay: catalogRetryDelay,
    refetchOnWindowFocus: false,
  });

  const books = uniqueBooks(query.data?.pages ?? []);
  const count = query.data?.pages[0]?.count;
  const groups = groupEditions(books);
  const accentFallback = !!(query.data?.pages[0] as { accentFallback?: boolean } | undefined)
    ?.accentFallback;
  const [slow, setSlow] = useState(false);
  const loading = query.isPending || query.isFetchingNextPage;
  useEffect(() => {
    setSlow(false);
    if (!loading) return;
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [loading, startUrl]);

  const showRecentDropdown = dropdownOpen && q.trim().length === 0 && recentSearches.length > 0;

  function recordCompletedSearch(raw: string) {
    if (!raw.trim()) return;
    setRecentSearches(saveRecentSearch(raw));
  }

  function handleSelectRecent(term: string) {
    setQ(term);
    recordCompletedSearch(term);
    setDropdownOpen(false);
    setActiveIndex(-1);
    navigate({ search: (s) => ({ ...s, q: term }) });
  }

  function handleRemoveRecent(term: string) {
    const next = removeRecentSearch(term);
    setRecentSearches(next);
    setActiveIndex((prev) => (prev >= next.length ? next.length - 1 : prev));
    if (next.length === 0) {
      setDropdownOpen(false);
    }
  }

  function handleClearRecent() {
    setRecentSearches(clearRecentSearches());
    setActiveIndex(-1);
    setDropdownOpen(false);
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!showRecentDropdown) {
      if (e.key === "ArrowDown" && q.trim().length === 0 && recentSearches.length > 0) {
        e.preventDefault();
        setDropdownOpen(true);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % recentSearches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? recentSearches.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDropdownOpen(false);
      setActiveIndex(-1);
    } else if (e.key === "Enter" && activeIndex >= 0) {
      const selected = recentSearches[activeIndex];
      if (selected) {
        e.preventDefault();
        handleSelectRecent(selected);
      }
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const cleaned = q.trim();
    if (cleaned) {
      recordCompletedSearch(cleaned);
    }
    setDropdownOpen(false);
    setActiveIndex(-1);
    navigate({ search: (s) => ({ ...s, q: cleaned || undefined }) });
  }

  return (
    <div>
      <PageHeader
        title="Explore the Library"
        subtitle="Real books from Project Gutenberg, sorted by most popular."
      />

      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <div ref={searchContainerRef} className="relative flex-1">
          <label className="relative block">
            <span className="sr-only">Search by title, author, or keyword</span>
            <Search
              className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              value={q}
              role="combobox"
              aria-expanded={showRecentDropdown}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                showRecentDropdown && activeIndex >= 0
                  ? `${listboxId}-option-${activeIndex}`
                  : undefined
              }
              autoComplete="off"
              onFocus={() => {
                setDropdownOpen(true);
                setActiveIndex(-1);
              }}
              onClick={() => {
                setDropdownOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                setQ(e.target.value);
                setActiveIndex(-1);
                if (e.target.value.trim().length === 0) {
                  setDropdownOpen(true);
                }
              }}
              placeholder="Search titles, authors, keywords…"
              className="w-full rounded-full border-2 border-input bg-card py-3 pl-12 pr-4 text-base outline-none focus:border-primary"
            />
          </label>
          {showRecentDropdown && (
            <RecentSearchesDropdown
              id={listboxId}
              searches={recentSearches}
              activeIndex={activeIndex}
              onActiveIndexChange={setActiveIndex}
              onSelect={handleSelectRecent}
              onRemove={handleRemoveRecent}
              onClearAll={handleClearRecent}
            />
          )}
        </div>
        <select
          aria-label="Language"
          value={lang}
          onChange={(e) => navigate({ search: (s) => ({ ...s, lang: e.target.value, topic: "" }) })}
          className="rounded-full border-2 border-input bg-card px-4 py-3 font-semibold"
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
          <option value="all">All languages</option>
        </select>
        <select
          aria-label="Age range"
          value={age}
          onChange={(e) =>
            navigate({
              search: (s) => ({
                ...s,
                age: isValidAgeRange(e.target.value) ? e.target.value : undefined,
              }),
            })
          }
          className="rounded-full border-2 border-input bg-card px-4 py-3 font-semibold"
        >
          <option value="">All ages</option>
          {AGE_RANGES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} · {a.readingLevel}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          className="h-auto rounded-full px-6 py-3 font-bold shadow-[var(--shadow-pop)]"
        >
          <Search aria-hidden />
          Search
        </Button>
      </form>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="toolbar" aria-label="Age ranges">
        <Button
          variant="ghost"
          aria-pressed={age === ""}
          onClick={() => navigate({ search: (s) => ({ ...s, age: undefined }) })}
          className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${age === "" ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}
        >
          All reading levels
        </Button>
        {AGE_RANGES.map((a) => (
          <Button
            key={a.id}
            variant="ghost"
            aria-pressed={age === a.id}
            onClick={() =>
              navigate({ search: (s) => ({ ...s, age: age === a.id ? undefined : a.id }) })
            }
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${age === a.id ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}
          >
            {a.label} · {a.readingLevel}
          </Button>
        ))}
      </div>

      <div className="mt-2 flex gap-2 overflow-x-auto pb-2" role="toolbar" aria-label="Topics">
        <Button
          variant="ghost"
          aria-pressed={topic === ""}
          onClick={() => navigate({ search: (s) => ({ ...s, topic: "", q: undefined }) })}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${topic === "" ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}
        >
          ⭐ All popular
        </Button>
        {TOPICS.map((t) => (
          <Button
            variant="ghost"
            aria-pressed={topic === t.topic}
            key={t.topic}
            onClick={() => navigate({ search: (s) => ({ ...s, topic: t.topic }) })}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${topic === t.topic ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}
          >
            {t.emoji} {t.label}
          </Button>
        ))}
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-2xl bg-muted px-4 py-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          Pick an age range or reading level above to match your pace, or search any title, author,
          subject, or reading level. The “Children’s” shelf is a gentle place to start.
        </p>
      </div>

      <RecommendationsSection
        activeLanguage={lang}
        activeAge={isValidAgeRange(age) ? age : ""}
        isFilteredBrowse={Boolean(search.q?.trim() || topic)}
      />

      <div className="mt-6">
        {count !== undefined && (
          <p className="mb-2 text-sm font-semibold text-muted-foreground" aria-live="polite">
            {books.length.toLocaleString()} of {count.toLocaleString()} books
            {groups.length < books.length
              ? ` · ${groups.length.toLocaleString()} titles (similar editions grouped)`
              : ""}
          </p>
        )}
        {accentFallback && (
          <p className="mb-2 text-sm text-muted-foreground">
            No exact match for “{search.q}”, so these results include close spelling and accent
            variations.
          </p>
        )}
        {query.data?.pages.some((page) => page.stale) && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
          >
            <p>The live library is unavailable. Showing previously loaded books for this search.</p>
            <Button
              variant="outline"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
              className="rounded-full"
            >
              Retry live search
            </Button>
          </div>
        )}
        {query.isError && books.length > 0 && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <div>
              <p className="font-bold">Could not refresh the library right now.</p>
              <p className="text-xs opacity-90">
                {(query.error as Error).message} Your previously loaded books are still displayed.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
              className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              Retry
            </Button>
          </div>
        )}
        {query.isFetching && !query.isPending && (
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            <span>Updating books…</span>
          </div>
        )}
        {slow && loading && (
          <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
            The book catalog is slow right now — still looking…
          </p>
        )}
        {query.isPending && books.length === 0 ? (
          <BookGridSkeleton />
        ) : query.isError && books.length === 0 ? (
          <EmptyState
            title="The live library is unavailable"
            body={(query.error as Error).message}
            action={
              <Button onClick={() => query.refetch()} className="rounded-full px-5 py-2 font-bold">
                Try again
              </Button>
            }
          />
        ) : books.length === 0 ? (
          <EmptyState
            title="No books found"
            body={`No matching books found for ${lang === "all" ? "these languages" : languageLabel(lang)}${age ? ` (${AGE_RANGES.find((a) => a.id === age)?.label ?? age})` : ""}${topic ? ` in ${TOPICS.find((t) => t.topic === topic)?.label ?? topic}` : ""}${search.q ? ` matching “${search.q}”` : ""}. Try broadening your filters or checking another spelling.`}
            action={
              (topic || lang !== "all" || search.q || age) && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {age && (
                    <Button
                      variant="outline"
                      onClick={() => navigate({ search: (s) => ({ ...s, age: undefined }) })}
                      className="rounded-full"
                    >
                      All ages
                    </Button>
                  )}
                  {topic && (
                    <Button
                      variant="outline"
                      onClick={() => navigate({ search: (s) => ({ ...s, topic: "" }) })}
                      className="rounded-full"
                    >
                      Search all topics
                    </Button>
                  )}
                  {lang !== "all" && (
                    <Button
                      variant="outline"
                      onClick={() => navigate({ search: (s) => ({ ...s, lang: "all" }) })}
                      className="rounded-full"
                    >
                      Search all languages
                    </Button>
                  )}
                  {search.q && (
                    <Button
                      onClick={() =>
                        navigate({ search: (s) => ({ ...s, q: undefined, topic: "" }) })
                      }
                      className="rounded-full"
                    >
                      Clear search
                    </Button>
                  )}
                </div>
              )
            }
          />
        ) : (
          <>
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6"
              onClickCapture={(e) => {
                if (!search.q?.trim()) return;
                const target = e.target as HTMLElement | null;
                if (target?.closest("a[href]")) {
                  recordCompletedSearch(search.q);
                }
              }}
            >
              {groups.map(({ primary: b, others }) => (
                <div key={b.id} className="flex flex-col">
                  <BookCard
                    id={b.id}
                    title={b.title}
                    authors={authorsOf(b)}
                    subjects={b.subjects}
                    bookshelves={b.bookshelves}
                    cover={coverOf(b)}
                    downloads={b.download_count}
                  />
                  {others.length > 0 && (
                    <details className="mx-2 rounded-xl bg-muted px-2 py-1 text-xs">
                      <summary className="cursor-pointer font-bold text-primary">
                        {others.length} other edition{others.length > 1 ? "s" : ""}
                      </summary>
                      <ul className="mt-1 space-y-1 pb-1">
                        <li className="text-muted-foreground">Shown: {editionLabel(b)}</li>
                        {others.map((o) => (
                          <li key={o.id}>
                            <Link
                              to="/book/$id"
                              params={{ id: String(o.id) }}
                              className="font-semibold underline hover:text-primary"
                            >
                              {editionLabel(o)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ))}
            </div>
            {query.isFetchNextPageError && (
              <p role="alert" className="mt-4 text-center text-sm text-destructive">
                {(query.error as Error).message} Your loaded books are still here.
              </p>
            )}
            {query.hasNextPage && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => query.fetchNextPage()}
                  disabled={query.isFetchingNextPage}
                  className="rounded-full border-2 border-primary bg-card px-6 py-3 font-bold text-primary disabled:opacity-60"
                >
                  {query.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />}
                  {query.isFetchingNextPage
                    ? "Digging up more…"
                    : query.isFetchNextPageError
                      ? "Try loading more again"
                      : "Load more books"}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
