import { scopedStorageGet, scopedStorageSet } from "./account-switcher";
import { canonicalAuthorKey, canonicalWorkTitle, deduplicateCatalogBooks } from "./catalog-dedup";
import type { FavoriteBook } from "./guest-store";
import { authorsOf, readableFormat, type GBook } from "./gutendex";
import { classifyBookReadingLevel, isValidAgeRange, type AgeRange } from "./reading-level";

export type InterestId =
  | "fantasy"
  | "mystery"
  | "science"
  | "history"
  | "adventure"
  | "realistic fiction"
  | "animals"
  | "fairy tales"
  | "mythology"
  | "humor";

export type InterestOption = {
  id: InterestId;
  label: string;
  emoji: string;
  catalogTopic: string;
  keywords: RegExp;
};

export const RECOMMENDATION_INTERESTS: InterestOption[] = [
  {
    id: "fantasy",
    label: "Fantasy",
    emoji: "🐉",
    catalogTopic: "fantasy",
    keywords:
      /\b(fantasy|magic|magical|wizard|wizards|witch|dragon|dragons|fairy|fairies|wonderland|oz\b|enchanted|spell|kingdom|imaginative|neverland|peter pan|alice)\b/i,
  },
  {
    id: "mystery",
    label: "Mystery",
    emoji: "🔍",
    catalogTopic: "mystery",
    keywords:
      /\b(mystery|mysteries|detective|sleuth|clues?|secret|sherlock|holmes|whodunit|crime|criminal|investigation|puzzle|suspense|riddle|missing)\b/i,
  },
  {
    id: "science",
    label: "Science",
    emoji: "🔬",
    catalogTopic: "science",
    keywords:
      /\b(science|scientific|astronomy|stars|planets|physics|chemistry|biology|nature|natural history|botany|geology|dinosaurs?|paleontology|fossils?|invention|inventors?|electricity|science fiction|space|time machine|jules verne)\b/i,
  },
  {
    id: "history",
    label: "History",
    emoji: "🏺",
    catalogTopic: "history",
    keywords:
      /\b(history|historical|ancient|rome|roman|egypt|egyptian|greece|greek|medieval|knight|knights|civil war|revolution|colonial|empire|biography|victorian|century|war|frontier|pioneer)\b/i,
  },
  {
    id: "adventure",
    label: "Adventure",
    emoji: "🗺️",
    catalogTopic: "adventure",
    keywords:
      /\b(adventure|adventures|island|treasure|pirates?|voyages?|travel|travels|expedition|explorer|shipwreck|jungle|safari|quest|hero|survival|robinson crusoe|tom sawyer|huckleberry|sea stories|ocean)\b/i,
  },
  {
    id: "realistic fiction",
    label: "Realistic Fiction",
    emoji: "🏡",
    catalogTopic: "realistic fiction",
    keywords:
      /\b(domestic fiction|school stories|friendship|family|orphans?|home|sisters|brothers|country life|village|manners and customs|growing up|anne of green gables|little women|heidi|secret garden|pollyanna|rebecca of sunnybrook|everyday|life stories|love stories|social life|boarding school|coming of age)\b/i,
  },
  {
    id: "animals",
    label: "Animals",
    emoji: "🦊",
    catalogTopic: "animals",
    keywords:
      /\b(animals?|dogs?|cats?|horses?|ponies|birds?|wolves|wolf|bears?|rabbits?|mice|mouse|fox|wildlife|pets?|black beauty|jungle book|peter rabbit|white fang|call of the wild|wind in the willows|fables?)\b/i,
  },
  {
    id: "fairy tales",
    label: "Fairy Tales",
    emoji: "🏰",
    catalogTopic: "fairy tales",
    keywords:
      /\b(fairy tales?|fairy tale|folklore|folk tales?|grimm|andersen|cinderella|sleeping beauty|rapunzel|arabian nights|fables?|aesop|princess|castle|enchantment)\b/i,
  },
  {
    id: "mythology",
    label: "Myths & Legends",
    emoji: "⚡",
    catalogTopic: "mythology",
    keywords:
      /\b(mythology|myths?|legends?|legendary|greek gods|norse|viking|thor|zeus|king arthur|robin hood|heroes|odyssey|iliad|folklore|hercules)\b/i,
  },
  {
    id: "humor",
    label: "Humor",
    emoji: "😄",
    catalogTopic: "humor",
    keywords:
      /\b(humor|humour|humorous|comedy|funny|wit|witty|satire|comical|jokes?|laugh|absurd|nonsense|mark twain|wodehouse|jerome)\b/i,
  },
];

const INTEREST_MAP = new Map<InterestId, InterestOption>(
  RECOMMENDATION_INTERESTS.map((item) => [item.id, item]),
);

export function getInterestOption(id: InterestId): InterestOption {
  return INTEREST_MAP.get(id) ?? RECOMMENDATION_INTERESTS[0]!;
}

export function isValidInterestId(value: string): value is InterestId {
  return INTEREST_MAP.has(value as InterestId);
}

/* ---------- Persistence ---------- */

const INTERESTS_KEY_PREFIX = "bibliosaurus:rec-interests:v1";

function interestsStorageKey(profileId?: string | null): string {
  const clean = profileId?.trim();
  return clean ? `${INTERESTS_KEY_PREFIX}:${clean}` : INTERESTS_KEY_PREFIX;
}

export function getSavedReadingInterests(profileId?: string | null): InterestId[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = scopedStorageGet(interestsStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed.filter((v): v is InterestId => typeof v === "string" && isValidInterestId(v)),
      ),
    ];
  } catch {
    return [];
  }
}

export function saveReadingInterests(
  interests: InterestId[],
  profileId?: string | null,
): InterestId[] {
  const deduped = [...new Set(interests.filter(isValidInterestId))];
  if (typeof window !== "undefined") {
    try {
      scopedStorageSet(interestsStorageKey(profileId), JSON.stringify(deduped));
    } catch {
      /* ignore storage errors */
    }
  }
  return deduped;
}

/* ---------- Safety & Quality Filtering ---------- */

const UNSAFE_OR_ADULT_RE =
  /\b(erotica|erotic|pornograph|porn\b|sexual|sexuality|prostitut|brothel|adultery|incest|fornication|bawdy|obscenity|obscene|nymphomania|kam[ae]\s*sutra|fanny hill|de sade|marquis de sade|decameron|salome|rape\b|torture|suicide|opium|cocaine|heroin|morphine|alcoholism|drunkenness|murder manual|occult ritual|witchcraft trials)\b/i;

const DRY_REFERENCE_RE =
  /\b(encyclopaedia|encyclopedia|dictionary|catalogue|catalog of|index of|transactions of|proceedings of|journal of|bulletin of|annual report|census|directory|almanac|bibliography|treatise on|report of the|minutes of|register of|statistics|gazetteer|grammar of|textbook|lexicon|concordance|patent|acts of parliament|statutes|congressional|parliamentary)\b/i;

/**
 * Returns true if the catalog record is safe for young readers and looks like an
 * actual readable book (not a dry reference index or adult-only work).
 */
export function isBookSafeAndReadable(book: GBook): boolean {
  if (!book || !book.id || !book.title?.trim()) return false;
  if (book.media_type && book.media_type.toLowerCase() !== "text") return false;
  if (book.formats && Object.keys(book.formats).length > 0 && !readableFormat(book)) return false;

  const haystack = [book.title, ...(book.subjects ?? []), ...(book.bookshelves ?? [])].join(" ");
  if (UNSAFE_OR_ADULT_RE.test(haystack)) return false;
  if (DRY_REFERENCE_RE.test(book.title)) return false;
  return true;
}

/**
 * Checks whether a book's reading level fits comfortably with the student's target age range.
 */
export function isAgeCompatible(bookAge: AgeRange, targetAge: AgeRange): boolean {
  if (targetAge === "5-7") return bookAge === "5-7";
  if (targetAge === "8-10") return bookAge === "5-7" || bookAge === "8-10";
  if (targetAge === "11-13") return bookAge === "8-10" || bookAge === "11-13";
  return bookAge === "11-13" || bookAge === "14+";
}

/* ---------- Book Interest Classification ---------- */

export function classifyBookInterests(book: {
  title: string;
  authors?: { name: string }[] | string;
  subjects?: string[] | null;
  bookshelves?: string[] | null;
}): InterestId[] {
  const authorText =
    typeof book.authors === "string"
      ? book.authors
      : (book.authors ?? []).map((a) => a.name).join(" ");
  const cleanedShelves = (book.bookshelves ?? []).map((s) =>
    s.replace(/category:\s*science[-\s]fiction\s*&\s*fantasy/gi, ""),
  );
  const cleanedSubjects = (book.subjects ?? []).map((s) =>
    s.replace(/\bpolitical\s+science\b/gi, ""),
  );
  const haystack = [book.title, authorText, ...cleanedSubjects, ...cleanedShelves].join(" ");
  const scienceHaystack = [
    book.title,
    authorText,
    ...cleanedSubjects,
    ...cleanedShelves.map((s) => s.replace(/science[-\s]fiction\s*&\s*fantasy/gi, "")),
  ]
    .join(" ")
    .replace(/\bscience[-\s]fiction\s*&\s*fantasy\b/gi, "");
  const hits: InterestId[] = [];
  for (const option of RECOMMENDATION_INTERESTS) {
    const target = option.id === "science" ? scienceHaystack : haystack;
    if (option.keywords.test(target)) hits.push(option.id);
  }
  return hits;
}

/* ---------- Reading Data Aggregation ---------- */

export type ShelfBookInput = {
  book_id: number;
  title: string;
  authors?: string | null;
  subjects?: string[] | null;
  status: string;
  updated_at?: string | null;
};

export type ProgressBookInput = {
  book_id: number;
  title: string;
  authors?: string | null;
  percent?: number | null;
  completed_at?: string | null;
  last_read_at?: string | null;
};

export type SessionInput = {
  book_id: number;
  genre?: string | null;
  active_seconds?: number | null;
  started_at?: string | null;
};

export type TasteAnchor = {
  bookId: number;
  title: string;
  displayTitle: string;
  authors: string;
  canonicalAuthor: string;
  source: "favorite" | "completed" | "reading" | "saved";
  interests: InterestId[];
  weight: number;
};

export type ReaderTasteProfile = {
  completedIds: Set<number>;
  completedWorkKeys: Set<string>;
  readingIds: Set<number>;
  savedIds: Set<number>;
  excludedIds: Set<number>;
  excludedWorkKeys: Set<string>;
  interestWeights: Record<InterestId, number>;
  topInterests: InterestId[];
  unexploredInterests: InterestId[];
  selectedInterests: InterestId[];
  anchors: TasteAnchor[];
  targetAge: AgeRange;
  hasPersonalHistory: boolean;
};

function workSignature(title: string, authors: string): string {
  const cleanTitle = canonicalWorkTitle(title).canonical;
  const lastToken = (authors.split(",")[0] ?? authors)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .pop();
  return `${cleanTitle}::${lastToken ?? "unknown"}`;
}

function bookWorkSignature(book: GBook): string {
  const cleanTitle = canonicalWorkTitle(book.title).canonical;
  const key = canonicalAuthorKey(book);
  const last = key.split("|")[0]?.split(":")[0] ?? "unknown";
  return `${cleanTitle}::${last}`;
}

export function buildReaderTasteProfile(opts: {
  shelfBooks?: ShelfBookInput[] | null;
  progressList?: ProgressBookInput[] | null;
  sessions?: SessionInput[] | null;
  favorites?: FavoriteBook[] | null;
  selectedInterests?: InterestId[];
  explicitAge?: AgeRange | "" | null;
}): ReaderTasteProfile {
  const shelfBooks = opts.shelfBooks ?? [];
  const progressList = opts.progressList ?? [];
  const sessions = opts.sessions ?? [];
  const favorites = opts.favorites ?? [];
  const selectedInterests = [...new Set((opts.selectedInterests ?? []).filter(isValidInterestId))];

  const completedIds = new Set<number>();
  const completedWorkKeys = new Set<string>();
  const readingIds = new Set<number>();
  const savedIds = new Set<number>();
  const excludedIds = new Set<number>();
  const excludedWorkKeys = new Set<string>();

  const interestWeights = Object.fromEntries(
    RECOMMENDATION_INTERESTS.map((i) => [i.id, 0]),
  ) as Record<InterestId, number>;

  const ageCounts: Record<AgeRange, number> = {
    "5-7": 0,
    "8-10": 0,
    "11-13": 0,
    "14+": 0,
  };

  const addAgeSignal = (title: string, subjects: string[], weight: number) => {
    const info = classifyBookReadingLevel({ title, subjects });
    ageCounts[info.ageRange] += weight;
  };

  const addInterests = (interests: InterestId[], weight: number) => {
    for (const id of interests) {
      interestWeights[id] = (interestWeights[id] ?? 0) + weight;
    }
  };

  const anchorMap = new Map<number, TasteAnchor>();
  const registerAnchor = (anchor: TasteAnchor) => {
    const existing = anchorMap.get(anchor.bookId);
    if (!existing) {
      anchorMap.set(anchor.bookId, anchor);
      return;
    }
    const mergedInterests = [...new Set([...existing.interests, ...anchor.interests])];
    anchorMap.set(anchor.bookId, {
      ...existing,
      source: anchor.weight > existing.weight ? anchor.source : existing.source,
      interests: mergedInterests,
      weight: Math.max(existing.weight, anchor.weight),
    });
  };

  const bookMetaById = new Map<number, { title: string; authors: string; subjects: string[] }>();
  for (const sb of shelfBooks) {
    bookMetaById.set(sb.book_id, {
      title: sb.title,
      authors: sb.authors ?? "",
      subjects: sb.subjects ?? [],
    });
  }

  for (const fav of favorites) {
    savedIds.add(fav.id);
    const sig = workSignature(fav.title, fav.authors);
    const interests = classifyBookInterests({
      title: fav.title,
      authors: fav.authors,
      subjects: fav.subjects,
    });
    addInterests(interests, 3.5);
    addAgeSignal(fav.title, fav.subjects, 1.5);
    const authorFirst = fav.authors.split(",")[0]?.trim() ?? "";
    registerAnchor({
      bookId: fav.id,
      title: fav.title,
      displayTitle: canonicalWorkTitle(fav.title).canonical
        ? fav.title.split(":")[0]!.trim()
        : fav.title,
      authors: fav.authors,
      canonicalAuthor: authorFirst.toLowerCase(),
      source: "favorite",
      interests,
      weight: 5,
    });
    if (sig && !excludedWorkKeys.has(sig)) {
      // Favorited books stay on user's shelf; avoid recommending them back if already saved
      excludedIds.add(fav.id);
      excludedWorkKeys.add(sig);
    }
  }

  for (const sb of shelfBooks) {
    const authors = sb.authors ?? "";
    const subjects = sb.subjects ?? [];
    const interests = classifyBookInterests({ title: sb.title, authors, subjects });
    const sig = workSignature(sb.title, authors);
    excludedIds.add(sb.book_id);
    excludedWorkKeys.add(sig);

    if (sb.status === "completed") {
      completedIds.add(sb.book_id);
      completedWorkKeys.add(sig);
      addInterests(interests, 3);
      addAgeSignal(sb.title, subjects, 2);
      registerAnchor({
        bookId: sb.book_id,
        title: sb.title,
        displayTitle: sb.title.split(":")[0]!.trim(),
        authors,
        canonicalAuthor: authors.toLowerCase(),
        source: "completed",
        interests,
        weight: 4.5,
      });
    } else if (sb.status === "reading") {
      readingIds.add(sb.book_id);
      addInterests(interests, 2);
      addAgeSignal(sb.title, subjects, 1.5);
      registerAnchor({
        bookId: sb.book_id,
        title: sb.title,
        displayTitle: sb.title.split(":")[0]!.trim(),
        authors,
        canonicalAuthor: authors.toLowerCase(),
        source: "reading",
        interests,
        weight: 3.5,
      });
    } else {
      savedIds.add(sb.book_id);
      addInterests(interests, 1.5);
      addAgeSignal(sb.title, subjects, 1);
      registerAnchor({
        bookId: sb.book_id,
        title: sb.title,
        displayTitle: sb.title.split(":")[0]!.trim(),
        authors,
        canonicalAuthor: authors.toLowerCase(),
        source: "saved",
        interests,
        weight: 2.5,
      });
    }
  }

  for (const pr of progressList) {
    const pct = Number(pr.percent ?? 0);
    const meta = bookMetaById.get(pr.book_id);
    const title = pr.title || meta?.title || "";
    const authors = pr.authors ?? meta?.authors ?? "";
    const subjects = meta?.subjects ?? [];
    const sig = title ? workSignature(title, authors) : "";

    if (pr.completed_at || pct >= 95) {
      completedIds.add(pr.book_id);
      excludedIds.add(pr.book_id);
      if (sig) {
        completedWorkKeys.add(sig);
        excludedWorkKeys.add(sig);
      }
      if (title && !anchorMap.has(pr.book_id)) {
        const interests = classifyBookInterests({ title, authors, subjects });
        addInterests(interests, 2.5);
        addAgeSignal(title, subjects, 1.5);
        registerAnchor({
          bookId: pr.book_id,
          title,
          displayTitle: title.split(":")[0]!.trim(),
          authors,
          canonicalAuthor: authors.toLowerCase(),
          source: "completed",
          interests,
          weight: 4,
        });
      }
    } else if (pct > 0) {
      readingIds.add(pr.book_id);
      excludedIds.add(pr.book_id);
      if (sig) excludedWorkKeys.add(sig);
    }
  }

  const sessionCounts = new Map<InterestId, number>();
  for (const s of sessions) {
    const meta = bookMetaById.get(s.book_id);
    const interests = classifyBookInterests({
      title: meta?.title ?? "",
      subjects: [s.genre ?? "", ...(meta?.subjects ?? [])].filter(Boolean),
    });
    for (const id of interests) {
      const seen = sessionCounts.get(id) ?? 0;
      if (seen < 6) {
        interestWeights[id] = (interestWeights[id] ?? 0) + 0.5;
        sessionCounts.set(id, seen + 1);
      }
    }
  }

  // Explicitly selected student interests receive highest weight
  addInterests(selectedInterests, 4);

  const ranked = [...RECOMMENDATION_INTERESTS]
    .map((item) => ({ id: item.id, weight: interestWeights[item.id] ?? 0 }))
    .sort((a, b) => b.weight - a.weight);

  const topInterests = ranked.filter((r) => r.weight > 0).map((r) => r.id);
  const unexploredInterests = ranked
    .filter((r) => r.weight === 0 && !selectedInterests.includes(r.id))
    .map((r) => r.id);

  // Determine target age range (explicit filter wins, otherwise infer from reading history)
  let targetAge: AgeRange = "8-10";
  if (opts.explicitAge && isValidAgeRange(opts.explicitAge)) {
    targetAge = opts.explicitAge;
  } else {
    const entries = (Object.entries(ageCounts) as [AgeRange, number][]).sort((a, b) => b[1] - a[1]);
    if (entries[0] && entries[0][1] > 0) {
      targetAge = entries[0][0];
    }
  }

  const anchors = [...anchorMap.values()].sort((a, b) => b.weight - a.weight);
  const hasPersonalHistory =
    completedIds.size > 0 ||
    readingIds.size > 0 ||
    savedIds.size > 0 ||
    favorites.length > 0 ||
    selectedInterests.length > 0;

  return {
    completedIds,
    completedWorkKeys,
    readingIds,
    savedIds,
    excludedIds,
    excludedWorkKeys,
    interestWeights,
    topInterests,
    unexploredInterests,
    selectedInterests,
    anchors,
    targetAge,
    hasPersonalHistory,
  };
}

/* ---------- Recommendation Shelves ---------- */

export type RecommendedBook = {
  book: GBook;
  reason: string;
  matchedInterests: InterestId[];
  ageRange: AgeRange;
  score: number;
};

export type RecommendationShelfId =
  "because_you_enjoyed" | "selected_interests" | "explore_new" | "popular_for_age";

export type RecommendationShelf = {
  id: string;
  kind: RecommendationShelfId;
  title: string;
  subtitle: string;
  items: RecommendedBook[];
};

/**
 * Picks which live catalog topics to fetch to assemble a rich, relevant candidate pool
 * for the student's current profile without fetching unnecessary endpoints.
 */
export function selectRecommendationTopics(profile: ReaderTasteProfile): string[] {
  const topics = new Set<string>();

  for (const id of profile.selectedInterests.slice(0, 3)) {
    topics.add(getInterestOption(id).catalogTopic);
  }
  for (const id of profile.topInterests.slice(0, 3)) {
    topics.add(getInterestOption(id).catalogTopic);
  }

  // Always include 2 fresh topics for "Explore something new"
  const fallbackNew: InterestId[] = [
    "mystery",
    "science",
    "history",
    "realistic fiction",
    "adventure",
  ];
  const freshPool =
    profile.unexploredInterests.length >= 2
      ? profile.unexploredInterests
      : [
          ...profile.unexploredInterests,
          ...fallbackNew.filter((id) => !profile.topInterests.includes(id)),
        ];
  for (const id of freshPool.slice(0, 2)) {
    topics.add(getInterestOption(id).catalogTopic);
  }

  if (topics.size < 3) {
    topics.add("children");
    topics.add("adventure");
    topics.add("fantasy");
  }

  return [...topics].slice(0, 6);
}

function sameAuthor(book: GBook, anchorAuthors: string): boolean {
  if (!anchorAuthors) return false;
  const target = anchorAuthors.toLowerCase().trim();
  const bookAuthorText = authorsOf(book).toLowerCase();
  const parts = target
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const surname = (parts[0]?.split(/\s+/).pop() ?? "").trim();
  if (surname.length < 4) return false;
  return bookAuthorText.includes(surname);
}

function formatInterestList(ids: InterestId[]): string {
  const labels = ids.slice(0, 2).map((id) => getInterestOption(id).label.toLowerCase());
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0]!;
  return `${labels[0]} and ${labels[1]}`;
}

export function buildRecommendationShelves(opts: {
  candidates: GBook[];
  profile: ReaderTasteProfile;
  itemsPerShelf?: number;
  shuffleSeed?: number;
}): RecommendationShelf[] {
  const { profile, itemsPerShelf = 4, shuffleSeed = 0 } = opts;

  // Deduplicate real catalog records and drop unsafe / dry / completed / already-shelved works
  const safePool = deduplicateCatalogBooks(
    opts.candidates.filter(isBookSafeAndReadable),
  ).primaryBooks;
  const eligible = safePool.filter((book) => {
    if (profile.excludedIds.has(book.id)) return false;
    const sig = bookWorkSignature(book);
    if (profile.completedWorkKeys.has(sig) || profile.excludedWorkKeys.has(sig)) return false;
    const level = classifyBookReadingLevel(book);
    return isAgeCompatible(level.ageRange, profile.targetAge);
  });

  const usedIds = new Set<number>();
  const usedWorks = new Set<string>();

  const claim = (book: GBook): boolean => {
    const sig = bookWorkSignature(book);
    if (usedIds.has(book.id) || usedWorks.has(sig)) return false;
    usedIds.add(book.id);
    usedWorks.add(sig);
    return true;
  };

  const popScore = (book: GBook) => Math.log10(Math.max(1, book.download_count ?? 1)) * 12;
  const jitter = (bookId: number) => {
    if (!shuffleSeed) return 0;
    const hash = Math.imul(bookId ^ (shuffleSeed * 2654435761), 0x45d9f3b) >>> 0;
    return ((hash % 100) / 100) * 6;
  };

  const pickTop = (scored: RecommendedBook[], limit: number): RecommendedBook[] => {
    const sorted = [...scored].sort(
      (a, b) =>
        b.score + jitter(b.book.id) - (a.score + jitter(a.book.id)) || a.book.id - b.book.id,
    );
    const out: RecommendedBook[] = [];
    for (const entry of sorted) {
      if (out.length >= limit) break;
      if (claim(entry.book)) out.push(entry);
    }
    return out;
  };

  const shelves: RecommendationShelf[] = [];
  const ageLabel =
    profile.targetAge === "5-7"
      ? "Ages 5–7"
      : profile.targetAge === "8-10"
        ? "Ages 8–10"
        : profile.targetAge === "11-13"
          ? "Ages 11–13"
          : "Ages 14+";

  // 1. "Because you enjoyed..." (anchored in a completed, favorited, or actively read book)
  const primaryAnchor =
    profile.anchors.find((a) => a.source === "favorite" || a.source === "completed") ??
    profile.anchors.find((a) => a.source === "reading") ??
    profile.anchors[0];

  if (primaryAnchor) {
    const scoredForAnchor: RecommendedBook[] = [];
    for (const book of eligible) {
      if (usedIds.has(book.id)) continue;
      const bookInterests = classifyBookInterests(book);
      const shared = bookInterests.filter((id) => primaryAnchor.interests.includes(id));
      const matchesAuthor = sameAuthor(book, primaryAnchor.authors);
      if (shared.length === 0 && !matchesAuthor) continue;

      const level = classifyBookReadingLevel(book);
      const exactAgeBonus = level.ageRange === profile.targetAge ? 10 : 0;
      const score = (matchesAuthor ? 35 : 0) + shared.length * 18 + exactAgeBonus + popScore(book);

      const reason = matchesAuthor
        ? `Also by ${authorsOf(book)}, author of ${primaryAnchor.displayTitle}.`
        : `Shares the ${formatInterestList(shared)} feel you liked in ${primaryAnchor.displayTitle}.`;

      scoredForAnchor.push({
        book,
        reason,
        matchedInterests: shared.length > 0 ? shared : bookInterests.slice(0, 2),
        ageRange: level.ageRange,
        score,
      });
    }

    const picked = pickTop(scoredForAnchor, itemsPerShelf);
    if (picked.length > 0) {
      const verb =
        primaryAnchor.source === "reading"
          ? "you’re reading"
          : primaryAnchor.source === "saved"
            ? "you saved"
            : "you enjoyed";
      shelves.push({
        id: `anchor-${primaryAnchor.bookId}`,
        kind: "because_you_enjoyed",
        title: `Because ${verb} ${primaryAnchor.displayTitle}`,
        subtitle: "Picked to match the stories and authors already on your shelf.",
        items: picked,
      });
    }
  }

  // 2. "Matched to your interests" (explicit student selections)
  if (profile.selectedInterests.length > 0) {
    const scoredSelected: RecommendedBook[] = [];
    for (const book of eligible) {
      if (usedIds.has(book.id)) continue;
      const bookInterests = classifyBookInterests(book);
      const matched = bookInterests.filter((id) => profile.selectedInterests.includes(id));
      if (matched.length === 0) continue;

      const level = classifyBookReadingLevel(book);
      const exactAgeBonus = level.ageRange === profile.targetAge ? 10 : 0;
      const score = matched.length * 22 + exactAgeBonus + popScore(book);
      const labelText = formatInterestList(matched);

      scoredSelected.push({
        book,
        reason: `Matches your selected interest in ${labelText}.`,
        matchedInterests: matched,
        ageRange: level.ageRange,
        score,
      });
    }

    const picked = pickTop(scoredSelected, itemsPerShelf);
    if (picked.length > 0) {
      shelves.push({
        id: "selected-interests",
        kind: "selected_interests",
        title: "Picked for your interests",
        subtitle: `Based on ${formatInterestList(profile.selectedInterests)}${profile.selectedInterests.length > 2 ? ` and ${profile.selectedInterests.length - 2} more` : ""}.`,
        items: picked,
      });
    }
  }

  // 3. "Explore something new" (genres outside the student's usual reads)
  const freshTargets = new Set<InterestId>(
    profile.unexploredInterests.length > 0
      ? profile.unexploredInterests
      : RECOMMENDATION_INTERESTS.map((i) => i.id).filter(
          (id) => !profile.topInterests.slice(0, 2).includes(id),
        ),
  );

  if (freshTargets.size > 0) {
    const scoredNew: RecommendedBook[] = [];
    for (const book of eligible) {
      if (usedIds.has(book.id)) continue;
      const bookInterests = classifyBookInterests(book);
      const freshMatches = bookInterests.filter((id) => freshTargets.has(id));
      if (freshMatches.length === 0) continue;
      const topFamiliarOverlap = bookInterests.filter((id) =>
        profile.topInterests.slice(0, 1).includes(id),
      ).length;

      const level = classifyBookReadingLevel(book);
      const exactAgeBonus = level.ageRange === profile.targetAge ? 10 : 0;
      const score =
        freshMatches.length * 16 - topFamiliarOverlap * 10 + exactAgeBonus + popScore(book);
      const chosen = getInterestOption(freshMatches[0]!);
      const usual = profile.topInterests[0]
        ? getInterestOption(profile.topInterests[0]).label.toLowerCase()
        : null;

      scoredNew.push({
        book,
        reason: usual
          ? `A fresh ${chosen.label.toLowerCase()} pick outside your usual ${usual} reads.`
          : `Try something new in ${chosen.label.toLowerCase()} for ${ageLabel}.`,
        matchedInterests: freshMatches,
        ageRange: level.ageRange,
        score,
      });
    }

    const picked = pickTop(scoredNew, itemsPerShelf);
    if (picked.length > 0) {
      shelves.push({
        id: "explore-new",
        kind: "explore_new",
        title: "Explore something new",
        subtitle: "Branch out into a different genre chosen for your reading level.",
        items: picked,
      });
    }
  }

  // 4. "Popular with readers your age"
  const scoredPopular: RecommendedBook[] = [];
  for (const book of eligible) {
    if (usedIds.has(book.id)) continue;
    const level = classifyBookReadingLevel(book);
    const bookInterests = classifyBookInterests(book);
    const exactAgeBonus = level.ageRange === profile.targetAge ? 20 : 0;
    const score = popScore(book) * 2 + exactAgeBonus;
    const genreLabel = bookInterests[0]
      ? getInterestOption(bookInterests[0]).label
      : "classic reading";

    scoredPopular.push({
      book,
      reason: `Popular ${genreLabel.toLowerCase()} classic with ${ageLabel} readers.`,
      matchedInterests: bookInterests.slice(0, 2),
      ageRange: level.ageRange,
      score,
    });
  }

  const popularPicked = pickTop(scoredPopular, itemsPerShelf);
  if (popularPicked.length > 0) {
    shelves.push({
      id: "popular-for-age",
      kind: "popular_for_age",
      title: `Popular with ${ageLabel} readers`,
      subtitle: "Well-loved, age-appropriate books from the live library.",
      items: popularPicked,
    });
  }

  return shelves;
}
