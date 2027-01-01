import { canonicalAuthorKey, canonicalWorkTitle, deduplicateCatalogBooks } from "./catalog-dedup";
import { buildBrowseUrl, shortSubjects, type GBook } from "./gutendex";
import { classifyBookReadingLevel, isValidAgeRange, type AgeRange } from "./reading-level";
import {
  classifyBookInterests,
  getInterestOption,
  isAgeCompatible,
  isBookSafeAndReadable,
  type InterestId,
} from "./recommendations";

export type ExploreFilterSnapshot = {
  age?: AgeRange | "" | undefined;
  lang?: string | undefined;
};

const EXPLORE_FILTERS_KEY = "bibliosaurus:active-explore-filters:v1";

/** Saves the user's latest Explore age/language filters for the current browser session. */
export function saveActiveExploreFilters(filters: ExploreFilterSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    const clean: ExploreFilterSnapshot = {
      age: filters.age && isValidAgeRange(filters.age) ? filters.age : "",
      lang: filters.lang?.trim().toLowerCase() || undefined,
    };
    window.sessionStorage.setItem(EXPLORE_FILTERS_KEY, JSON.stringify(clean));
  } catch {
    /* sessionStorage is optional */
  }
}

/** Reads the user's latest Explore age/language filters for the current browser session. */
export function readActiveExploreFilters(): ExploreFilterSnapshot {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(EXPLORE_FILTERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<ExploreFilterSnapshot>;
    return {
      age: parsed.age && isValidAgeRange(parsed.age) ? parsed.age : "",
      lang: typeof parsed.lang === "string" ? parsed.lang.trim().toLowerCase() : undefined,
    };
  } catch {
    return {};
  }
}

/* ---------- Normalization & Metadata Extraction ---------- */

const GENERIC_SUBJECT_PHRASES = new Set([
  "fiction",
  "juvenile fiction",
  "juvenile literature",
  "literature",
  "stories",
  "short stories",
  "books",
  "classic literature",
  "children's literature",
  "childrens literature",
  "children",
  "youth",
  "young adult fiction",
  "translations into english",
  "early works to 1800",
  "early works to 1900",
  "19th century",
  "20th century",
  "18th century",
  "england",
  "great britain",
  "united states",
  "france",
  "germany",
  "spain",
  "china",
  "general",
  "illustrated",
  "reading",
]);

const SUBJECT_STOP_WORDS = new Set([
  "about",
  "after",
  "among",
  "and",
  "being",
  "book",
  "books",
  "century",
  "children",
  "childrens",
  "classic",
  "classics",
  "early",
  "english",
  "fiction",
  "french",
  "from",
  "general",
  "german",
  "great",
  "history",
  "illustrated",
  "into",
  "juvenile",
  "language",
  "life",
  "literature",
  "modern",
  "novel",
  "novels",
  "other",
  "reading",
  "series",
  "short",
  "spanish",
  "stories",
  "story",
  "tales",
  "their",
  "translations",
  "united",
  "with",
  "works",
  "world",
  "young",
]);

const ANONYMOUS_AUTHORS = new Set([
  "unknown",
  "unknown author",
  "anonymous",
  "anon",
  "various",
  "various authors",
  "traditional",
  "folk",
  "none",
]);

function foldText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLangCode(code?: string | null): string {
  const raw = (code ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!raw || raw === "all") return raw;
  return raw.split("-")[0] ?? raw;
}

function getMeaningfulAuthorKey(book: GBook): string {
  const rawName = book.authors?.[0]?.name?.trim() ?? "";
  if (!rawName) return "";
  const folded = foldText(rawName);
  if (!folded || ANONYMOUS_AUTHORS.has(folded)) return "";
  const key = canonicalAuthorKey(book);
  if (!key || key === "unknown") return "";
  return key.split("|")[0] ?? "";
}

function getPrimaryAuthorSearchTerm(book: GBook): string {
  const rawName = book.authors?.[0]?.name?.trim() ?? "";
  if (!rawName) return "";
  const folded = foldText(rawName);
  if (!folded || ANONYMOUS_AUTHORS.has(folded)) return "";
  const surname = rawName.split(",")[0]?.trim() ?? rawName;
  const clean = surname.replace(/[^\p{L}\p{N}\s-]/gu, "").trim();
  return clean.length >= 3 ? clean : "";
}

function workSignature(book: GBook): string {
  const cleanTitle = canonicalWorkTitle(book.title).canonical;
  const authorKey = getMeaningfulAuthorKey(book) || "unknown";
  const primary = authorKey.split(":")[0] ?? "unknown";
  return `${cleanTitle}::${primary}`;
}

type BookDescriptors = {
  phrases: Set<string>;
  tokens: Set<string>;
  interests: InterestId[];
  interestSet: Set<InterestId>;
  authorKey: string;
  ageRange: AgeRange;
  languages: Set<string>;
};

function extractDescriptors(book: GBook): BookDescriptors {
  const phrases = new Set<string>();
  const tokens = new Set<string>();

  const rawItems = [
    ...(book.subjects ?? []),
    ...(book.bookshelves ?? []).map((s) => s.replace(/^(category|browsing):\s*/i, "")),
  ];

  for (const item of rawItems) {
    const parts = item.split("--");
    for (const part of parts) {
      const cleaned = foldText(part.replace(/\s*\([^)]*\)/g, ""));
      if (!cleaned || cleaned.length < 3) continue;
      if (!GENERIC_SUBJECT_PHRASES.has(cleaned)) {
        phrases.add(cleaned);
      }
      for (const word of cleaned.split(/\s+/)) {
        if (word.length >= 4 && !SUBJECT_STOP_WORDS.has(word)) {
          tokens.add(word);
        }
      }
    }
  }

  const interests = classifyBookInterests(book);
  const ageRange = classifyBookReadingLevel(book).ageRange;
  const languages = new Set((book.languages ?? []).map(normalizeLangCode).filter(Boolean));

  return {
    phrases,
    tokens,
    interests,
    interestSet: new Set(interests),
    authorKey: getMeaningfulAuthorKey(book),
    ageRange,
    languages,
  };
}

export function isSameAuthor(a: GBook, b: GBook): boolean {
  const keyA = getMeaningfulAuthorKey(a);
  const keyB = getMeaningfulAuthorKey(b);
  if (!keyA || !keyB) return false;
  return keyA === keyB;
}

/* ---------- Related Book Scoring & Selection ---------- */

export type RelatedBooksOptions = {
  limit?: number;
  /** Explicit user age filter (e.g. from Explore). If omitted, matches source book's age suitability. */
  ageFilter?: AgeRange | "" | null | undefined;
  /** Explicit preferred language code (e.g. "en", "es", or "all"). If omitted, matches source book's language. */
  language?: string | null | undefined;
  /** Max books allowed per author when other relevant candidates exist. Default: 2. */
  maxPerAuthor?: number;
  /** Minimum similarity score required before a book is considered relevant. Default: 12. */
  minSimilarityScore?: number;
};

export type RelatedBookMatch = {
  book: GBook;
  score: number;
  rawSimilarity: number;
  sameAuthor: boolean;
  sharedInterests: InterestId[];
  sharedPhrases: string[];
  ageRange: AgeRange;
};

/**
 * Ranks and filters candidate books by meaningful metadata similarity to `sourceBook`.
 * Zero AI, zero full-text downloads, deterministic, and strictly deduplicated.
 */
export function getRelatedBooks(
  sourceBook: GBook,
  candidates: GBook[],
  options: RelatedBooksOptions = {},
): RelatedBookMatch[] {
  const { limit = 6, ageFilter, language, maxPerAuthor = 2, minSimilarityScore = 12 } = options;

  if (!sourceBook?.id || !candidates.length || limit <= 0) return [];

  const sourceDesc = extractDescriptors(sourceBook);
  const sourceSig = workSignature(sourceBook);

  // Build strict set of excluded IDs covering current book and all known alternate editions
  const excludedIds = new Set<number>([sourceBook.id]);
  if (sourceBook.canonical_id) excludedIds.add(sourceBook.canonical_id);
  for (const alt of sourceBook.alternate_editions ?? []) {
    if (alt?.id) excludedIds.add(alt.id);
  }

  // Determine target age ceiling & effective language filter
  const targetAge: AgeRange =
    ageFilter && isValidAgeRange(ageFilter) ? ageFilter : sourceDesc.ageRange;

  const normalizedPrefLang = normalizeLangCode(language);
  const filterByLang =
    normalizedPrefLang && normalizedPrefLang !== "all"
      ? normalizedPrefLang
      : normalizedPrefLang === "all"
        ? ""
        : sourceBook.languages?.[0]
          ? normalizeLangCode(sourceBook.languages[0])
          : "";

  // Deduplicate candidates first so duplicate editions collapse to the primary edition
  const safePool = deduplicateCatalogBooks(
    candidates.filter((book) => {
      if (!book || !book.id) return false;
      if (excludedIds.has(book.id)) return false;
      if (book.canonical_id && excludedIds.has(book.canonical_id)) return false;
      if (book.alternate_editions?.some((alt) => excludedIds.has(alt.id))) return false;
      return isBookSafeAndReadable(book);
    }),
  ).primaryBooks;

  const scored: RelatedBookMatch[] = [];
  const seenWorkSigs = new Set<string>([sourceSig]);

  for (const book of safePool) {
    const sig = workSignature(book);
    if (seenWorkSigs.has(sig)) continue;

    const desc = extractDescriptors(book);

    // Respect language preference strictly when set
    if (filterByLang && desc.languages.size > 0 && !desc.languages.has(filterByLang)) {
      continue;
    }

    // Respect age filter / age suitability
    if (!isAgeCompatible(desc.ageRange, targetAge)) {
      continue;
    }

    const sharedPhrases: string[] = [];
    const matchedTokensInPhrases = new Set<string>();
    for (const phrase of desc.phrases) {
      if (sourceDesc.phrases.has(phrase)) {
        sharedPhrases.push(phrase);
        for (const w of phrase.split(/\s+/)) {
          matchedTokensInPhrases.add(w);
        }
      }
    }

    let sharedTokenCount = 0;
    for (const tok of desc.tokens) {
      if (!matchedTokensInPhrases.has(tok) && sourceDesc.tokens.has(tok)) {
        sharedTokenCount += 1;
      }
    }

    const sharedInterests = desc.interests.filter((id) => sourceDesc.interestSet.has(id));
    const matchesAuthor = Boolean(
      sourceDesc.authorKey && desc.authorKey && sourceDesc.authorKey === desc.authorKey,
    );

    const phraseScore = Math.min(60, sharedPhrases.length * 20);
    const tokenScore = Math.min(24, sharedTokenCount * 6);
    const interestScore = Math.min(48, sharedInterests.length * 16);
    const authorScore = matchesAuthor ? 28 : 0;

    const rawSimilarity = phraseScore + tokenScore + interestScore + authorScore;
    if (rawSimilarity < minSimilarityScore) continue;

    const ageBonus = desc.ageRange === targetAge ? 12 : 5;
    const sameLanguageBonus =
      !filterByLang && [...desc.languages].some((l) => sourceDesc.languages.has(l)) ? 4 : 0;
    const popularityBonus = Math.min(10, Math.log10(Math.max(1, book.download_count ?? 1)) * 2);

    scored.push({
      book,
      score: rawSimilarity + ageBonus + sameLanguageBonus + popularityBonus,
      rawSimilarity,
      sameAuthor: matchesAuthor,
      sharedInterests,
      sharedPhrases,
      ageRange: desc.ageRange,
    });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.rawSimilarity - a.rawSimilarity ||
      (b.book.download_count ?? 0) - (a.book.download_count ?? 0) ||
      a.book.id - b.book.id,
  );

  // Two-pass diversity selection: cap any single author when other relevant books exist
  const chosen: RelatedBookMatch[] = [];
  const deferredByAuthorCap: RelatedBookMatch[] = [];
  const authorCounts = new Map<string, number>();

  for (const item of scored) {
    if (chosen.length >= limit) break;
    const sig = workSignature(item.book);
    if (seenWorkSigs.has(sig)) continue;

    const aKey = getMeaningfulAuthorKey(item.book);
    if (aKey) {
      const count = authorCounts.get(aKey) ?? 0;
      if (count >= maxPerAuthor) {
        deferredByAuthorCap.push(item);
        continue;
      }
      authorCounts.set(aKey, count + 1);
    }

    seenWorkSigs.add(sig);
    chosen.push(item);
  }

  // Only fill remaining slots from deferred same-author works if no other relevant books qualified
  for (const item of deferredByAuthorCap) {
    if (chosen.length >= limit) break;
    const sig = workSignature(item.book);
    if (seenWorkSigs.has(sig)) continue;
    seenWorkSigs.add(sig);
    chosen.push(item);
  }

  return chosen;
}

/**
 * Selects up to 3 lightweight Gutendex browse/search URLs tailored to `sourceBook`
 * to supplement cached candidates without downloading full book texts.
 */
export function selectRelatedBookQueries(
  sourceBook: GBook,
  options: {
    ageFilter?: AgeRange | "" | null | undefined;
    language?: string | null | undefined;
  } = {},
): string[] {
  const interests = classifyBookInterests(sourceBook);
  const sourceAge = classifyBookReadingLevel(sourceBook).ageRange;
  const targetAge =
    options.ageFilter && isValidAgeRange(options.ageFilter) ? options.ageFilter : sourceAge;

  const normalizedPrefLang = normalizeLangCode(options.language);
  const queryLang =
    normalizedPrefLang === "all"
      ? undefined
      : normalizedPrefLang ||
        (sourceBook.languages?.[0] ? normalizeLangCode(sourceBook.languages[0]) : undefined);

  const urls: string[] = [];
  const seen = new Set<string>();
  const pushUrl = (url: string) => {
    if (!seen.has(url) && urls.length < 3) {
      seen.add(url);
      urls.push(url);
    }
  };

  // 1. Primary genre/interest topic
  if (interests[0]) {
    pushUrl(
      buildBrowseUrl({
        topic: getInterestOption(interests[0]).catalogTopic,
        language: queryLang,
        age: targetAge,
      }),
    );
  } else {
    const firstSubj = shortSubjects(sourceBook.subjects ?? [], 1)[0];
    if (firstSubj) {
      pushUrl(
        buildBrowseUrl({
          topic: firstSubj.toLowerCase(),
          language: queryLang,
          age: targetAge,
        }),
      );
    }
  }

  // 2. Secondary genre/interest topic (encourages thematic breadth)
  if (interests[1]) {
    pushUrl(
      buildBrowseUrl({
        topic: getInterestOption(interests[1]).catalogTopic,
        language: queryLang,
        age: targetAge,
      }),
    );
  }

  // 3. Same author search (surfaces sibling works cleanly)
  const authorTerm = getPrimaryAuthorSearchTerm(sourceBook);
  if (authorTerm) {
    pushUrl(
      buildBrowseUrl({
        search: authorTerm,
        language: queryLang,
        age: targetAge,
      }),
    );
  }

  // Fallback subject query if fewer than 2 URLs were built
  if (urls.length < 2) {
    const fallbackTopics = shortSubjects(sourceBook.subjects ?? [], 2);
    for (const subj of fallbackTopics) {
      pushUrl(
        buildBrowseUrl({
          topic: subj.toLowerCase(),
          language: queryLang,
          age: targetAge,
        }),
      );
    }
  }

  return urls;
}
