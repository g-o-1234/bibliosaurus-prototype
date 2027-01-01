import { DEMO_MODE } from "./demo-mode";
import { demoBooks } from "./demo-books";
import { normalizeTitle, verifiedCoverOf } from "./book-display";
import { cachedResource, deduplicate, listCachedResources, saveResource } from "./resource-cache";

import {
  canonicalWorkKey,
  deduplicateCatalogBooks,
  normalizeBookContributors,
  scorePrimaryEdition,
} from "./catalog-dedup";

export const GUTENDEX_BASE = "https://gutendex.com/books/";

export type GPerson = { name: string; birth_year: number | null; death_year: number | null };
export type ContributorRole =
  "author" | "illustrator" | "translator" | "editor" | "adapter" | "contributor";
export type BookContributor = GPerson & { role: ContributorRole };

export type GBook = {
  id: number;
  title: string;
  authors: GPerson[];
  translators?: GPerson[];
  contributors?: BookContributor[];
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  copyright: boolean | null;
  media_type: string;
  formats: Record<string, string>;
  download_count: number;
  summaries?: string[];
  canonical_id?: number;
  alternate_editions?: { id: number; title: string; download_count: number }[];
};
export type GPage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: GBook[];
  stale?: boolean;
  accentFallback?: boolean;
  merged_map?: Record<number, number>;
};

export type BrowseParams = {
  search?: string | undefined;
  topic?: string | undefined;
  language?: string | undefined;
  age?: string | undefined;
};

export const TOPICS: { label: string; topic: string; emoji: string }[] = [
  { label: "Children's", topic: "children", emoji: "🧸" },
  { label: "Adventure", topic: "adventure", emoji: "🗺️" },
  { label: "Animals", topic: "animals", emoji: "🦊" },
  { label: "Fairy Tales", topic: "fairy tales", emoji: "🏰" },
  { label: "Fantasy", topic: "fantasy", emoji: "🐉" },
  { label: "Mystery", topic: "mystery", emoji: "🔍" },
  { label: "Science", topic: "science", emoji: "🔬" },
  { label: "Poetry", topic: "poetry", emoji: "🪶" },
  { label: "History", topic: "history", emoji: "🏺" },
  { label: "Sea Stories", topic: "sea stories", emoji: "🌊" },
  { label: "Myths", topic: "mythology", emoji: "⚡" },
  { label: "Humor", topic: "humor", emoji: "😄" },
];

export const LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "zh", label: "中文" },
  { code: "ja", label: "日本語" },
  { code: "nl", label: "Nederlands" },
  { code: "fi", label: "Suomi" },
];

export function buildBrowseUrl(p: BrowseParams) {
  const u = new URL(GUTENDEX_BASE);
  u.searchParams.set("sort", "popular");
  if (p.search?.trim()) u.searchParams.set("search", p.search.trim());
  if (p.topic?.trim()) u.searchParams.set("topic", p.topic.trim());
  if (p.language) u.searchParams.set("languages", p.language);
  if (p.age?.trim()) u.searchParams.set("age", p.age.trim());
  return u.toString();
}

export class CatalogError extends Error {
  readonly status: number;
  readonly kind: "timeout" | "connection" | "http";

  constructor(message: string, status: number, kind: "timeout" | "connection" | "http" = "http") {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

/** Retry temporary failures (timeouts, connection errors, 5xx) once; never retry 404s or 429s. */
export function shouldRetryCatalog(failureCount: number, error: unknown) {
  if (failureCount >= 1) return false;
  if (error instanceof CatalogError) {
    if (error.status === 404 || error.status === 429) return false;
    if (error.kind === "http" && error.status < 500) return false;
    return true;
  }
  return failureCount < 1;
}
export const catalogRetryDelay = (attempt: number) => Math.min(1000 * 2 ** attempt, 6000);

export function optimizeCatalogUrl(url: string): string {
  const u = new URL(url);
  // Do not alter next-page pagination URLs with existing cursors
  if (u.searchParams.has("page")) return url;

  // 1. Strip mime_type to prevent slow unindexed joins on format tables
  u.searchParams.delete("mime_type");

  // 2. Gutendex defaults to download count ordering. Explicit sort=popular causes
  // slow database filesorts when combined with search, topic, or non-English language filters.
  if (
    u.searchParams.get("sort") === "popular" &&
    (u.searchParams.has("search") ||
      u.searchParams.has("topic") ||
      (u.searchParams.has("languages") && u.searchParams.get("languages") !== "en"))
  ) {
    u.searchParams.delete("sort");
  }

  // 3. For topic queries with English:
  // Gutendex's topic results are already predominantly English. Joining with languages=en
  // forces an expensive cross-table join on Gutendex that times out.
  // Querying topic alone completes in ~120ms.
  if (u.searchParams.has("topic") && u.searchParams.get("languages") === "en") {
    u.searchParams.delete("languages");
  }

  return u.toString();
}

function isVitestRuntime(): boolean {
  try {
    if (typeof process !== "undefined" && Boolean(process.env?.VITEST)) return true;
  } catch {
    /* ignore */
  }
  try {
    if (import.meta.env?.VITEST) return true;
  } catch {
    /* ignore */
  }
  return false;
}

function resolveCatalogRequestUrl(address: URL): string {
  if (typeof window !== "undefined" && !isVitestRuntime()) {
    const idMatch = address.pathname.match(/^\/books\/(\d+)\/?$/);
    if (idMatch) {
      return `${window.location.origin}/api/catalog?id=${idMatch[1]}`;
    }
    return `${window.location.origin}/api/catalog${address.search}`;
  }
  return optimizeCatalogUrl(address.toString());
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const address = new URL(url);
  if (address.origin !== "https://gutendex.com" || !address.pathname.startsWith("/books/"))
    throw new Error("Unexpected catalog address");
  address.searchParams.sort();
  const key = "catalog:" + address.toString();
  const saved = cachedResource<T>(key);
  if (saved && Date.now() - saved.at < 30 * 60_000) {
    return saved.value;
  }
  if (signal?.aborted) throw new DOMException("Request cancelled", "AbortError");

  return deduplicate(key, async () => {
    const targetUrl = resolveCatalogRequestUrl(address);
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        controller.abort(
          new DOMException("The operation was aborted due to timeout", "TimeoutError"),
        ),
      20000,
    );
    const onAbort = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) controller.abort(signal.reason);
      else signal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        if (saved && res.status !== 404) return { ...saved.value, stale: true };
        throw new CatalogError(
          res.status === 404
            ? "Book not found."
            : res.status === 429
              ? "The live library is receiving too many requests. Please try again later."
              : `The live library is unavailable (error ${res.status}). Please try again.`,
          res.status,
          "http",
        );
      }

      const value = (await res.json()) as T;
      if (value && typeof value === "object") {
        saveResource(key, value);
        if ("results" in value && Array.isArray((value as GPage).results)) {
          for (const book of (value as GPage).results) {
            if (book?.id) {
              saveResource("catalog:" + `${GUTENDEX_BASE}${book.id}/`, book);
            }
          }
        }
      }
      return value;
    } catch (err: unknown) {
      if (saved) return { ...saved.value, stale: true };
      if (signal?.aborted) {
        throw new DOMException("Request cancelled", "AbortError");
      }
      if (err instanceof CatalogError) throw err;
      const isTimeout =
        err instanceof Error &&
        (err.name === "TimeoutError" ||
          err.name === "AbortError" ||
          err.message.toLowerCase().includes("timeout") ||
          err.message.toLowerCase().includes("aborted"));
      throw new CatalogError(
        isTimeout
          ? "The live library took too long to respond. Try again in a moment."
          : "The live library could not be reached. Check your connection or try again.",
        0,
        isTimeout ? "timeout" : "connection",
      );
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
    }
  });
}

// Discovery always uses the live API, even while account data is in demo mode.
export const fetchPage = async (url: string, signal?: AbortSignal): Promise<GPage> => {
  const page = await getJson<GPage>(url, signal);
  if (typeof window !== "undefined" && !isVitestRuntime() && page.merged_map) {
    const { migrateDuplicateBookReferences } = await import("./book-migration");
    const metaByPrimary: Record<
      number,
      { title?: string; authors?: string; cover?: string | null; subjects?: string[] }
    > = {};
    for (const b of page.results ?? []) {
      metaByPrimary[b.id] = {
        title: b.title,
        authors: authorsOf(b),
        cover: coverOf(b),
        subjects: b.subjects,
      };
    }
    migrateDuplicateBookReferences(page.merged_map, { metadataByPrimaryId: metaByPrimary });
  }
  return page;
};

export function uniqueBooks(pages: GPage[]): GBook[] {
  const seen = new Set<number>();
  const valid = pages
    .flatMap((page) => page.results ?? [])
    .filter((book) => {
      if (!book || !book.id || seen.has(book.id)) return false;
      // Exclude non-text media (e.g. sound recordings, audiobooks)
      if (book.media_type && book.media_type.toLowerCase() !== "text") return false;
      // Ensure every displayed book has a valid, accessible full-text source format
      if (book.formats && Object.keys(book.formats).length > 0 && !readableFormat(book)) {
        return false;
      }
      seen.add(book.id);
      return true;
    });

  // Safeguard: deduplicate newly fetched books across pages when titles are present
  if (valid.some((b) => Boolean(b.title))) {
    return deduplicateCatalogBooks(valid).primaryBooks;
  }
  return valid;
}

export const fetchBook = async (id: number): Promise<GBook> => {
  const book = DEMO_MODE ? demoBooks.find((b) => b.id === id) : undefined;
  if (book) return normalizeBookContributors(book);
  let resolved: GBook;
  try {
    resolved = normalizeBookContributors(await getJson<GBook>(`${GUTENDEX_BASE}${id}/`));
  } catch (error) {
    // Fallback to Project Gutenberg's own RDF record for this id.
    const { fetchGutenbergMeta } = await import("./book-text.functions");
    const meta = await fetchGutenbergMeta({ data: { bookId: id } }).catch(() => null);
    if (meta) {
      resolved = normalizeBookContributors(meta);
    } else if (typeof window !== "undefined" && !isVitestRuntime()) {
      const { getOfflineBook } = await import("./offline-books");
      const offline = await getOfflineBook(id).catch(() => null);
      if (offline?.book) {
        return normalizeBookContributors(offline.book);
      }
      throw error;
    } else {
      throw error;
    }
  }
  if (typeof window !== "undefined" && !isVitestRuntime()) {
    const mapping: Record<number, number> = {};
    if (resolved.canonical_id && resolved.canonical_id !== resolved.id) {
      mapping[resolved.id] = resolved.canonical_id;
    }
    for (const alt of resolved.alternate_editions ?? []) {
      mapping[alt.id] = resolved.id;
    }
    if (Object.keys(mapping).length > 0) {
      const { migrateDuplicateBookReferences } = await import("./book-migration");
      migrateDuplicateBookReferences(mapping);
    }
  }
  return resolved;
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Gutendex search is accent-sensitive ("miserables" misses "Misérables") and
 * matches each word as a substring of title/author. When a search finds nothing,
 * these variants split a word around a letter that may carry an accent so the
 * remaining pieces still match, plus an accent-stripped version of the query.
 */
export function accentInsensitiveVariants(query: string, max = 4): string[] {
  const q = query.trim().replace(/\s+/g, " ");
  const out = new Set<string>();
  const stripped = fold(q);
  if (stripped !== q.toLowerCase()) out.add(stripped);
  const words = stripped.split(" ");
  words.forEach((w, wi) => {
    if (w.length < 6 || !/^[a-z]+$/.test(w)) return;
    for (let i = 3; i <= w.length - 4 && out.size < max; i++) {
      if (!"aeioucny".includes(w[i] ?? "")) continue;
      const parts = [w.slice(0, i), w.slice(i + 1)];
      out.add(words.map((x, xi) => (xi === wi ? parts.join(" ") : x)).join(" "));
    }
  });
  return [...out].slice(0, max);
}

/** First page with an accent-insensitive retry when the literal search finds nothing. */
export async function fetchSearchPage(
  url: string,
  signal?: AbortSignal,
): Promise<GPage & { accentFallback?: boolean }> {
  const page = await fetchPage(url, signal);
  // /api/catalog natively handles accents, spelling variants, and fuzzy matching on the server.
  if (typeof window !== "undefined" && !isVitestRuntime()) return page;
  const term = new URL(url).searchParams.get("search");
  if (page.count > 0 || !term) return page;
  const variants = accentInsensitiveVariants(term).slice(0, 2);
  for (const v of variants) {
    const u = new URL(url);
    u.searchParams.set("search", v);
    try {
      const alternative = await fetchPage(u.toString(), signal);
      if (alternative.results.length) return { ...alternative, accentFallback: true };
    } catch {
      return page;
    }
  }
  return page;
}

export type EditionGroup = { primary: GBook; others: GBook[] };

/**
 * Groups records that represent the same underlying work (normalized title,
 * canonical primary author, language, and edition qualifiers). Adaptations,
 * abridged editions, plays, volumes, and different translations stay separate.
 */
export function groupEditions(books: GBook[]): EditionGroup[] {
  const groups = new Map<string, EditionGroup>();
  for (const raw of books) {
    const b = raw.title ? normalizeBookContributors(raw) : raw;
    const key = b.title ? canonicalWorkKey(b) : String(b.id);
    const g = groups.get(key);
    if (!g) {
      groups.set(key, { primary: b, others: [] });
    } else if (scorePrimaryEdition(b) > scorePrimaryEdition(g.primary)) {
      g.others.push(g.primary);
      g.primary = b;
    } else {
      g.others.push(b);
    }
  }
  return [...groups.values()];
}

/** Short label that tells editions apart. */
export function editionLabel(b: GBook): string {
  const bits: string[] = [];
  const sub = normalizeTitle(b.title).subtitle;
  if ([b.title, ...b.subjects, ...b.bookshelves].some((s) => /illustrat/i.test(s)))
    bits.push("Illustrated");
  if (sub) bits.push(sub.length > 50 ? `${sub.slice(0, 50)}…` : sub);
  bits.push(`Ebook #${b.id}`);
  return bits.join(" · ");
}

export function coverOf(b: Pick<GBook, "formats"> & { id?: number }): string | null {
  return verifiedCoverOf(b);
}

export function formatPersonName(name: string): string {
  const [last, first] = name.split(",").map((s) => s.trim());
  return first ? `${first} ${last}` : (last ?? name);
}

export function contributorsByRole(b: GBook): {
  illustrators: string[];
  translators: string[];
  editors: string[];
  others: string[];
} {
  const normalized = normalizeBookContributors(b);
  const contribs = normalized.contributors ?? [];
  const namesFor = (roles: ContributorRole[]) => [
    ...new Set(contribs.filter((c) => roles.includes(c.role)).map((c) => formatPersonName(c.name))),
  ];
  return {
    illustrators: namesFor(["illustrator"]),
    translators: namesFor(["translator"]),
    editors: namesFor(["editor"]),
    others: namesFor(["adapter", "contributor"]),
  };
}

export function authorsOf(
  b: Pick<GBook, "authors"> & Partial<Pick<GBook, "title" | "contributors" | "translators">>,
): string {
  const normalized =
    b.title !== undefined ? normalizeBookContributors(b as GBook) : (b as Pick<GBook, "authors">);
  const authors = normalized.authors;
  if (!authors?.length) return "Unknown author";
  return authors.map((a) => formatPersonName(a.name)).join(", ");
}

export function readableFormat(
  b: Pick<GBook, "formats">,
): { type: "text" | "html"; url: string } | null {
  if (!b?.formats || typeof b.formats !== "object") return null;
  const entries = Object.entries(b.formats).filter(([, url]) => !url.endsWith(".zip"));
  const html = entries.find(([k]) => k.startsWith("text/html"));
  if (html) return { type: "html", url: html[1] };
  const text =
    entries.find(([k]) => k.startsWith("text/plain") && k.includes("utf-8")) ??
    entries.find(([k]) => k.startsWith("text/plain"));
  if (text) return { type: "text", url: text[1] };
  return null;
}

/** A short, kid-friendly genre label used for the "explore genres" achievement. */
export function primaryGenre(subjects: string[] | null | undefined): string {
  const s = (subjects ?? [])[0] ?? "";
  const main = s.split("--")[0]?.trim() ?? "";
  return main.replace(/\s*\(.*\)$/, "").slice(0, 60) || "General";
}

export function shortSubjects(subjects: string[], n = 3): string[] {
  const out = new Set<string>();
  for (const s of subjects) {
    const main = s
      .split("--")[0]
      ?.trim()
      .replace(/\s*\(.*\)$/, "");
    if (main) out.add(main);
    if (out.size >= n) break;
  }
  return [...out];
}

export function languageLabel(code: string) {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
}

/** Collects already-cached Gutendex book metadata without issuing any network requests. */
export function getCachedCatalogBooks(): GBook[] {
  const entries = listCachedResources<GBook | GPage>("catalog:");
  const byId = new Map<number, GBook>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    if ("results" in entry && Array.isArray(entry.results)) {
      for (const b of entry.results) {
        if (b?.id && b.title && !byId.has(b.id)) byId.set(b.id, b);
      }
    } else if ("id" in entry && typeof entry.id === "number" && "title" in entry && entry.title) {
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
    }
  }
  return [...byId.values()];
}
