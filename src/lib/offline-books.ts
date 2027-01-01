import type { BookSourceInfo } from "./book-text-loader";
import type { GBook } from "./gutendex";
import { authorsOf, coverOf, readableFormat } from "./gutendex";

export const OFFLINE_DB_NAME = "bibliosaurus-offline-v1";
export const OFFLINE_STORE_NAME = "books";
export const OFFLINE_INDEX_KEY = "bibliosaurus:offline-index:v1";
export const OFFLINE_PROGRESS_KEY = "bibliosaurus:offline-progress:v1";
export const OFFLINE_SYNC_QUEUE_KEY = "bibliosaurus:offline-sync-queue:v1";
export const OFFLINE_FALLBACK_TEXT_PREFIX = "bibliosaurus:offline-book:v1:";
export const OFFLINE_BOOKS_CHANGE_EVENT = "bibliosaurus:offline-books-change";

const STORAGE_SAFETY_BUFFER_BYTES = 64 * 1024; // 64 KB buffer before rejecting on low quota

export type OfflineBookRecord = {
  id: number;
  book: GBook;
  text: string;
  format: "html" | "text";
  source?: string | undefined;
  info: BookSourceInfo;
  byteSize: number;
  savedAt: string;
};

export type OfflineBookSummary = {
  id: number;
  title: string;
  authors: string;
  cover: string | null;
  subjects: string[];
  format: "html" | "text";
  byteSize: number;
  savedAt: string;
};

export type OfflineEligibility =
  | { allowed: true }
  | {
      allowed: false;
      kind: "copyright" | "unverified-license" | "unavailable";
      reason: string;
    };

export type PendingProgressSync = {
  bookId: number;
  title: string;
  authors: string;
  cover_url: string | null;
  page: number;
  total_pages: number;
  percent: number;
  last_read_at: string;
};

export type StorageEstimateInfo = {
  usage: number;
  quota: number;
  available: number;
};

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

function writeJson<T>(key: string, value: T): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function emitOfflineChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_BOOKS_CHANGE_EVENT));
  }
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function measureUtf8Bytes(input: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(input).byteLength;
  }
  return input.length * 2;
}

/**
 * Enforces Project Gutenberg licensing & availability rules before allowing
 * a book to be downloaded for offline reading.
 */
export function checkOfflineEligibility(
  book: Pick<GBook, "copyright" | "formats"> | null | undefined,
  options?: {
    hasText?: boolean;
    licenseSummary?: string | undefined;
  },
): OfflineEligibility {
  if (!book) {
    return {
      allowed: false,
      kind: "unavailable",
      reason: "Book metadata is not available for offline saving.",
    };
  }
  if (!readableFormat(book)) {
    return {
      allowed: false,
      kind: "unavailable",
      reason: "This book has no supported text format for offline reading.",
    };
  }
  if (options?.hasText === false) {
    return {
      allowed: false,
      kind: "unavailable",
      reason: "The book text is unavailable right now and cannot be saved offline.",
    };
  }
  if (book.copyright === true) {
    return {
      allowed: false,
      kind: "copyright",
      reason: "Offline download is disabled because this book is protected by copyright.",
    };
  }
  const summaryLower = options?.licenseSummary?.toLowerCase() ?? "";
  if (
    summaryLower.includes("copyright holder permission") ||
    summaryLower.includes("all rights reserved") ||
    summaryLower.includes("not permitted")
  ) {
    return {
      allowed: false,
      kind: "copyright",
      reason: "This book’s license does not allow offline downloading.",
    };
  }
  if (book.copyright !== false) {
    return {
      allowed: false,
      kind: "unverified-license",
      reason: "Offline download is disabled because licensing is not verified as public domain.",
    };
  }
  return { allowed: true };
}

export async function estimateOfflineStorage(): Promise<StorageEstimateInfo | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    if (typeof est.quota !== "number" || typeof est.usage !== "number") return null;
    return {
      usage: est.usage,
      quota: est.quota,
      available: Math.max(0, est.quota - est.usage),
    };
  } catch {
    return null;
  }
}

/* ---------- IndexedDB Layer with Safe localStorage Fallback ---------- */

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OFFLINE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
        db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open offline storage."));
  });
}

async function idbPut(record: OfflineBookRecord): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save book offline."));
      tx.onabort = () => reject(tx.error ?? new Error("Offline storage write was aborted."));
      tx.objectStore(OFFLINE_STORE_NAME).put(record);
    });
  } finally {
    db.close();
  }
}

async function idbGet(bookId: number): Promise<OfflineBookRecord | null> {
  const db = await openOfflineDb();
  try {
    return await new Promise<OfflineBookRecord | null>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, "readonly");
      const req = tx.objectStore(OFFLINE_STORE_NAME).get(bookId);
      req.onsuccess = () => resolve((req.result as OfflineBookRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Failed to read offline book."));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(bookId: number): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to remove offline book."));
      tx.objectStore(OFFLINE_STORE_NAME).delete(bookId);
    });
  } finally {
    db.close();
  }
}

async function idbClear(): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to clear offline storage."));
      tx.objectStore(OFFLINE_STORE_NAME).clear();
    });
  } finally {
    db.close();
  }
}

/* ---------- Offline Index (Synchronous Badge Lookups) ---------- */

export function getOfflineBookIndex(): OfflineBookSummary[] {
  return readJson<OfflineBookSummary[]>(OFFLINE_INDEX_KEY, []);
}

export function isBookSavedOffline(bookId: number): boolean {
  return getOfflineBookIndex().some((b) => b.id === bookId);
}

export function getOfflineTotalBytes(): number {
  return getOfflineBookIndex().reduce((sum, b) => sum + (b.byteSize || 0), 0);
}

function upsertIndexEntry(summary: OfflineBookSummary): OfflineBookSummary[] {
  const rest = getOfflineBookIndex().filter((b) => b.id !== summary.id);
  const next = [summary, ...rest];
  writeJson(OFFLINE_INDEX_KEY, next);
  return next;
}

function removeIndexEntry(bookId: number): OfflineBookSummary[] {
  const next = getOfflineBookIndex().filter((b) => b.id !== bookId);
  writeJson(OFFLINE_INDEX_KEY, next);
  return next;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name ?? "";
  const msg = (err as { message?: string }).message ?? "";
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    /quota|storage.*full|disk/i.test(msg)
  );
}

export async function saveBookForOffline(
  book: GBook,
  payload: {
    text: string;
    format: "html" | "text";
    source?: string | undefined;
    info: BookSourceInfo;
  },
): Promise<{
  saved: OfflineBookSummary;
  books: OfflineBookSummary[];
}> {
  const eligibility = checkOfflineEligibility(book, {
    hasText: Boolean(payload.text && payload.text.trim().length > 0),
    licenseSummary: payload.info?.licenseSummary,
  });
  if (!eligibility.allowed) {
    throw new Error(eligibility.reason);
  }

  const record: OfflineBookRecord = {
    id: book.id,
    book,
    text: payload.text,
    format: payload.format,
    source: payload.source,
    info: payload.info,
    byteSize: 0,
    savedAt: new Date().toISOString(),
  };
  record.byteSize = measureUtf8Bytes(JSON.stringify(record));

  const estimate = await estimateOfflineStorage();
  if (estimate && estimate.available < record.byteSize + STORAGE_SAFETY_BUFFER_BYTES) {
    throw new Error(
      `Not enough storage space to save this book (${formatByteSize(record.byteSize)} needed, ${formatByteSize(estimate.available)} free). Remove an offline book and try again.`,
    );
  }

  try {
    if (hasIndexedDb()) {
      await idbPut(record);
    } else {
      const ok = writeJson(`${OFFLINE_FALLBACK_TEXT_PREFIX}${book.id}`, record);
      if (!ok) {
        throw new Error(
          "Your browser storage is full or unavailable. Remove an offline book and try again.",
        );
      }
    }
  } catch (err) {
    if (isQuotaError(err)) {
      throw new Error(
        "Storage is full. Remove a saved offline book in My Library to free up space.",
      );
    }
    throw err instanceof Error ? err : new Error("Could not save this book for offline reading.");
  }

  const summary: OfflineBookSummary = {
    id: book.id,
    title: book.title,
    authors: authorsOf(book),
    cover: coverOf(book),
    subjects: book.subjects ?? [],
    format: payload.format,
    byteSize: record.byteSize,
    savedAt: record.savedAt,
  };
  const books = upsertIndexEntry(summary);
  emitOfflineChange();
  return { saved: summary, books };
}

export async function getOfflineBook(bookId: number): Promise<OfflineBookRecord | null> {
  if (typeof window === "undefined") return null;
  if (hasIndexedDb()) {
    try {
      const found = await idbGet(bookId);
      if (found && found.text) return found;
    } catch {
      /* fall through to localStorage fallback */
    }
  }
  const fallback = readJson<OfflineBookRecord | null>(
    `${OFFLINE_FALLBACK_TEXT_PREFIX}${bookId}`,
    null,
  );
  return fallback && fallback.text ? fallback : null;
}

/** Returns GBook metadata for all books currently saved for offline reading. */
export async function getAllOfflineBooks(): Promise<GBook[]> {
  if (typeof window === "undefined") return [];
  const index = getOfflineBookIndex();
  if (index.length === 0) return [];
  const loaded = await Promise.all(
    index.map((entry) => getOfflineBook(entry.id).catch(() => null)),
  );
  const out: GBook[] = [];
  for (const rec of loaded) {
    if (rec?.book?.id && rec.book.title) {
      out.push(rec.book);
    }
  }
  return out;
}

export async function removeOfflineBook(bookId: number): Promise<OfflineBookSummary[]> {
  if (hasIndexedDb()) {
    try {
      await idbDelete(bookId);
    } catch {
      /* ignore delete errors */
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(`${OFFLINE_FALLBACK_TEXT_PREFIX}${bookId}`);
    } catch {
      /* ignore */
    }
  }
  const books = removeIndexEntry(bookId);
  emitOfflineChange();
  return books;
}

export async function clearAllOfflineBooks(): Promise<void> {
  const index = getOfflineBookIndex();
  if (hasIndexedDb()) {
    try {
      await idbClear();
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== "undefined") {
    for (const item of index) {
      try {
        window.localStorage.removeItem(`${OFFLINE_FALLBACK_TEXT_PREFIX}${item.id}`);
      } catch {
        /* ignore */
      }
    }
    try {
      window.localStorage.removeItem(OFFLINE_INDEX_KEY);
      window.localStorage.removeItem(OFFLINE_PROGRESS_KEY);
      window.localStorage.removeItem(OFFLINE_SYNC_QUEUE_KEY);
    } catch {
      /* ignore */
    }
  }
  emitOfflineChange();
}

/* ---------- Offline Reading Position & Reconnect Sync Queue ---------- */

export function getLocalReadingPosition(bookId: number): PendingProgressSync | null {
  const map = readJson<Record<string, PendingProgressSync>>(OFFLINE_PROGRESS_KEY, {});
  return map[String(bookId)] ?? null;
}

export function getPendingSyncQueue(): PendingProgressSync[] {
  return readJson<PendingProgressSync[]>(OFFLINE_SYNC_QUEUE_KEY, []);
}

export function saveLocalReadingPosition(record: PendingProgressSync, enqueueSync = true): void {
  const progressMap = readJson<Record<string, PendingProgressSync>>(OFFLINE_PROGRESS_KEY, {});
  progressMap[String(record.bookId)] = record;
  writeJson(OFFLINE_PROGRESS_KEY, progressMap);

  if (enqueueSync) {
    const queue = getPendingSyncQueue().filter((item) => item.bookId !== record.bookId);
    queue.push(record);
    writeJson(OFFLINE_SYNC_QUEUE_KEY, queue);
    emitOfflineChange();
  }
}

export function markReadingPositionSynced(bookId: number, lastReadAt: string): void {
  const remaining = getPendingSyncQueue().filter(
    (item) => !(item.bookId === bookId && item.last_read_at <= lastReadAt),
  );
  writeJson(OFFLINE_SYNC_QUEUE_KEY, remaining);
  emitOfflineChange();
}

type SyncClientLike = {
  auth: {
    getUser: () => Promise<{ data: { user: { id: string } | null } }>;
  };
  from: (table: "reading_progress") => {
    select: (columns: string) => {
      eq: (
        col: string,
        val: number,
      ) => {
        maybeSingle: () => Promise<{
          data: { last_read_at?: string | null } | null;
          error: unknown;
        }>;
      };
    };
    upsert: (
      row: Record<string, unknown>,
      opts?: { onConflict?: string },
    ) => Promise<{ error: unknown }>;
  };
};

let activeSyncPromise: Promise<{ synced: number; failed: number; remaining: number }> | null = null;

/**
 * Flushes locally queued reading positions when back online. Keeps whichever
 * update has the newer `last_read_at` timestamp so online progress is never
 * overwritten by an older offline snapshot.
 */
export async function flushPendingProgressSync(
  client: SyncClientLike,
): Promise<{ synced: number; failed: number; remaining: number }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { synced: 0, failed: 0, remaining: getPendingSyncQueue().length };
  }
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const queue = getPendingSyncQueue();
    if (queue.length === 0) return { synced: 0, failed: 0, remaining: 0 };

    let userId: string | null = null;
    try {
      const { data } = await client.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      return { synced: 0, failed: queue.length, remaining: queue.length };
    }
    if (!userId) return { synced: 0, failed: 0, remaining: queue.length };

    let synced = 0;
    let failed = 0;
    const stillPending: PendingProgressSync[] = [];

    for (const item of queue) {
      try {
        const existing = await client
          .from("reading_progress")
          .select("last_read_at")
          .eq("book_id", item.bookId)
          .maybeSingle();

        const remoteMs = existing.data?.last_read_at ? Date.parse(existing.data.last_read_at) : 0;
        const localMs = Date.parse(item.last_read_at);

        if (Number.isFinite(remoteMs) && Number.isFinite(localMs) && remoteMs > localMs) {
          // Remote progress is newer — keep remote and drop older queued entry
          synced += 1;
          continue;
        }

        const { error } = await client.from("reading_progress").upsert(
          {
            user_id: userId,
            book_id: item.bookId,
            title: item.title.slice(0, 300),
            authors: item.authors,
            cover_url: item.cover_url,
            page: item.page,
            total_pages: item.total_pages,
            percent: item.percent,
            last_read_at: item.last_read_at,
          },
          { onConflict: "user_id,book_id" },
        );

        if (error) {
          failed += 1;
          stillPending.push(item);
        } else {
          synced += 1;
        }
      } catch {
        failed += 1;
        stillPending.push(item);
      }
    }

    // Preserve any newer updates written while sync was in flight
    const latestQueue = getPendingSyncQueue();
    const merged = new Map<number, PendingProgressSync>();
    for (const item of stillPending) merged.set(item.bookId, item);
    for (const latest of latestQueue) {
      const queuedBefore = queue.find((q) => q.bookId === latest.bookId);
      if (!queuedBefore || latest.last_read_at > queuedBefore.last_read_at) {
        merged.set(latest.bookId, latest);
      }
    }

    const nextQueue = Array.from(merged.values());
    writeJson(OFFLINE_SYNC_QUEUE_KEY, nextQueue);
    emitOfflineChange();
    return { synced, failed, remaining: nextQueue.length };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}
