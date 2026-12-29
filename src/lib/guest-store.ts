import { sortAnnotationsByLocation, type BookAnnotation } from "./annotations";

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
  translation?: string;
  bookId?: number;
  bookTitle?: string;
  savedAt: string;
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
const QUIZ_KEY = "bibliosaurus:guest:quizzes:v1";
const ZH_SCRIPT_KEY = "bibliosaurus:zh-script:v1";
const READER_FONT_KEY = "bibliosaurus:reader-font:v1";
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
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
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
  const filtered = list.filter((item) => item.word.toLowerCase() !== norm);
  const next: VocabEntry[] = [
    {
      ...entry,
      id: `${norm}-${Date.now()}`,
      word: entry.word.trim(),
      savedAt: new Date().toISOString(),
    },
    ...filtered,
  ];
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
    if (window.localStorage.getItem(CHAPTERS_SEEDED_KEY)) return;
    if (getChaptersRead().length > 0) {
      window.localStorage.setItem(CHAPTERS_SEEDED_KEY, "1");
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
    window.localStorage.setItem(CHAPTERS_SEEDED_KEY, "1");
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
