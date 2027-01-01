import {
  getActiveStorageScopeId,
  scopedStorageGet,
  scopedStorageRemove,
  scopedStorageSet,
} from "./account-switcher";

export const LEX_MEMORY_SCHEMA_VERSION = 1;
export const MAX_SAVED_CONVERSATIONS = 20;
export const MAX_MESSAGES_PER_CONVERSATION = 60;
export const MAX_VOCAB_MEMORY_ITEMS = 40;
export const MAX_CONCEPT_MEMORY_ITEMS = 30;
export const MAX_BOOK_MEMORY_ITEMS = 25;
export const MAX_CHAPTERS_PER_BOOK_MEMORY = 15;
export const MAX_DISCUSSED_PASSAGES_PER_BOOK = 12;

export type LexExplanationLevel = "auto" | "simpler" | "balanced" | "deeper";
export type LexResolvedLevel = "simpler" | "balanced" | "deeper";
export type LexExplanationStyle = "auto" | "guided" | "step_by_step" | "examples" | "direct";

export type LexMemoryCitation = {
  label: string;
  chapterTitle?: string | undefined;
  pageNumber: number;
  excerpt: string;
  source: "retrieved" | "current_page";
};

export type LexStoredMessage = {
  id: string;
  role: "lex" | "user";
  text: string;
  isGreeting?: boolean | undefined;
  citations?: LexMemoryCitation[] | undefined;
  timestamp: string;
  createdAt: string;
};

export type LexConversationRecord = {
  id: string;
  bookId: number;
  bookTitle?: string | undefined;
  chapterTitle?: string | undefined;
  title: string;
  messages: LexStoredMessage[];
  createdAt: string;
  updatedAt: string;
};

export type LexVocabMemoryItem = {
  word: string;
  bookId?: number | undefined;
  bookTitle?: string | undefined;
  chapterTitle?: string | undefined;
  lookupCount: number;
  resolved: boolean;
  lastAskedAt: string;
};

export type LexConceptMemoryItem = {
  concept: string;
  bookId?: number | undefined;
  evidenceCount: number;
  lastShownAt: string;
};

export type LexDiscussedPassageItem = {
  label: string;
  chapterTitle?: string | undefined;
  pageNumber: number;
  excerpt: string;
  discussedAt: string;
};

export type LexBookMemoryItem = {
  bookId: number;
  bookTitle: string;
  chaptersDiscussed: string[];
  discussionCount: number;
  lastDiscussedAt: string;
  lastChapterTitle?: string | undefined;
  lastPageNumber?: number | undefined;
  totalPages?: number | undefined;
  furthestPageReached?: number | undefined;
  discussedPassages?: LexDiscussedPassageItem[] | undefined;
};

export type LexLearningProfile = {
  version: number;
  profileId: string;
  /** Manual explanation level selected by the student ("auto" adapts gradually). */
  preferredLevel: LexExplanationLevel;
  /** Gradually adapted reading/explanation level learned from conversation responses. */
  adaptedLevel: LexResolvedLevel;
  /** Rolling confidence balance: negative leans simpler, positive leans deeper. */
  levelSignalScore: number;
  /** Manual or inferred explanation style preference. */
  preferredStyle: LexExplanationStyle;
  /** Vocabulary terms the student has asked about or struggled with. */
  struggledVocabulary: LexVocabMemoryItem[];
  /** Literary/reading concepts the student has demonstrated understanding of. */
  understoodConcepts: LexConceptMemoryItem[];
  /** Books and chapters previously discussed with Lex. */
  booksDiscussed: LexBookMemoryItem[];
  updatedAt: string;
};

/** Compact, privacy-minimized snapshot sent to the server with each Lex turn. */
export type LexMemoryContextPayload = {
  preferredLevel?: LexExplanationLevel | undefined;
  adaptedLevel?: LexResolvedLevel | undefined;
  preferredStyle?: LexExplanationStyle | undefined;
  struggledVocabulary?: string[] | undefined;
  resolvedVocabulary?: string[] | undefined;
  understoodConcepts?: string[] | undefined;
  masteredConcepts?: string[] | undefined;
  recentBooks?: Array<{ bookTitle: string; chapters: string[] }> | undefined;
  currentBookChapters?: string[] | undefined;
  currentBookPosition?:
    | {
        chapterTitle?: string | undefined;
        pageNumber: number;
        totalPages?: number | undefined;
        furthestPageReached?: number | undefined;
        percent?: number | undefined;
      }
    | undefined;
  discussedPassages?:
    | Array<{
        label: string;
        chapterTitle?: string | undefined;
        pageNumber: number;
        excerpt: string;
      }>
    | undefined;
  earnedBadges?: string[] | undefined;
  activeChallenges?: Array<{ title: string; progressLabel: string }> | undefined;
};

/** Structured learning signals returned by the backend after analyzing a turn. */
export type LexLearningUpdate = {
  struggledWords?: string[] | undefined;
  resolvedWords?: string[] | undefined;
  understoodConcepts?: string[] | undefined;
  suggestedLevelDelta?: number | undefined;
  detectedStyle?: Exclude<LexExplanationStyle, "auto"> | undefined;
  discussedChapter?: string | undefined;
};

/**
 * Storage adapter interface so local persistence can later be swapped for
 * account-based cloud synchronization without modifying UI components.
 */
export interface LexMemoryStorageAdapter {
  loadProfile(profileId: string): LexLearningProfile;
  saveProfile(profileId: string, profile: LexLearningProfile): void;
  resetProfile(profileId: string): LexLearningProfile;
  loadConversations(profileId: string): LexConversationRecord[];
  saveConversations(profileId: string, conversations: LexConversationRecord[]): void;
  clearConversations(profileId: string): void;
}

export const LEX_LEVEL_OPTIONS: Array<{ value: LexExplanationLevel; label: string }> = [
  { value: "auto", label: "Auto level" },
  { value: "simpler", label: "Simple" },
  { value: "balanced", label: "Balanced" },
  { value: "deeper", label: "Deeper" },
];

export const LEX_STYLE_OPTIONS: Array<{ value: LexExplanationStyle; label: string }> = [
  { value: "auto", label: "Adaptive" },
  { value: "guided", label: "Hints & questions" },
  { value: "step_by_step", label: "Step-by-step" },
  { value: "examples", label: "With examples" },
  { value: "direct", label: "Direct & clear" },
];

const PROFILE_KEY_PREFIX = "bibliosaurus:lex-memory:v1:";
const CONVERSATIONS_KEY_PREFIX = "bibliosaurus:lex-conversations:v1:";

export function normalizeLexProfileId(raw?: string | null | undefined): string {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 64);
  if (cleaned) return cleaned;
  const activeScope = getActiveStorageScopeId();
  return activeScope !== "demo-reader" ? activeScope : "guest";
}

function profileStorageKey(profileId: string): string {
  return `${PROFILE_KEY_PREFIX}${normalizeLexProfileId(profileId)}`;
}

function conversationsStorageKey(profileId: string): string {
  return `${CONVERSATIONS_KEY_PREFIX}${normalizeLexProfileId(profileId)}`;
}

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    cleaned += code <= 31 || code === 127 ? " " : raw[i]!;
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function isValidLevel(v: unknown): v is LexExplanationLevel {
  return v === "auto" || v === "simpler" || v === "balanced" || v === "deeper";
}

function isValidResolvedLevel(v: unknown): v is LexResolvedLevel {
  return v === "simpler" || v === "balanced" || v === "deeper";
}

function isValidStyle(v: unknown): v is LexExplanationStyle {
  return (
    v === "auto" || v === "guided" || v === "step_by_step" || v === "examples" || v === "direct"
  );
}

export function createEmptyLexLearningProfile(profileId: string): LexLearningProfile {
  return {
    version: LEX_MEMORY_SCHEMA_VERSION,
    profileId: normalizeLexProfileId(profileId),
    preferredLevel: "auto",
    adaptedLevel: "balanced",
    levelSignalScore: 0,
    preferredStyle: "auto",
    struggledVocabulary: [],
    understoodConcepts: [],
    booksDiscussed: [],
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeLexLearningProfile(raw: unknown, profileId: string): LexLearningProfile {
  const safeId = normalizeLexProfileId(profileId);
  const base = createEmptyLexLearningProfile(safeId);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;

  const vocabList: LexVocabMemoryItem[] = [];
  if (Array.isArray(obj.struggledVocabulary)) {
    const seen = new Set<string>();
    for (const item of obj.struggledVocabulary) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const word = sanitizeShortText(rec.word, 48).toLowerCase();
      if (!word || seen.has(word)) continue;
      seen.add(word);
      vocabList.push({
        word,
        bookId:
          typeof rec.bookId === "number" && rec.bookId > 0 ? Math.floor(rec.bookId) : undefined,
        bookTitle: sanitizeShortText(rec.bookTitle, 120) || undefined,
        chapterTitle: sanitizeShortText(rec.chapterTitle, 120) || undefined,
        lookupCount:
          typeof rec.lookupCount === "number" && rec.lookupCount > 0
            ? Math.min(999, Math.floor(rec.lookupCount))
            : 1,
        resolved: Boolean(rec.resolved),
        lastAskedAt:
          typeof rec.lastAskedAt === "string" && rec.lastAskedAt ? rec.lastAskedAt : base.updatedAt,
      });
      if (vocabList.length >= MAX_VOCAB_MEMORY_ITEMS) break;
    }
  }

  const conceptList: LexConceptMemoryItem[] = [];
  if (Array.isArray(obj.understoodConcepts)) {
    const seen = new Set<string>();
    for (const item of obj.understoodConcepts) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const concept = sanitizeShortText(rec.concept, 64);
      const norm = concept.toLowerCase();
      if (!concept || seen.has(norm)) continue;
      seen.add(norm);
      conceptList.push({
        concept,
        bookId:
          typeof rec.bookId === "number" && rec.bookId > 0 ? Math.floor(rec.bookId) : undefined,
        evidenceCount:
          typeof rec.evidenceCount === "number" && rec.evidenceCount > 0
            ? Math.min(999, Math.floor(rec.evidenceCount))
            : 1,
        lastShownAt:
          typeof rec.lastShownAt === "string" && rec.lastShownAt ? rec.lastShownAt : base.updatedAt,
      });
      if (conceptList.length >= MAX_CONCEPT_MEMORY_ITEMS) break;
    }
  }

  const bookList: LexBookMemoryItem[] = [];
  if (Array.isArray(obj.booksDiscussed)) {
    const seen = new Set<number>();
    for (const item of obj.booksDiscussed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const bId =
        typeof rec.bookId === "number" && Number.isFinite(rec.bookId) && rec.bookId > 0
          ? Math.floor(rec.bookId)
          : 0;
      const bTitle = sanitizeShortText(rec.bookTitle, 140);
      if (!bId || !bTitle || seen.has(bId)) continue;
      seen.add(bId);
      const chapters = Array.isArray(rec.chaptersDiscussed)
        ? Array.from(
            new Set(rec.chaptersDiscussed.map((c) => sanitizeShortText(c, 120)).filter(Boolean)),
          ).slice(0, MAX_CHAPTERS_PER_BOOK_MEMORY)
        : [];
      const passages: LexDiscussedPassageItem[] = [];
      if (Array.isArray(rec.discussedPassages)) {
        const seenPassages = new Set<string>();
        for (const p of rec.discussedPassages) {
          if (!p || typeof p !== "object") continue;
          const pr = p as Record<string, unknown>;
          const label = sanitizeShortText(pr.label, 120);
          const pageNumber =
            typeof pr.pageNumber === "number" && Number.isFinite(pr.pageNumber) && pr.pageNumber > 0
              ? Math.floor(pr.pageNumber)
              : 0;
          const dedupeKey = `${pageNumber}:${label.toLowerCase()}`;
          if (!label || !pageNumber || seenPassages.has(dedupeKey)) continue;
          seenPassages.add(dedupeKey);
          passages.push({
            label,
            chapterTitle: sanitizeShortText(pr.chapterTitle, 120) || undefined,
            pageNumber,
            excerpt: sanitizeShortText(pr.excerpt, 200),
            discussedAt:
              typeof pr.discussedAt === "string" && pr.discussedAt
                ? pr.discussedAt
                : base.updatedAt,
          });
          if (passages.length >= MAX_DISCUSSED_PASSAGES_PER_BOOK) break;
        }
      }
      const lastPageNumber =
        typeof rec.lastPageNumber === "number" &&
        Number.isFinite(rec.lastPageNumber) &&
        rec.lastPageNumber > 0
          ? Math.floor(rec.lastPageNumber)
          : undefined;
      const totalPages =
        typeof rec.totalPages === "number" && Number.isFinite(rec.totalPages) && rec.totalPages > 0
          ? Math.floor(rec.totalPages)
          : undefined;
      const furthestRaw =
        typeof rec.furthestPageReached === "number" &&
        Number.isFinite(rec.furthestPageReached) &&
        rec.furthestPageReached > 0
          ? Math.floor(rec.furthestPageReached)
          : lastPageNumber;
      bookList.push({
        bookId: bId,
        bookTitle: bTitle,
        chaptersDiscussed: chapters,
        discussionCount:
          typeof rec.discussionCount === "number" && rec.discussionCount > 0
            ? Math.min(9999, Math.floor(rec.discussionCount))
            : 1,
        lastDiscussedAt:
          typeof rec.lastDiscussedAt === "string" && rec.lastDiscussedAt
            ? rec.lastDiscussedAt
            : base.updatedAt,
        lastChapterTitle: sanitizeShortText(rec.lastChapterTitle, 120) || undefined,
        lastPageNumber,
        totalPages,
        furthestPageReached: furthestRaw,
        discussedPassages: passages.length > 0 ? passages : undefined,
      });
      if (bookList.length >= MAX_BOOK_MEMORY_ITEMS) break;
    }
  }

  const rawScore =
    typeof obj.levelSignalScore === "number" && Number.isFinite(obj.levelSignalScore)
      ? Math.max(-10, Math.min(10, obj.levelSignalScore))
      : 0;

  return {
    version: LEX_MEMORY_SCHEMA_VERSION,
    profileId: safeId,
    preferredLevel: isValidLevel(obj.preferredLevel) ? obj.preferredLevel : "auto",
    adaptedLevel: isValidResolvedLevel(obj.adaptedLevel) ? obj.adaptedLevel : "balanced",
    levelSignalScore: rawScore,
    preferredStyle: isValidStyle(obj.preferredStyle) ? obj.preferredStyle : "auto",
    struggledVocabulary: vocabList,
    understoodConcepts: conceptList,
    booksDiscussed: bookList,
    updatedAt: typeof obj.updatedAt === "string" && obj.updatedAt ? obj.updatedAt : base.updatedAt,
  };
}

function sanitizeConversationRecord(raw: unknown): LexConversationRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeShortText(obj.id, 80);
  const bookId =
    typeof obj.bookId === "number" && Number.isFinite(obj.bookId) && obj.bookId > 0
      ? Math.floor(obj.bookId)
      : 0;
  if (!id || !bookId || !Array.isArray(obj.messages)) return null;

  const messages: LexStoredMessage[] = [];
  for (const m of obj.messages.slice(-MAX_MESSAGES_PER_CONVERSATION)) {
    if (!m || typeof m !== "object") continue;
    const msg = m as Record<string, unknown>;
    const role = msg.role === "user" ? "user" : msg.role === "lex" ? "lex" : null;
    const text = typeof msg.text === "string" ? msg.text.slice(0, 2000) : "";
    if (!role || !text.trim()) continue;
    const citations: LexMemoryCitation[] = [];
    if (Array.isArray(msg.citations)) {
      for (const c of msg.citations.slice(0, 6)) {
        if (!c || typeof c !== "object") continue;
        const cit = c as Record<string, unknown>;
        const label = sanitizeShortText(cit.label, 120);
        const pageNumber =
          typeof cit.pageNumber === "number" && cit.pageNumber > 0 ? Math.floor(cit.pageNumber) : 0;
        if (!label || !pageNumber) continue;
        citations.push({
          label,
          chapterTitle: sanitizeShortText(cit.chapterTitle, 120) || undefined,
          pageNumber,
          excerpt: sanitizeShortText(cit.excerpt, 260),
          source: cit.source === "current_page" ? "current_page" : "retrieved",
        });
      }
    }
    messages.push({
      id: sanitizeShortText(msg.id, 80) || `m-${messages.length}`,
      role,
      text,
      isGreeting: Boolean(msg.isGreeting),
      citations: citations.length > 0 ? citations : undefined,
      timestamp: sanitizeShortText(msg.timestamp, 24),
      createdAt:
        typeof msg.createdAt === "string" && msg.createdAt
          ? msg.createdAt
          : new Date().toISOString(),
    });
  }

  if (messages.length === 0) return null;
  const now = new Date().toISOString();
  return {
    id,
    bookId,
    bookTitle: sanitizeShortText(obj.bookTitle, 140) || undefined,
    chapterTitle: sanitizeShortText(obj.chapterTitle, 120) || undefined,
    title: sanitizeShortText(obj.title, 72) || "Book chat",
    messages,
    createdAt: typeof obj.createdAt === "string" && obj.createdAt ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === "string" && obj.updatedAt ? obj.updatedAt : now,
  };
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = scopedStorageGet(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    scopedStorageSet(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota or privacy-mode errors */
  }
}

function removeLocalKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    scopedStorageRemove(key);
  } catch {
    /* ignore storage errors */
  }
}

export const localLexMemoryAdapter: LexMemoryStorageAdapter = {
  loadProfile(profileId) {
    const safeId = normalizeLexProfileId(profileId);
    const raw = readLocalJson<unknown>(profileStorageKey(safeId), null);
    return sanitizeLexLearningProfile(raw, safeId);
  },
  saveProfile(profileId, profile) {
    const safeId = normalizeLexProfileId(profileId);
    writeLocalJson(profileStorageKey(safeId), sanitizeLexLearningProfile(profile, safeId));
  },
  resetProfile(profileId) {
    const safeId = normalizeLexProfileId(profileId);
    removeLocalKey(profileStorageKey(safeId));
    return createEmptyLexLearningProfile(safeId);
  },
  loadConversations(profileId) {
    const safeId = normalizeLexProfileId(profileId);
    const raw = readLocalJson<unknown>(conversationsStorageKey(safeId), []);
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => sanitizeConversationRecord(item))
      .filter((item): item is LexConversationRecord => item !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_SAVED_CONVERSATIONS);
  },
  saveConversations(profileId, conversations) {
    const safeId = normalizeLexProfileId(profileId);
    const cleaned = conversations
      .map((item) => sanitizeConversationRecord(item))
      .filter((item): item is LexConversationRecord => item !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_SAVED_CONVERSATIONS);
    writeLocalJson(conversationsStorageKey(safeId), cleaned);
  },
  clearConversations(profileId) {
    const safeId = normalizeLexProfileId(profileId);
    removeLocalKey(conversationsStorageKey(safeId));
  },
};

export function createConversationTitle(messages: LexStoredMessage[], bookTitle?: string): string {
  const firstUser = messages.find((m) => m.role === "user" && !m.isGreeting);
  if (firstUser) {
    const flat = firstUser.text.replace(/\s+/g, " ").trim();
    if (flat.length <= 44) return flat;
    return `${flat.slice(0, 41).trim()}…`;
  }
  return bookTitle?.trim() ? bookTitle.trim().slice(0, 44) : "New chat";
}

export function upsertConversation(
  existing: LexConversationRecord[],
  record: LexConversationRecord,
): LexConversationRecord[] {
  const rest = existing.filter((c) => c.id !== record.id);
  return [record, ...rest]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_SAVED_CONVERSATIONS);
}

/**
 * Updates the student's tracked reading position (book, chapter, page, total pages,
 * furthest page reached) without counting it as a new conversation turn.
 * Returns the original profile reference when nothing meaningful changed.
 */
export function recordReadingPosition(
  profile: LexLearningProfile,
  context: {
    bookId: number;
    bookTitle?: string | undefined;
    chapterTitle?: string | undefined;
    pageNumber?: number | undefined;
    totalPages?: number | undefined;
  },
): LexLearningProfile {
  if (!(context.bookId > 0)) return profile;
  const bookTitle = sanitizeShortText(context.bookTitle, 140) || `Book #${context.bookId}`;
  const chapterTitle = sanitizeShortText(context.chapterTitle, 120) || undefined;
  const pageNumber =
    typeof context.pageNumber === "number" &&
    Number.isFinite(context.pageNumber) &&
    context.pageNumber > 0
      ? Math.floor(context.pageNumber)
      : undefined;
  const totalPages =
    typeof context.totalPages === "number" &&
    Number.isFinite(context.totalPages) &&
    context.totalPages > 0
      ? Math.floor(context.totalPages)
      : undefined;
  if (!pageNumber && !chapterTitle) return profile;

  const existing = profile.booksDiscussed.find((b) => b.bookId === context.bookId);
  if (existing) {
    const nextFurthest =
      pageNumber !== undefined
        ? Math.max(existing.furthestPageReached ?? 0, pageNumber)
        : existing.furthestPageReached;
    const unchanged =
      existing.bookTitle === bookTitle &&
      existing.lastChapterTitle === (chapterTitle ?? existing.lastChapterTitle) &&
      existing.lastPageNumber === (pageNumber ?? existing.lastPageNumber) &&
      existing.totalPages === (totalPages ?? existing.totalPages) &&
      existing.furthestPageReached === nextFurthest;
    if (unchanged) return profile;

    const now = new Date().toISOString();
    const updated: LexBookMemoryItem = {
      ...existing,
      bookTitle,
      lastChapterTitle: chapterTitle ?? existing.lastChapterTitle,
      lastPageNumber: pageNumber ?? existing.lastPageNumber,
      totalPages: totalPages ?? existing.totalPages,
      furthestPageReached: nextFurthest,
      lastDiscussedAt: now,
    };
    const rest = profile.booksDiscussed.filter((b) => b.bookId !== context.bookId);
    return {
      ...profile,
      booksDiscussed: [updated, ...rest].slice(0, MAX_BOOK_MEMORY_ITEMS),
      updatedAt: now,
    };
  }

  const now = new Date().toISOString();
  const created: LexBookMemoryItem = {
    bookId: context.bookId,
    bookTitle,
    chaptersDiscussed: [],
    discussionCount: 0,
    lastDiscussedAt: now,
    lastChapterTitle: chapterTitle,
    lastPageNumber: pageNumber,
    totalPages,
    furthestPageReached: pageNumber,
  };
  return {
    ...profile,
    booksDiscussed: [created, ...profile.booksDiscussed].slice(0, MAX_BOOK_MEMORY_ITEMS),
    updatedAt: now,
  };
}

/**
 * Applies structured learning signals from a completed turn to the student's
 * learning profile using bounded, gradual adaptation (never jumping wildly on one message).
 */
export function applyLearningUpdate(
  profile: LexLearningProfile,
  update: LexLearningUpdate,
  context: {
    bookId: number;
    bookTitle?: string | undefined;
    chapterTitle?: string | undefined;
    pageNumber?: number | undefined;
    totalPages?: number | undefined;
    citations?: LexMemoryCitation[] | undefined;
  },
): LexLearningProfile {
  const now = new Date().toISOString();
  let nextScore = profile.levelSignalScore;

  if (
    typeof update.suggestedLevelDelta === "number" &&
    Number.isFinite(update.suggestedLevelDelta)
  ) {
    const clampedDelta = Math.max(-1, Math.min(1, update.suggestedLevelDelta));
    nextScore = Math.max(-6, Math.min(6, nextScore + clampedDelta));
  }

  let nextAdaptedLevel: LexResolvedLevel = profile.adaptedLevel;
  if (nextScore <= -2.5) nextAdaptedLevel = "simpler";
  else if (nextScore >= 2.5) nextAdaptedLevel = "deeper";
  else if (Math.abs(nextScore) <= 1) nextAdaptedLevel = "balanced";

  const nextVocab = [...profile.struggledVocabulary];
  for (const rawWord of update.struggledWords ?? []) {
    const word = sanitizeShortText(rawWord, 48).toLowerCase();
    if (!word || word.length < 2) continue;
    const idx = nextVocab.findIndex((v) => v.word === word);
    if (idx >= 0) {
      const prev = nextVocab[idx]!;
      nextVocab[idx] = {
        ...prev,
        lookupCount: Math.min(999, prev.lookupCount + 1),
        bookId: context.bookId || prev.bookId,
        bookTitle: sanitizeShortText(context.bookTitle, 120) || prev.bookTitle,
        chapterTitle: sanitizeShortText(context.chapterTitle, 120) || prev.chapterTitle,
        lastAskedAt: now,
      };
    } else {
      nextVocab.unshift({
        word,
        bookId: context.bookId > 0 ? context.bookId : undefined,
        bookTitle: sanitizeShortText(context.bookTitle, 120) || undefined,
        chapterTitle: sanitizeShortText(context.chapterTitle, 120) || undefined,
        lookupCount: 1,
        resolved: false,
        lastAskedAt: now,
      });
    }
  }

  for (const rawResolved of update.resolvedWords ?? []) {
    const word = sanitizeShortText(rawResolved, 48).toLowerCase();
    const idx = nextVocab.findIndex((v) => v.word === word);
    if (idx >= 0) {
      nextVocab[idx] = { ...nextVocab[idx]!, resolved: true, lastAskedAt: now };
    }
  }

  nextVocab.sort((a, b) => b.lastAskedAt.localeCompare(a.lastAskedAt));

  const nextConcepts = [...profile.understoodConcepts];
  for (const rawConcept of update.understoodConcepts ?? []) {
    const concept = sanitizeShortText(rawConcept, 64);
    if (!concept) continue;
    const idx = nextConcepts.findIndex((c) => c.concept.toLowerCase() === concept.toLowerCase());
    if (idx >= 0) {
      const prev = nextConcepts[idx]!;
      nextConcepts[idx] = {
        ...prev,
        evidenceCount: Math.min(999, prev.evidenceCount + 1),
        bookId: context.bookId || prev.bookId,
        lastShownAt: now,
      };
    } else {
      nextConcepts.unshift({
        concept,
        bookId: context.bookId > 0 ? context.bookId : undefined,
        evidenceCount: 1,
        lastShownAt: now,
      });
    }
  }
  nextConcepts.sort((a, b) => b.lastShownAt.localeCompare(a.lastShownAt));

  const nextBooks = [...profile.booksDiscussed];
  const bookTitle = sanitizeShortText(context.bookTitle, 140);
  const chapterTitle = sanitizeShortText(update.discussedChapter ?? context.chapterTitle, 120);
  const pageNumber =
    typeof context.pageNumber === "number" &&
    Number.isFinite(context.pageNumber) &&
    context.pageNumber > 0
      ? Math.floor(context.pageNumber)
      : undefined;
  const totalPages =
    typeof context.totalPages === "number" &&
    Number.isFinite(context.totalPages) &&
    context.totalPages > 0
      ? Math.floor(context.totalPages)
      : undefined;

  const mergePassages = (
    existing: LexDiscussedPassageItem[] = [],
  ): LexDiscussedPassageItem[] | undefined => {
    const fresh: LexDiscussedPassageItem[] = [];
    for (const cit of context.citations ?? []) {
      const label = sanitizeShortText(cit.label, 120);
      const pg =
        typeof cit.pageNumber === "number" && Number.isFinite(cit.pageNumber) && cit.pageNumber > 0
          ? Math.floor(cit.pageNumber)
          : 0;
      if (!label || !pg) continue;
      fresh.push({
        label,
        chapterTitle: sanitizeShortText(cit.chapterTitle, 120) || undefined,
        pageNumber: pg,
        excerpt: sanitizeShortText(cit.excerpt, 200),
        discussedAt: now,
      });
    }
    if (fresh.length === 0) return existing.length > 0 ? existing : undefined;
    const seen = new Set<string>();
    const combined: LexDiscussedPassageItem[] = [];
    for (const item of [...fresh, ...existing]) {
      const key = `${item.pageNumber}:${item.label.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
      if (combined.length >= MAX_DISCUSSED_PASSAGES_PER_BOOK) break;
    }
    return combined;
  };

  if (context.bookId > 0 && bookTitle) {
    const idx = nextBooks.findIndex((b) => b.bookId === context.bookId);
    if (idx >= 0) {
      const prev = nextBooks[idx]!;
      const chapters = chapterTitle
        ? Array.from(new Set([chapterTitle, ...prev.chaptersDiscussed])).slice(
            0,
            MAX_CHAPTERS_PER_BOOK_MEMORY,
          )
        : prev.chaptersDiscussed;
      const furthest =
        pageNumber !== undefined
          ? Math.max(prev.furthestPageReached ?? 0, pageNumber)
          : prev.furthestPageReached;
      nextBooks[idx] = {
        ...prev,
        bookTitle,
        chaptersDiscussed: chapters,
        discussionCount: Math.min(9999, prev.discussionCount + 1),
        lastDiscussedAt: now,
        lastChapterTitle: sanitizeShortText(context.chapterTitle, 120) || prev.lastChapterTitle,
        lastPageNumber: pageNumber ?? prev.lastPageNumber,
        totalPages: totalPages ?? prev.totalPages,
        furthestPageReached: furthest,
        discussedPassages: mergePassages(prev.discussedPassages),
      };
    } else {
      nextBooks.unshift({
        bookId: context.bookId,
        bookTitle,
        chaptersDiscussed: chapterTitle ? [chapterTitle] : [],
        discussionCount: 1,
        lastDiscussedAt: now,
        lastChapterTitle: sanitizeShortText(context.chapterTitle, 120) || undefined,
        lastPageNumber: pageNumber,
        totalPages,
        furthestPageReached: pageNumber,
        discussedPassages: mergePassages([]),
      });
    }
  }
  nextBooks.sort((a, b) => b.lastDiscussedAt.localeCompare(a.lastDiscussedAt));

  // Only auto-adjust explanation style if student left it on "auto" or explicitly requested a style change
  const nextStyle = update.detectedStyle ?? profile.preferredStyle;

  return {
    ...profile,
    adaptedLevel: nextAdaptedLevel,
    levelSignalScore: nextScore,
    preferredStyle: nextStyle,
    struggledVocabulary: nextVocab.slice(0, MAX_VOCAB_MEMORY_ITEMS),
    understoodConcepts: nextConcepts.slice(0, MAX_CONCEPT_MEMORY_ITEMS),
    booksDiscussed: nextBooks.slice(0, MAX_BOOK_MEMORY_ITEMS),
    updatedAt: now,
  };
}

/**
 * Builds the compact, privacy-safe, spoiler-aware memory payload sent to /api/lex-chat.
 */
export function buildLexMemoryContextPayload(
  profile: LexLearningProfile,
  currentBookId: number,
  opts?: {
    currentPageNumber?: number | undefined;
    currentTotalPages?: number | undefined;
    currentChapterTitle?: string | undefined;
    allowSpoilers?: boolean | undefined;
    notebookWords?: string[] | undefined;
  },
): LexMemoryContextPayload {
  const unresolvedVocabSet = new Set(
    profile.struggledVocabulary
      .filter((v) => !v.resolved)
      .slice(0, 10)
      .map((v) => v.word),
  );
  // Optionally include a few saved Vocabulary Notebook words for the current book
  for (const raw of opts?.notebookWords ?? []) {
    const clean = sanitizeShortText(raw, 48).toLowerCase();
    if (clean && !unresolvedVocabSet.has(clean) && unresolvedVocabSet.size < 12) {
      unresolvedVocabSet.add(clean);
    }
  }
  const unresolvedVocab = Array.from(unresolvedVocabSet).slice(0, 12);

  const resolvedVocab = profile.struggledVocabulary
    .filter((v) => v.resolved)
    .slice(0, 10)
    .map((v) => v.word);

  const masteredConcepts = profile.understoodConcepts
    .filter((c) => c.evidenceCount >= 2)
    .slice(0, 8)
    .map((c) => c.concept);
  const understoodConcepts = profile.understoodConcepts
    .filter((c) => c.evidenceCount < 2)
    .slice(0, 8)
    .map((c) => c.concept);

  const currentBookEntry = profile.booksDiscussed.find((b) => b.bookId === currentBookId);
  const recentBooks = profile.booksDiscussed
    .filter((b) => b.bookId !== currentBookId && b.discussionCount > 0)
    .slice(0, 4)
    .map((b) => ({
      bookTitle: b.bookTitle,
      chapters: b.chaptersDiscussed.slice(0, 3),
    }));

  const effectivePage =
    typeof opts?.currentPageNumber === "number" && opts.currentPageNumber > 0
      ? Math.floor(opts.currentPageNumber)
      : currentBookEntry?.lastPageNumber;
  const effectiveTotal =
    typeof opts?.currentTotalPages === "number" && opts.currentTotalPages > 0
      ? Math.floor(opts.currentTotalPages)
      : currentBookEntry?.totalPages;
  const effectiveChapter =
    sanitizeShortText(opts?.currentChapterTitle, 120) || currentBookEntry?.lastChapterTitle;

  const spoilerLimit =
    !opts?.allowSpoilers && typeof effectivePage === "number" && effectivePage > 0
      ? effectivePage
      : undefined;

  const safePassages = (currentBookEntry?.discussedPassages ?? [])
    .filter((p) => spoilerLimit === undefined || p.pageNumber <= spoilerLimit)
    .slice(0, 6)
    .map((p) => ({
      label: p.label,
      ...(p.chapterTitle ? { chapterTitle: p.chapterTitle } : {}),
      pageNumber: p.pageNumber,
      excerpt: p.excerpt.slice(0, 180),
    }));

  const currentBookPosition =
    effectivePage !== undefined
      ? {
          ...(effectiveChapter ? { chapterTitle: effectiveChapter } : {}),
          pageNumber: effectivePage,
          ...(effectiveTotal !== undefined ? { totalPages: effectiveTotal } : {}),
          ...(currentBookEntry?.furthestPageReached !== undefined && spoilerLimit === undefined
            ? { furthestPageReached: currentBookEntry.furthestPageReached }
            : {}),
          ...(effectiveTotal !== undefined && effectiveTotal > 0
            ? {
                percent: Math.min(
                  100,
                  Math.max(1, Math.round((effectivePage / effectiveTotal) * 100)),
                ),
              }
            : {}),
        }
      : undefined;

  return {
    preferredLevel: profile.preferredLevel,
    adaptedLevel: profile.adaptedLevel,
    preferredStyle: profile.preferredStyle,
    ...(unresolvedVocab.length > 0 ? { struggledVocabulary: unresolvedVocab } : {}),
    ...(resolvedVocab.length > 0 ? { resolvedVocabulary: resolvedVocab } : {}),
    ...(understoodConcepts.length > 0 ? { understoodConcepts } : {}),
    ...(masteredConcepts.length > 0 ? { masteredConcepts } : {}),
    ...(recentBooks.length > 0 ? { recentBooks } : {}),
    ...(currentBookEntry && currentBookEntry.chaptersDiscussed.length > 0
      ? { currentBookChapters: currentBookEntry.chaptersDiscussed.slice(0, 6) }
      : {}),
    ...(currentBookPosition ? { currentBookPosition } : {}),
    ...(safePassages.length > 0 ? { discussedPassages: safePassages } : {}),
  };
}

export function resolveEffectiveExplanationLevel(profile: LexLearningProfile): LexResolvedLevel {
  return profile.preferredLevel === "auto" ? profile.adaptedLevel : profile.preferredLevel;
}
