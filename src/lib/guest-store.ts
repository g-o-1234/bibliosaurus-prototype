import { sortAnnotationsByLocation, type BookAnnotation } from "./annotations";
import { scopedStorageGet, scopedStorageSet } from "./account-switcher";

export type FavoriteBook = {
  id: number;
  title: string;
  authors: string;
  cover: string | null;
  subjects: string[];
  addedAt: string;
};

export type VocabEntry = {
  id: string;
  word: string;
  definition: string;
  pos?: string;
  pronunciation?: string;
  example?: string;
  passage?: string;
  translation?: string;
  sourceLang?: string;
  targetLang?: string;
  bookId?: number;
  bookTitle?: string;
  chapterTitle?: string;
  pageNumber?: number;
  collectionIds?: string[];
  familiar?: boolean;
  familiarAt?: string;
  reviewCount?: number;
  correctCount?: number;
  lastReviewedAt?: string;
  savedAt: string;
};

export type VocabCollection = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type QuizAttemptRecord = {
  key: string; // `${bookId}:${chapterKey}`
  bookId: number;
  bookTitle?: string;
  chapterTitle: string;
  bestScore: number;
  lastScore?: number;
  attempts?: number;
  total: number;
  passed: boolean;
  energyEarned: number;
  updatedAt: string;
};

export type ChapterReadRecord = {
  key: string; // `${bookId}:${chapterKey}`
  bookId: number;
  bookTitle: string;
  chapterKey: string;
  chapterTitle: string;
  chapterIndex: number;
  totalChapters: number;
  completed: boolean;
  firstReadAt: string;
  lastReadAt: string;
};

export type CollectionBookRef = {
  id: number;
  title: string;
  authors: string;
  cover: string | null;
  subjects: string[];
  addedAt: string;
};

export type CustomCollection = {
  id: string;
  name: string;
  description?: string;
  books: CollectionBookRef[];
  createdAt: string;
  updatedAt: string;
};

const FAVORITES_KEY = "bibliosaurus:guest:favorites:v1";
const VOCAB_KEY = "bibliosaurus:guest:vocabulary:v1";
const VOCAB_COLLECTIONS_KEY = "bibliosaurus:guest:vocab-collections:v1";
const QUIZ_KEY = "bibliosaurus:guest:quizzes:v1";
const ZH_SCRIPT_KEY = "bibliosaurus:zh-script:v1";
const READER_FONT_KEY = "bibliosaurus:reader-font:v1";
const READING_ACCESSIBILITY_KEY = "bibliosaurus:reading-accessibility:v1";
const TTS_SETTINGS_KEY = "bibliosaurus:tts-settings:v1";
const TTS_RESUME_KEY = "bibliosaurus:tts-resume:v1";
const BILINGUAL_SETTINGS_KEY = "bibliosaurus:bilingual-settings:v1";
const ANNOTATIONS_KEY = "bibliosaurus:guest:annotations:v1";
const COLLECTIONS_KEY = "bibliosaurus:guest:collections:v1";
const CHAPTERS_KEY = "bibliosaurus:guest:chapters:v1";
const CHAPTERS_SEEDED_KEY = "bibliosaurus:guest:chapters-seeded:v1";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = scopedStorageGet(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    scopedStorageSet(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota errors */
  }
}

/* ---------- Favorites ---------- */

export function getFavorites(): FavoriteBook[] {
  return readJson<FavoriteBook[]>(FAVORITES_KEY, []);
}

export function isFavoriteBook(bookId: number): boolean {
  return getFavorites().some((b) => b.id === bookId);
}

export function toggleFavoriteBook(book: Omit<FavoriteBook, "addedAt">): {
  favorited: boolean;
  favorites: FavoriteBook[];
} {
  const list = getFavorites();
  const exists = list.some((b) => b.id === book.id);
  const next = exists
    ? list.filter((b) => b.id !== book.id)
    : [{ ...book, addedAt: new Date().toISOString() }, ...list];
  writeJson(FAVORITES_KEY, next);
  return { favorited: !exists, favorites: next };
}

export function removeFavoriteBook(bookId: number): FavoriteBook[] {
  const next = getFavorites().filter((b) => b.id !== bookId);
  writeJson(FAVORITES_KEY, next);
  return next;
}

/* ---------- Vocabulary Notebook ---------- */

export function getVocabulary(): VocabEntry[] {
  return readJson<VocabEntry[]>(VOCAB_KEY, []);
}

export function hasSavedVocabWord(word: string): boolean {
  const norm = word.trim().toLowerCase();
  return getVocabulary().some((entry) => entry.word.toLowerCase() === norm);
}

export function saveVocabularyWord(entry: Omit<VocabEntry, "id" | "savedAt">): VocabEntry[] {
  const list = getVocabulary();
  const norm = entry.word.trim().toLowerCase();
  const existing = list.find((item) => item.word.toLowerCase() === norm);
  const filtered = list.filter((item) => item.word.toLowerCase() !== norm);
  const mergedCollectionIds = entry.collectionIds ?? existing?.collectionIds;
  const saved: VocabEntry = {
    ...(existing ?? {}),
    ...entry,
    id: existing?.id ?? `${norm}-${Date.now()}`,
    word: entry.word.trim(),
    passage: entry.passage ?? existing?.passage,
    chapterTitle: entry.chapterTitle ?? existing?.chapterTitle,
    pageNumber: entry.pageNumber ?? existing?.pageNumber,
    sourceLang: entry.sourceLang ?? existing?.sourceLang,
    targetLang: entry.targetLang ?? existing?.targetLang,
    translation: entry.translation ?? existing?.translation,
    collectionIds:
      mergedCollectionIds && mergedCollectionIds.length > 0
        ? [...new Set(mergedCollectionIds)]
        : undefined,
    familiar: entry.familiar ?? existing?.familiar,
    familiarAt: entry.familiarAt ?? existing?.familiarAt,
    reviewCount: entry.reviewCount ?? existing?.reviewCount,
    correctCount: entry.correctCount ?? existing?.correctCount,
    lastReviewedAt: entry.lastReviewedAt ?? existing?.lastReviewedAt,
    savedAt: existing?.savedAt ?? new Date().toISOString(),
  };
  const next: VocabEntry[] = [saved, ...filtered];
  writeJson(VOCAB_KEY, next);
  return next;
}

export function setVocabularyFamiliar(wordOrId: string, familiar: boolean): VocabEntry[] {
  const norm = wordOrId.trim().toLowerCase();
  const now = new Date().toISOString();
  const next = getVocabulary().map((entry) => {
    if (entry.id !== wordOrId && entry.word.toLowerCase() !== norm) return entry;
    return {
      ...entry,
      familiar,
      familiarAt: familiar ? now : undefined,
    };
  });
  writeJson(VOCAB_KEY, next);
  return next;
}

export function recordVocabularyReview(
  wordOrId: string,
  remembered: boolean,
  markFamiliarWhenRemembered = false,
): VocabEntry[] {
  const norm = wordOrId.trim().toLowerCase();
  const now = new Date().toISOString();
  const next = getVocabulary().map((entry) => {
    if (entry.id !== wordOrId && entry.word.toLowerCase() !== norm) return entry;
    const reviewCount = (entry.reviewCount ?? 0) + 1;
    const correctCount = (entry.correctCount ?? 0) + (remembered ? 1 : 0);
    const shouldMarkFamiliar = markFamiliarWhenRemembered && remembered;
    return {
      ...entry,
      reviewCount,
      correctCount,
      lastReviewedAt: now,
      ...(shouldMarkFamiliar ? { familiar: true, familiarAt: entry.familiarAt ?? now } : {}),
    };
  });
  writeJson(VOCAB_KEY, next);
  return next;
}

export function removeVocabularyWord(wordOrId: string): VocabEntry[] {
  const norm = wordOrId.trim().toLowerCase();
  const next = getVocabulary().filter(
    (entry) => entry.id !== wordOrId && entry.word.toLowerCase() !== norm,
  );
  writeJson(VOCAB_KEY, next);
  return next;
}

/* ---------- Vocabulary Word Collections ---------- */

export function getVocabCollections(): VocabCollection[] {
  return readJson<VocabCollection[]>(VOCAB_COLLECTIONS_KEY, []);
}

export function createVocabCollection(name: string): {
  created: VocabCollection;
  collections: VocabCollection[];
} {
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) throw new Error("Enter a collection name.");
  const existing = getVocabCollections();
  if (existing.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`You already have a word collection named “${cleanName}”.`);
  }
  const now = new Date().toISOString();
  const created: VocabCollection = {
    id: generateId("vcol"),
    name: cleanName,
    createdAt: now,
    updatedAt: now,
  };
  const next = [created, ...existing];
  writeJson(VOCAB_COLLECTIONS_KEY, next);
  return { created, collections: next };
}

export function renameVocabCollection(collectionId: string, name: string): VocabCollection[] {
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) throw new Error("Enter a collection name.");
  const existing = getVocabCollections();
  if (
    existing.some((c) => c.id !== collectionId && c.name.toLowerCase() === cleanName.toLowerCase())
  ) {
    throw new Error(`Another collection is already named “${cleanName}”.`);
  }
  const now = new Date().toISOString();
  const next = existing.map((c) =>
    c.id === collectionId ? { ...c, name: cleanName, updatedAt: now } : c,
  );
  writeJson(VOCAB_COLLECTIONS_KEY, next);
  return next;
}

export function deleteVocabCollection(collectionId: string): {
  collections: VocabCollection[];
  vocabulary: VocabEntry[];
} {
  const collections = getVocabCollections().filter((c) => c.id !== collectionId);
  writeJson(VOCAB_COLLECTIONS_KEY, collections);
  const vocabulary = getVocabulary().map((entry) => {
    if (!entry.collectionIds?.includes(collectionId)) return entry;
    const rest = entry.collectionIds.filter((id) => id !== collectionId);
    return { ...entry, collectionIds: rest.length > 0 ? rest : undefined };
  });
  writeJson(VOCAB_KEY, vocabulary);
  return { collections, vocabulary };
}

export function toggleWordInVocabCollection(wordOrId: string, collectionId: string): VocabEntry[] {
  const norm = wordOrId.trim().toLowerCase();
  const next = getVocabulary().map((entry) => {
    if (entry.id !== wordOrId && entry.word.toLowerCase() !== norm) return entry;
    const current = entry.collectionIds ?? [];
    const exists = current.includes(collectionId);
    const updated = exists
      ? current.filter((id) => id !== collectionId)
      : [...current, collectionId];
    return {
      ...entry,
      collectionIds: updated.length > 0 ? updated : undefined,
    };
  });
  writeJson(VOCAB_KEY, next);
  return next;
}

/* ---------- Quiz History ---------- */

export function getQuizHistory(): Record<string, QuizAttemptRecord> {
  return readJson<Record<string, QuizAttemptRecord>>(QUIZ_KEY, {});
}

export function saveQuizAttempt(record: QuizAttemptRecord) {
  const history = getQuizHistory();
  const prev = history[record.key];
  history[record.key] = prev
    ? {
        ...record,
        bookTitle: record.bookTitle ?? prev.bookTitle,
        bestScore: Math.max(prev.bestScore, record.bestScore),
        lastScore: record.bestScore,
        attempts: (prev.attempts ?? 1) + 1,
        passed: prev.passed || record.passed,
        energyEarned: prev.energyEarned + record.energyEarned,
      }
    : {
        ...record,
        lastScore: record.bestScore,
        attempts: record.attempts ?? 1,
      };
  writeJson(QUIZ_KEY, history);
  return history;
}

/* ---------- Chapters Read Progress ---------- */

export function getChaptersRead(): ChapterReadRecord[] {
  return readJson<ChapterReadRecord[]>(CHAPTERS_KEY, []);
}

export function recordChapterRead(input: {
  bookId: number;
  bookTitle: string;
  chapterKey: string;
  chapterTitle: string;
  chapterIndex: number;
  totalChapters: number;
  completed?: boolean;
}): ChapterReadRecord[] {
  const key = `${input.bookId}:${input.chapterKey}`;
  const now = new Date().toISOString();
  const list = getChaptersRead();
  const existingIdx = list.findIndex((item) => item.key === key);
  if (existingIdx >= 0) {
    const prev = list[existingIdx]!;
    const updated: ChapterReadRecord = {
      ...prev,
      bookTitle: input.bookTitle || prev.bookTitle,
      chapterTitle: input.chapterTitle || prev.chapterTitle,
      chapterIndex: input.chapterIndex,
      totalChapters: Math.max(prev.totalChapters, input.totalChapters),
      completed: prev.completed || Boolean(input.completed),
      lastReadAt: now,
    };
    const next = [...list];
    next[existingIdx] = updated;
    writeJson(CHAPTERS_KEY, next);
    return next;
  }
  const created: ChapterReadRecord = {
    key,
    bookId: input.bookId,
    bookTitle: input.bookTitle,
    chapterKey: input.chapterKey,
    chapterTitle: input.chapterTitle,
    chapterIndex: input.chapterIndex,
    totalChapters: Math.max(1, input.totalChapters),
    completed: Boolean(input.completed),
    firstReadAt: now,
    lastReadAt: now,
  };
  const next = [created, ...list];
  writeJson(CHAPTERS_KEY, next);
  return next;
}

export function markBookChaptersCompleted(bookId: number): ChapterReadRecord[] {
  const now = new Date().toISOString();
  let changed = false;
  const next = getChaptersRead().map((item) => {
    if (item.bookId !== bookId || item.completed) return item;
    changed = true;
    return { ...item, completed: true, lastReadAt: now };
  });
  if (changed) writeJson(CHAPTERS_KEY, next);
  return next;
}

export function seedDemoChaptersIfNeeded() {
  if (typeof window === "undefined") return;
  try {
    if (scopedStorageGet(CHAPTERS_SEEDED_KEY)) return;
    if (getChaptersRead().length > 0) {
      scopedStorageSet(CHAPTERS_SEEDED_KEY, "1");
      return;
    }
    const dayAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
    const seeded: ChapterReadRecord[] = [];
    const addRange = (
      bookId: number,
      bookTitle: string,
      count: number,
      totalChapters: number,
      completedCount: number,
      daysOffset: number,
    ) => {
      for (let i = 0; i < count; i++) {
        seeded.push({
          key: `${bookId}:sec-${i}`,
          bookId,
          bookTitle,
          chapterKey: `sec-${i}`,
          chapterTitle: `Chapter ${i + 1}`,
          chapterIndex: i,
          totalChapters,
          completed: i < completedCount,
          firstReadAt: dayAgo(daysOffset),
          lastReadAt: dayAgo(daysOffset),
        });
      }
    };
    addRange(55, "The Wonderful Wizard of Oz", 24, 24, 24, 2);
    addRange(16, "Peter Pan", 17, 17, 17, 3);
    addRange(11, "Alice's Adventures in Wonderland", 4, 12, 3, 0);
    addRange(120, "Treasure Island", 3, 34, 2, 1);
    writeJson(CHAPTERS_KEY, seeded);
    scopedStorageSet(CHAPTERS_SEEDED_KEY, "1");
  } catch {
    /* ignore storage unavailable */
  }
}

/* ---------- Chinese Script Preference ---------- */

export function getSavedChineseScript(): "original" | "simplified" | "traditional" {
  const val = readJson<string>(ZH_SCRIPT_KEY, "original");
  if (val === "simplified" || val === "traditional") return val;
  return "original";
}

export function saveChineseScript(script: "original" | "simplified" | "traditional") {
  writeJson(ZH_SCRIPT_KEY, script);
}

/* ---------- Reader Font Preference ---------- */

export type ReaderFontOption = "default" | "opendyslexic";

export function getSavedReaderFont(): ReaderFontOption {
  const val = readJson<string>(READER_FONT_KEY, "default");
  return val === "opendyslexic" ? "opendyslexic" : "default";
}

export function saveReaderFont(font: ReaderFontOption) {
  writeJson(READER_FONT_KEY, font);
  // Keep unified reading accessibility record aligned when font is updated directly
  if (typeof window !== "undefined") {
    try {
      const raw = scopedStorageGet(READING_ACCESSIBILITY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ReadingAccessibilitySettings>;
        writeJson(
          READING_ACCESSIBILITY_KEY,
          sanitizeReadingAccessibility({ ...parsed, fontFamily: font }),
        );
      }
    } catch {
      /* ignore corrupt cache */
    }
  }
}

/* ---------- Reading Accessibility Settings ---------- */

export type ReaderThemeOption = "light" | "sepia" | "dark";

export type ReadingAccessibilitySettings = {
  fontSize: number; // 14..32 px
  lineSpacing: number; // 1.2..2.4
  marginPx: number; // 12..96 px horizontal padding
  textWidth: number; // 480..960 px max reading column width
  theme: ReaderThemeOption;
  fontFamily: ReaderFontOption;
  reducedMotion: boolean;
  highlightCurrentSentence: boolean;
};

export const READING_ACCESSIBILITY_LIMITS = {
  fontSize: { min: 14, max: 32, step: 1 },
  lineSpacing: { min: 1.2, max: 2.4, step: 0.1 },
  marginPx: { min: 12, max: 96, step: 4 },
  textWidth: { min: 480, max: 960, step: 20 },
} as const;

export const DEFAULT_READING_ACCESSIBILITY: ReadingAccessibilitySettings = {
  fontSize: 20,
  lineSpacing: 1.7,
  marginPx: 20,
  textWidth: 680,
  theme: "light",
  fontFamily: "default",
  reducedMotion: false,
  highlightCurrentSentence: true,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number, decimals = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  if (decimals <= 0) return Math.round(clamped);
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function sanitizeReadingAccessibility(
  raw: Partial<ReadingAccessibilitySettings> | null | undefined,
  fallbackFont: ReaderFontOption = "default",
): ReadingAccessibilitySettings {
  const input = raw ?? {};
  const theme: ReaderThemeOption =
    input.theme === "dark" || input.theme === "sepia" || input.theme === "light"
      ? input.theme
      : DEFAULT_READING_ACCESSIBILITY.theme;
  const fontFamily: ReaderFontOption =
    input.fontFamily === "opendyslexic"
      ? "opendyslexic"
      : input.fontFamily === "default"
        ? "default"
        : fallbackFont;

  return {
    fontSize: clampNumber(
      input.fontSize,
      READING_ACCESSIBILITY_LIMITS.fontSize.min,
      READING_ACCESSIBILITY_LIMITS.fontSize.max,
      DEFAULT_READING_ACCESSIBILITY.fontSize,
    ),
    lineSpacing: clampNumber(
      input.lineSpacing,
      READING_ACCESSIBILITY_LIMITS.lineSpacing.min,
      READING_ACCESSIBILITY_LIMITS.lineSpacing.max,
      DEFAULT_READING_ACCESSIBILITY.lineSpacing,
      1,
    ),
    marginPx: clampNumber(
      input.marginPx,
      READING_ACCESSIBILITY_LIMITS.marginPx.min,
      READING_ACCESSIBILITY_LIMITS.marginPx.max,
      DEFAULT_READING_ACCESSIBILITY.marginPx,
    ),
    textWidth: clampNumber(
      input.textWidth,
      READING_ACCESSIBILITY_LIMITS.textWidth.min,
      READING_ACCESSIBILITY_LIMITS.textWidth.max,
      DEFAULT_READING_ACCESSIBILITY.textWidth,
    ),
    theme,
    fontFamily,
    reducedMotion:
      typeof input.reducedMotion === "boolean"
        ? input.reducedMotion
        : DEFAULT_READING_ACCESSIBILITY.reducedMotion,
    highlightCurrentSentence:
      typeof input.highlightCurrentSentence === "boolean"
        ? input.highlightCurrentSentence
        : DEFAULT_READING_ACCESSIBILITY.highlightCurrentSentence,
  };
}

export const READING_A11Y_CHANGE_EVENT = "bibliosaurus:reading-accessibility-change";

export function applyReducedMotionToDocument(enabled: boolean) {
  if (typeof document === "undefined") return;
  if (enabled) {
    document.documentElement.dataset.reducedMotion = "true";
  } else {
    delete document.documentElement.dataset.reducedMotion;
  }
}

export function getSavedReadingAccessibility(): ReadingAccessibilitySettings {
  const legacyFont = getSavedReaderFont();
  const raw = readJson<Partial<ReadingAccessibilitySettings> | null>(
    READING_ACCESSIBILITY_KEY,
    null,
  );
  if (!raw) {
    return sanitizeReadingAccessibility({ fontFamily: legacyFont }, legacyFont);
  }
  return sanitizeReadingAccessibility(raw, legacyFont);
}

export function saveReadingAccessibility(
  patch: Partial<ReadingAccessibilitySettings>,
): ReadingAccessibilitySettings {
  const current = getSavedReadingAccessibility();
  const next = sanitizeReadingAccessibility({ ...current, ...patch }, current.fontFamily);
  writeJson(READING_ACCESSIBILITY_KEY, next);
  if (patch.fontFamily !== undefined) {
    writeJson(READER_FONT_KEY, next.fontFamily);
  }
  applyReducedMotionToDocument(next.reducedMotion);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(READING_A11Y_CHANGE_EVENT, { detail: next }));
  }
  return next;
}

export function resetReadingAccessibility(): ReadingAccessibilitySettings {
  const next = { ...DEFAULT_READING_ACCESSIBILITY };
  writeJson(READING_ACCESSIBILITY_KEY, next);
  writeJson(READER_FONT_KEY, next.fontFamily);
  applyReducedMotionToDocument(next.reducedMotion);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(READING_A11Y_CHANGE_EVENT, { detail: next }));
  }
  return next;
}

/* ---------- Optional Text-to-Speech Settings & Resume State ---------- */

export type TtsSettings = {
  rate: number;
  voiceURI: string | null;
  autoTurnPage: boolean;
};

export type TtsResumePosition = {
  bookId: number;
  page: number;
  sentenceIndex: number;
  updatedAt: string;
};

const DEFAULT_TTS_SETTINGS: TtsSettings = {
  rate: 1,
  voiceURI: null,
  autoTurnPage: true,
};

export function getSavedTtsSettings(): TtsSettings {
  const raw = readJson<Partial<TtsSettings>>(TTS_SETTINGS_KEY, {});
  const rate = typeof raw.rate === "number" && raw.rate >= 0.5 && raw.rate <= 2.5 ? raw.rate : 1;
  return {
    rate,
    voiceURI: typeof raw.voiceURI === "string" && raw.voiceURI ? raw.voiceURI : null,
    autoTurnPage:
      typeof raw.autoTurnPage === "boolean" ? raw.autoTurnPage : DEFAULT_TTS_SETTINGS.autoTurnPage,
  };
}

export function saveTtsSettings(patch: Partial<TtsSettings>): TtsSettings {
  const next: TtsSettings = {
    ...getSavedTtsSettings(),
    ...patch,
  };
  writeJson(TTS_SETTINGS_KEY, next);
  return next;
}

export function getTtsResumePosition(bookId: number): TtsResumePosition | null {
  const map = readJson<Record<string, TtsResumePosition>>(TTS_RESUME_KEY, {});
  const rec = map[String(bookId)];
  if (!rec || typeof rec.page !== "number" || typeof rec.sentenceIndex !== "number") {
    return null;
  }
  return rec;
}

export function saveTtsResumePosition(bookId: number, page: number, sentenceIndex: number) {
  const map = readJson<Record<string, TtsResumePosition>>(TTS_RESUME_KEY, {});
  map[String(bookId)] = {
    bookId,
    page: Math.max(0, page),
    sentenceIndex: Math.max(0, sentenceIndex),
    updatedAt: new Date().toISOString(),
  };
  // Keep recent 30 books to avoid unbounded storage growth
  const entries = Object.entries(map)
    .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))
    .slice(0, 30);
  writeJson(TTS_RESUME_KEY, Object.fromEntries(entries));
}

/* ---------- Optional Bilingual Reading Settings ---------- */

export type BilingualSettings = {
  layoutMode: "side-by-side" | "sentence-level";
  targetLang: string;
  hideTranslations: boolean;
};

const DEFAULT_BILINGUAL_SETTINGS: BilingualSettings = {
  layoutMode: "side-by-side",
  targetLang: "es",
  hideTranslations: false,
};

export function getSavedBilingualSettings(): BilingualSettings {
  const raw = readJson<Partial<BilingualSettings>>(BILINGUAL_SETTINGS_KEY, {});
  return {
    layoutMode: raw.layoutMode === "sentence-level" ? "sentence-level" : "side-by-side",
    targetLang:
      typeof raw.targetLang === "string" && raw.targetLang.trim()
        ? raw.targetLang.trim()
        : DEFAULT_BILINGUAL_SETTINGS.targetLang,
    hideTranslations: Boolean(raw.hideTranslations),
  };
}

export function saveBilingualSettings(patch: Partial<BilingualSettings>): BilingualSettings {
  const next: BilingualSettings = {
    ...getSavedBilingualSettings(),
    ...patch,
  };
  writeJson(BILINGUAL_SETTINGS_KEY, next);
  return next;
}

/* ---------- Highlights & Annotations ---------- */

export function getAllAnnotations(): BookAnnotation[] {
  return readJson<BookAnnotation[]>(ANNOTATIONS_KEY, []);
}

export function getBookAnnotations(bookId: number): BookAnnotation[] {
  return sortAnnotationsByLocation(getAllAnnotations().filter((ann) => ann.bookId === bookId));
}

export function createBookAnnotation(
  input: Omit<BookAnnotation, "id" | "createdAt" | "updatedAt">,
): { created: BookAnnotation; bookAnnotations: BookAnnotation[] } {
  const now = new Date().toISOString();
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `ann-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const created: BookAnnotation = {
    ...input,
    id,
    createdAt: now,
    updatedAt: now,
  };
  const all = [created, ...getAllAnnotations()];
  writeJson(ANNOTATIONS_KEY, all);
  return {
    created,
    bookAnnotations: sortAnnotationsByLocation(all.filter((a) => a.bookId === input.bookId)),
  };
}

export function updateBookAnnotation(
  id: string,
  patch: Partial<Pick<BookAnnotation, "color" | "note">>,
): { updated: BookAnnotation | null; all: BookAnnotation[] } {
  const all = getAllAnnotations();
  let updated: BookAnnotation | null = null;
  const next = all.map((ann) => {
    if (ann.id !== id) return ann;
    updated = {
      ...ann,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return updated;
  });
  if (updated) {
    writeJson(ANNOTATIONS_KEY, next);
  }
  return { updated, all: next };
}

export function deleteBookAnnotation(id: string): BookAnnotation[] {
  const next = getAllAnnotations().filter((ann) => ann.id !== id);
  writeJson(ANNOTATIONS_KEY, next);
  return next;
}

/* ---------- Custom Bookshelf Collections ---------- */

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getCollections(): CustomCollection[] {
  return readJson<CustomCollection[]>(COLLECTIONS_KEY, []);
}

export function createCollection(
  name: string,
  description?: string,
): { created: CustomCollection; collections: CustomCollection[] } {
  const cleanName = name.trim().slice(0, 50);
  if (!cleanName) throw new Error("Enter a collection name.");
  const existing = getCollections();
  if (existing.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error(`You already have a collection named “${cleanName}”.`);
  }
  const now = new Date().toISOString();
  const created: CustomCollection = {
    id: generateId("col"),
    name: cleanName,
    description: description?.trim().slice(0, 140) || undefined,
    books: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [created, ...existing];
  writeJson(COLLECTIONS_KEY, next);
  return { created, collections: next };
}

export function renameCollection(
  collectionId: string,
  name: string,
  description?: string,
): CustomCollection[] {
  const cleanName = name.trim().slice(0, 50);
  if (!cleanName) throw new Error("Enter a collection name.");
  const existing = getCollections();
  if (
    existing.some((c) => c.id !== collectionId && c.name.toLowerCase() === cleanName.toLowerCase())
  ) {
    throw new Error(`Another collection is already named “${cleanName}”.`);
  }
  const now = new Date().toISOString();
  const next = existing.map((c) =>
    c.id === collectionId
      ? {
          ...c,
          name: cleanName,
          description:
            description !== undefined
              ? description.trim().slice(0, 140) || undefined
              : c.description,
          updatedAt: now,
        }
      : c,
  );
  writeJson(COLLECTIONS_KEY, next);
  return next;
}

export function deleteCollection(collectionId: string): CustomCollection[] {
  const next = getCollections().filter((c) => c.id !== collectionId);
  writeJson(COLLECTIONS_KEY, next);
  return next;
}

export function addBookToCollection(
  collectionId: string,
  book: Omit<CollectionBookRef, "addedAt">,
): CustomCollection[] {
  const now = new Date().toISOString();
  const next = getCollections().map((c) => {
    if (c.id !== collectionId) return c;
    const without = c.books.filter((b) => b.id !== book.id);
    return {
      ...c,
      books: [{ ...book, addedAt: now }, ...without],
      updatedAt: now,
    };
  });
  writeJson(COLLECTIONS_KEY, next);
  return next;
}

export function removeBookFromCollection(collectionId: string, bookId: number): CustomCollection[] {
  const now = new Date().toISOString();
  const next = getCollections().map((c) => {
    if (c.id !== collectionId) return c;
    return {
      ...c,
      books: c.books.filter((b) => b.id !== bookId),
      updatedAt: now,
    };
  });
  writeJson(COLLECTIONS_KEY, next);
  return next;
}

export function moveBookBetweenCollections(
  book: Omit<CollectionBookRef, "addedAt">,
  fromCollectionId: string | null,
  toCollectionId: string,
): CustomCollection[] {
  const now = new Date().toISOString();
  const next = getCollections().map((c) => {
    if (c.id === fromCollectionId && c.id !== toCollectionId) {
      return {
        ...c,
        books: c.books.filter((b) => b.id !== book.id),
        updatedAt: now,
      };
    }
    if (c.id === toCollectionId) {
      const without = c.books.filter((b) => b.id !== book.id);
      return {
        ...c,
        books: [{ ...book, addedAt: now }, ...without],
        updatedAt: now,
      };
    }
    return c;
  });
  writeJson(COLLECTIONS_KEY, next);
  return next;
}

export function getBookCollectionIds(bookId: number): string[] {
  return getCollections()
    .filter((c) => c.books.some((b) => b.id === bookId))
    .map((c) => c.id);
}
