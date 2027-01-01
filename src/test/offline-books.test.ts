import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookSourceInfo } from "@/lib/book-text-loader";
import type { GBook } from "@/lib/gutendex";
import {
  checkOfflineEligibility,
  clearAllOfflineBooks,
  flushPendingProgressSync,
  formatByteSize,
  getLocalReadingPosition,
  getOfflineBook,
  getOfflineBookIndex,
  getPendingSyncQueue,
  isBookSavedOffline,
  markReadingPositionSynced,
  removeOfflineBook,
  saveBookForOffline,
  saveLocalReadingPosition,
} from "@/lib/offline-books";

function makeBook(overrides: Partial<GBook> = {}): GBook {
  return {
    id: 11,
    title: "Alice's Adventures in Wonderland",
    authors: [{ name: "Carroll, Lewis" }],
    subjects: ["Fantasy fiction"],
    bookshelves: [],
    languages: ["en"],
    copyright: false,
    media_type: "Text",
    formats: { "text/plain; charset=utf-8": "https://www.gutenberg.org/ebooks/11.txt.utf-8" },
    download_count: 12000,
    ...overrides,
  };
}

function makeInfo(overrides: Partial<BookSourceInfo> = {}): BookSourceInfo {
  return {
    ebookId: 11,
    sourceUrl: "https://www.gutenberg.org/ebooks/11",
    licenseUrl: "https://www.gutenberg.org/policy/license.html",
    credits: [],
    editionNotes: [],
    transcriberNotes: [],
    ...overrides,
  };
}

describe("Offline reading eligibility & licensing", () => {
  it("allows explicit public-domain books with readable text", () => {
    expect(checkOfflineEligibility(makeBook(), { hasText: true })).toEqual({ allowed: true });
  });

  it("blocks copyrighted, unverified, permission-only, and unavailable books", () => {
    const copyrighted = checkOfflineEligibility(makeBook({ copyright: true }));
    expect(copyrighted.allowed).toBe(false);
    if (!copyrighted.allowed) expect(copyrighted.kind).toBe("copyright");

    const unverified = checkOfflineEligibility(makeBook({ copyright: null }));
    expect(unverified.allowed).toBe(false);
    if (!unverified.allowed) expect(unverified.kind).toBe("unverified-license");

    const permissionOnly = checkOfflineEligibility(makeBook(), {
      licenseSummary: "Shared with copyright holder permission via Project Gutenberg.",
    });
    expect(permissionOnly.allowed).toBe(false);
    if (!permissionOnly.allowed) expect(permissionOnly.kind).toBe("copyright");

    const noFormat = checkOfflineEligibility(makeBook({ formats: {} }));
    expect(noFormat.allowed).toBe(false);
    if (!noFormat.allowed) expect(noFormat.kind).toBe("unavailable");

    const noText = checkOfflineEligibility(makeBook(), { hasText: false });
    expect(noText.allowed).toBe(false);
    if (!noText.allowed) expect(noText.kind).toBe("unavailable");
  });
});

describe("Offline book storage and quota handling", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("saves, indexes, retrieves, removes, and clears offline books", async () => {
    const book = makeBook();
    const { saved, books } = await saveBookForOffline(book, {
      text: "Alice was beginning to get very tired of sitting by her sister on the bank.",
      format: "text",
      source: "https://www.gutenberg.org/ebooks/11",
      info: makeInfo(),
    });

    expect(saved.id).toBe(11);
    expect(saved.byteSize).toBeGreaterThan(0);
    expect(books).toHaveLength(1);
    expect(isBookSavedOffline(11)).toBe(true);
    expect(getOfflineBookIndex()[0]?.title).toContain("Alice");

    const loaded = await getOfflineBook(11);
    expect(loaded?.text).toContain("Alice was beginning");
    expect(loaded?.book.id).toBe(11);

    await removeOfflineBook(11);
    expect(isBookSavedOffline(11)).toBe(false);
    expect(await getOfflineBook(11)).toBeNull();

    await saveBookForOffline(book, {
      text: "Once more down the rabbit-hole.",
      format: "text",
      info: makeInfo(),
    });
    await clearAllOfflineBooks();
    expect(getOfflineBookIndex()).toHaveLength(0);
  });

  it("refuses ineligible books and reports low storage quota gracefully", async () => {
    await expect(
      saveBookForOffline(makeBook({ copyright: true }), {
        text: "Protected content",
        format: "text",
        info: makeInfo(),
      }),
    ).rejects.toThrow(/copyright/i);

    const originalStorage = navigator.storage;
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({ usage: 990_000, quota: 1_000_000 }),
      },
    });
    try {
      await expect(
        saveBookForOffline(makeBook(), {
          text: "A".repeat(20_000),
          format: "text",
          info: makeInfo(),
        }),
      ).rejects.toThrow(/not enough storage space/i);
    } finally {
      Object.defineProperty(navigator, "storage", {
        configurable: true,
        value: originalStorage,
      });
    }
  });

  it("formats byte sizes cleanly", () => {
    expect(formatByteSize(0)).toBe("0 KB");
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(10 * 1024)).toBe("10 KB");
    expect(formatByteSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });
});

describe("Offline reading position & reconnect synchronization", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("stores local progress and syncs only newer records on reconnect", async () => {
    saveLocalReadingPosition({
      bookId: 11,
      title: "Alice's Adventures in Wonderland",
      authors: "Lewis Carroll",
      cover_url: null,
      page: 5,
      total_pages: 40,
      percent: 15,
      last_read_at: "2026-12-29T18:00:00.000Z",
    });
    saveLocalReadingPosition({
      bookId: 16,
      title: "Peter Pan",
      authors: "J. M. Barrie",
      cover_url: null,
      page: 2,
      total_pages: 50,
      percent: 6,
      last_read_at: "2026-12-29T10:00:00.000Z",
    });

    expect(getLocalReadingPosition(11)?.page).toBe(5);
    expect(getPendingSyncQueue()).toHaveLength(2);

    const upsert = vi.fn().mockResolvedValue({ error: null });
    const mockClient = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } }) },
      from: () => ({
        select: () => ({
          eq: (_col: string, val: number) => ({
            maybeSingle: vi.fn().mockResolvedValue({
              // Book 16 has a NEWER remote timestamp, so local older update should be skipped
              data:
                val === 16
                  ? { last_read_at: "2026-12-29T20:00:00.000Z" }
                  : { last_read_at: "2026-12-29T12:00:00.000Z" },
              error: null,
            }),
          }),
        }),
        upsert,
      }),
    };

    const res = await flushPendingProgressSync(mockClient);
    expect(res).toEqual({ synced: 2, failed: 0, remaining: 0 });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ book_id: 11, page: 5 }),
      expect.any(Object),
    );
    expect(getPendingSyncQueue()).toHaveLength(0);
  });

  it("keeps failed updates queued for retry and clears synced entries", async () => {
    saveLocalReadingPosition({
      bookId: 55,
      title: "The Wonderful Wizard of Oz",
      authors: "L. Frank Baum",
      cover_url: null,
      page: 9,
      total_pages: 60,
      percent: 16.7,
      last_read_at: "2026-12-29T19:00:00.000Z",
    });

    const failingClient = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } }) },
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) }),
        }),
        upsert: vi.fn().mockResolvedValue({ error: { message: "Network down" } }),
      }),
    };

    const res = await flushPendingProgressSync(failingClient);
    expect(res).toEqual({ synced: 0, failed: 1, remaining: 1 });
    expect(getPendingSyncQueue()).toHaveLength(1);

    markReadingPositionSynced(55, "2026-12-29T19:00:00.000Z");
    expect(getPendingSyncQueue()).toHaveLength(0);
  });
});
