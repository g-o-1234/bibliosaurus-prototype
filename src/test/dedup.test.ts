import { beforeEach, describe, expect, it } from "vitest";
import {
  authorsCompatible,
  canonicalAuthorKey,
  canonicalWorkKey,
  canonicalWorkTitle,
  compareBookContent,
  deduplicateCatalogBooks,
  normalizeBookContributors,
  parseCsvContributor,
  splitContributorsByRole,
} from "@/lib/catalog-dedup";
import {
  authorsOf,
  contributorsByRole,
  groupEditions,
  uniqueBooks,
  type GBook,
  type GPage,
} from "@/lib/gutendex";
import { parseGutenbergRdf } from "@/lib/book-text-loader";
import {
  migrateAccountDatabaseReferences,
  migrateDuplicateBookReferences,
} from "@/lib/book-migration";
import {
  createBookAnnotation,
  createCollection,
  addBookToCollection,
  getAllAnnotations,
  getBookAnnotations,
  getChaptersRead,
  getCollections,
  getFavorites,
  getQuizHistory,
  getTtsResumePosition,
  getVocabulary,
  recordChapterRead,
  saveQuizAttempt,
  saveTtsResumePosition,
  saveVocabularyWord,
  toggleFavoriteBook,
} from "@/lib/guest-store";
import {
  DEMO_STORAGE_KEY,
  DEMO_USER_ID,
  getDemoState,
  resetDemoState,
  saveDemoState,
} from "@/lib/demo-store";

function mkBook(overrides: Partial<GBook> & { id: number; title: string }): GBook {
  return {
    authors: [{ name: "Unknown", birth_year: null, death_year: null }],
    subjects: [],
    bookshelves: [],
    languages: ["en"],
    copyright: false,
    media_type: "Text",
    formats: {
      "text/html": `https://www.gutenberg.org/cache/epub/${overrides.id}/pg${overrides.id}-images.html`,
      "text/plain; charset=utf-8": `https://www.gutenberg.org/cache/epub/${overrides.id}/pg${overrides.id}.txt`,
    },
    download_count: 100,
    ...overrides,
  };
}

function makeCsvStyleBook(
  id: number,
  title: string,
  rawAuthorStrings: string[],
  extra: Partial<GBook> = {},
): GBook {
  const parsed = rawAuthorStrings.map(parseCsvContributor);
  const { authors, translators, contributors } = splitContributorsByRole(parsed, title);
  return mkBook({
    id,
    title,
    authors,
    translators: translators.length ? translators : undefined,
    contributors,
    ...extra,
  });
}

describe("Catalog contributor role parsing & normalization", () => {
  it("distinguishes primary authors from illustrators, editors, and translators", () => {
    const raw = ["Alcott, Louisa May, 1832-1888", "Merrill, Frank T., 1848-1923 [Illustrator]"];
    const parsed = raw.map(parseCsvContributor);
    expect(parsed[0]).toEqual({
      name: "Alcott, Louisa May",
      birth_year: 1832,
      death_year: 1888,
      role: "author",
    });
    expect(parsed[1]).toEqual({
      name: "Merrill, Frank T.",
      birth_year: 1848,
      death_year: 1923,
      role: "illustrator",
    });

    const split = splitContributorsByRole(parsed, "Little Women; Or, Meg, Jo, Beth, and Amy");
    expect(split.authors.map((a) => a.name)).toEqual(["Alcott, Louisa May"]);
    expect(split.contributors).toHaveLength(2);

    const book = mkBook({
      id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      authors: split.authors,
      contributors: split.contributors,
    });
    expect(authorsOf(book)).toBe("Louisa May Alcott");
    expect(contributorsByRole(book).illustrators).toEqual(["Frank T. Merrill"]);
  });

  it("reclassifies untagged illustrators/introducers from title clues on incoming Gutendex records", () => {
    const incoming = mkBook({
      id: 28885,
      title:
        "Alice's Adventures in Wonderland: Illustrated by Arthur Rackham. With a Proem by Austin Dobson",
      authors: [
        { name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 },
        { name: "Dobson, Austin", birth_year: 1840, death_year: 1921 },
        { name: "Rackham, Arthur", birth_year: 1867, death_year: 1939 },
      ],
    });
    const norm = normalizeBookContributors(incoming);
    expect(norm.authors.map((a) => a.name)).toEqual(["Carroll, Lewis"]);
    expect(contributorsByRole(norm).illustrators).toEqual(["Arthur Rackham"]);
    expect(contributorsByRole(norm).others).toEqual(["Austin Dobson"]);
  });

  it("preserves dcterms:creator vs marcrel roles in Project Gutenberg RDF metadata", () => {
    const rdf = `
      <rdf:RDF>
        <pgterms:ebook rdf:about="ebooks/37106">
          <dcterms:title>Little Women; Or, Meg, Jo, Beth, and Amy</dcterms:title>
          <dcterms:creator>
            <pgterms:agent><pgterms:name>Alcott, Louisa May</pgterms:name></pgterms:agent>
          </dcterms:creator>
          <marcrel:ill>
            <pgterms:agent><pgterms:name>Merrill, Frank T.</pgterms:name></pgterms:agent>
          </marcrel:ill>
          <dcterms:language><rdf:Description><rdf:value>en</rdf:value></rdf:Description></dcterms:language>
          <dcterms:rights>Public domain in the USA.</dcterms:rights>
        </pgterms:ebook>
      </rdf:RDF>
    `;
    const meta = parseGutenbergRdf(37106, rdf);
    expect(meta.authors.map((a) => a.name)).toEqual(["Alcott, Louisa May"]);
    expect(meta.contributors?.find((c) => c.role === "illustrator")?.name).toBe(
      "Merrill, Frank T.",
    );
  });
});

describe("Canonical title & edition deduplication", () => {
  it("normalizes classic alternate subtitles and edition descriptors", () => {
    expect(canonicalWorkTitle("Little Women; Or, Meg, Jo, Beth, and Amy").canonical).toBe(
      "little women",
    );
    expect(
      canonicalWorkTitle("A Christmas Carol in Prose; Being a Ghost Story of Christmas").canonical,
    ).toBe("a christmas carol");
    expect(
      canonicalWorkTitle("Alice's Adventures in Wonderland (Illustrated Edition)").canonical,
    ).toBe("alices adventures in wonderland");
    expect(canonicalWorkTitle("Pride & Prejudice").canonical).toBe("pride and prejudice");
  });

  it("merges Little Women duplicates (#37106 -> #514) while keeping distinct works separate", () => {
    const books: GBook[] = [
      makeCsvStyleBook(514, "Little Women", ["Alcott, Louisa May, 1832-1888"], {
        download_count: 18500,
      }),
      makeCsvStyleBook(
        37106,
        "Little Women; Or, Meg, Jo, Beth, and Amy",
        ["Alcott, Louisa May, 1832-1888", "Merrill, Frank T., 1848-1923 [Illustrator]"],
        { download_count: 4200 },
      ),
      makeCsvStyleBook(5893, "Two Little Women on a Holiday", ["Wells, Carolyn, 1862-1942"]),
      makeCsvStyleBook(30881, "Two Little Women", ["Wells, Carolyn, 1862-1942"]),
      makeCsvStyleBook(34106, "Little Women Letters from the House of Alcott", [
        "Bonstelle, Jessie [Editor]",
      ]),
      makeCsvStyleBook(38029, "Three Little Women", ["Jackson, Gabrielle E., 1861-"]),
    ];

    const report = deduplicateCatalogBooks(books);
    expect(report.duplicateToPrimary).toEqual({ 37106: 514 });
    expect(report.primaryBooks.map((b) => b.id)).toEqual([514, 5893, 30881, 34106, 38029]);
    const lwPrimary = report.primaryBooks.find((b) => b.id === 514)!;
    expect(lwPrimary.authors.map((a) => a.name)).toEqual(["Alcott, Louisa May"]);
    expect(lwPrimary.alternate_editions?.map((a) => a.id)).toEqual([37106]);
    expect(lwPrimary.formats["text/html"]).toContain("/514/");
  });

  it("handles Alice in Wonderland, A Christmas Carol, Pride & Prejudice, Treasure Island, and Frankenstein accurately", () => {
    const books: GBook[] = [
      // Alice group (#11 primary) + retold (#19002 separate)
      makeCsvStyleBook(11, "Alice's Adventures in Wonderland", ["Carroll, Lewis, 1832-1898"], {
        download_count: 42000,
      }),
      makeCsvStyleBook(
        928,
        "Alice's Adventures in Wonderland (HTML Edition)",
        ["Carroll, Lewis, 1832-1898"],
        { download_count: 800 },
      ),
      makeCsvStyleBook(
        19033,
        "Alice's Adventures in Wonderland",
        ["Carroll, Lewis, 1832-1898", "Robinson, Gordon [Illustrator]"],
        { download_count: 2500 },
      ),
      makeCsvStyleBook(
        28885,
        "Alice's Adventures in Wonderland: Illustrated by Arthur Rackham. With a Proem by Austin Dobson",
        [
          "Carroll, Lewis, 1832-1898",
          "Dobson, Austin, 1840-1921",
          "Rackham, Arthur, 1867-1939 [Illustrator]",
        ],
        { download_count: 6400 },
      ),
      makeCsvStyleBook(19002, "Alice's Adventures Retold in Words of One Syllable", [
        "Gorham, J. C.",
      ]),

      // Christmas Carol group (#46 primary) + manuscript (#30368 separate)
      makeCsvStyleBook(
        46,
        "A Christmas Carol in Prose; Being a Ghost Story of Christmas",
        ["Dickens, Charles, 1812-1870", "Leech, John [Illustrator]"],
        { download_count: 30000 },
      ),
      makeCsvStyleBook(
        19337,
        "A Christmas Carol",
        ["Dickens, Charles, 1812-1870", "Williams, George Alfred [Illustrator]"],
        { download_count: 1500 },
      ),
      makeCsvStyleBook(
        24022,
        "A Christmas Carol",
        ["Dickens, Charles, 1812-1870", "Rackham, Arthur [Illustrator]"],
        { download_count: 2100 },
      ),
      makeCsvStyleBook(30368, "A Christmas Carol: The original manuscript", [
        "Dickens, Charles, 1812-1870",
      ]),

      // Pride and Prejudice (#1342 primary) + Play (#37431 separate)
      makeCsvStyleBook(1342, "Pride and Prejudice", ["Austen, Jane, 1775-1817"], {
        download_count: 60000,
      }),
      makeCsvStyleBook(
        42671,
        "Pride and Prejudice",
        ["Austen, Jane, 1775-1817", "Chapman, R. W. [Editor]"],
        { download_count: 3500 },
      ),
      makeCsvStyleBook(37431, "Pride and Prejudice, a play founded on Jane Austen's novel", [
        "MacKaye, Mary Keith Medbery",
      ]),

      // Treasure Island (#120 primary) + Spanish translation (#45438 separate)
      makeCsvStyleBook(
        120,
        "Treasure Island",
        ["Stevenson, Robert Louis, 1850-1894", "Rhead, Louis [Illustrator]"],
        { download_count: 18000 },
      ),
      makeCsvStyleBook(
        27780,
        "Treasure Island",
        ["Stevenson, Robert Louis, 1850-1894", "Winter, Milo [Illustrator]"],
        { download_count: 1200 },
      ),
      makeCsvStyleBook(45438, "La isla del tesoro", ["Stevenson, Robert Louis, 1850-1894"], {
        languages: ["es"],
      }),

      // Frankenstein (#84 primary) + Volume 1/2/3 editions kept separate
      makeCsvStyleBook(
        84,
        "Frankenstein; Or, The Modern Prometheus",
        ["Shelley, Mary Wollstonecraft, 1797-1851"],
        { download_count: 55000 },
      ),
      makeCsvStyleBook(41445, "Frankenstein; Or, The Modern Prometheus", [
        "Shelley, Mary Wollstonecraft, 1797-1851",
      ]),
      makeCsvStyleBook(42324, "Frankenstein; Or, The Modern Prometheus", [
        "Shelley, Mary Wollstonecraft, 1797-1851",
      ]),
      makeCsvStyleBook(62404, "Frankenstein, Volume 1", [
        "Shelley, Mary Wollstonecraft, 1797-1851",
      ]),
      makeCsvStyleBook(62405, "Frankenstein, Volume 2", [
        "Shelley, Mary Wollstonecraft, 1797-1851",
      ]),
    ];

    const report = deduplicateCatalogBooks(books);
    expect(report.duplicateToPrimary[928]).toBe(11);
    expect(report.duplicateToPrimary[19033]).toBe(11);
    expect(report.duplicateToPrimary[28885]).toBe(11);
    expect(report.duplicateToPrimary[19337]).toBe(46);
    expect(report.duplicateToPrimary[24022]).toBe(46);
    expect(report.duplicateToPrimary[42671]).toBe(1342);
    expect(report.duplicateToPrimary[27780]).toBe(120);
    expect(report.duplicateToPrimary[41445]).toBe(84);
    expect(report.duplicateToPrimary[42324]).toBe(84);

    const keptIds = new Set(report.primaryBooks.map((b) => b.id));
    expect(keptIds.has(19002)).toBe(true); // Retold Alice
    expect(keptIds.has(30368)).toBe(true); // Christmas Carol manuscript
    expect(keptIds.has(37431)).toBe(true); // Play adaptation
    expect(keptIds.has(45438)).toBe(true); // Spanish Treasure Island
    expect(keptIds.has(62404)).toBe(true); // Frankenstein Vol 1
    expect(keptIds.has(62405)).toBe(true); // Frankenstein Vol 2
  });

  it("keeps different translations by distinct translators and drama adaptations of same author separate", () => {
    const odysseyButler = makeCsvStyleBook(1728, "The Odyssey", [
      "Homer",
      "Butler, Samuel [Translator]",
    ]);
    const odysseyPope = makeCsvStyleBook(3160, "The Odyssey", [
      "Homer",
      "Pope, Alexander [Translator]",
    ]);
    const peterPanNovel = makeCsvStyleBook(16, "Peter Pan", ["Barrie, J. M."], {
      subjects: ["Fantasy fiction", "Fairies -- Fiction"],
    });
    const peterPanPlay = makeCsvStyleBook(78131, "Peter Pan", ["Barrie, J. M."], {
      subjects: ["English drama", "Peter Pan (Fictitious character) -- Drama"],
    });
    const report = deduplicateCatalogBooks([
      odysseyButler,
      odysseyPope,
      peterPanNovel,
      peterPanPlay,
    ]);
    expect(report.primaryBooks.map((b) => b.id)).toEqual([1728, 3160, 16, 78131]);
    expect(Object.keys(report.duplicateToPrimary)).toHaveLength(0);

    // Distinct installments in a series sharing a colon prefix must NOT be merged,
    // while generic descriptors like ": A Novel" merge safely.
    const seriesReport = deduplicateCatalogBooks([
      makeCsvStyleBook(20588, "The Wonder Island Boys: Exploring the Island", ["Finlay, Roger T."]),
      makeCsvStyleBook(20614, "The Wonder Island Boys: The Mysteries of the Caverns", [
        "Finlay, Roger T.",
      ]),
      makeCsvStyleBook(16186, "A Little Rebel", ["Duchess"]),
      makeCsvStyleBook(19175, "A Little Rebel: A Novel", ["Duchess"]),
    ]);
    expect(seriesReport.primaryBooks.map((b) => b.id)).toEqual([20588, 20614, 16186]);
    expect(seriesReport.duplicateToPrimary).toEqual({ 19175: 16186 });
  });

  it("never merges books purely on similar titles when authors/years/unknowns differ, and checks book content", () => {
    const smithA = mkBook({
      id: 9001,
      title: "Collected Poems",
      authors: [{ name: "Smith, John", birth_year: 1810, death_year: 1875 }],
    });
    const smithB = mkBook({
      id: 9002,
      title: "Collected Poems",
      authors: [{ name: "Smith, John", birth_year: 1880, death_year: 1945 }],
    });
    expect(authorsCompatible(canonicalAuthorKey(smithA), canonicalAuthorKey(smithB))).toBe(false);

    const anonA = mkBook({
      id: 9003,
      title: "Fairy Tales",
      authors: [{ name: "Unknown", birth_year: null, death_year: null }],
    });
    const anonB = mkBook({
      id: 9004,
      title: "Fairy Tales",
      authors: [{ name: "Unknown", birth_year: null, death_year: null }],
    });
    const yearbook1 = mkBook({
      id: 9005,
      title: "The World Factbook 1995",
      authors: [
        { name: "United States. Central Intelligence Agency", birth_year: null, death_year: null },
      ],
    });
    const yearbook2 = mkBook({
      id: 9006,
      title: "The World Factbook 2001",
      authors: [
        { name: "United States. Central Intelligence Agency", birth_year: null, death_year: null },
      ],
    });

    const metaOnly = deduplicateCatalogBooks([smithA, smithB, anonA, anonB, yearbook1, yearbook2]);
    expect(metaOnly.primaryBooks.map((b) => b.id)).toEqual([9001, 9002, 9003, 9004, 9005, 9006]);

    // Book content comparison confirms genuine text equivalence vs unrelated books with same title
    const sharedText =
      "Christmas won't be Christmas without any presents grumbled Jo lying on the rug. It's so dreadful to be poor sighed Meg looking down at her old dress. I don't think it's fair for some girls to have plenty of pretty things and other girls nothing at all added little Amy with an injured sniff.";
    const editionA = makeCsvStyleBook(514, "Little Women", ["Alcott, Louisa May"]);
    const editionB = makeCsvStyleBook(37106, "Little Women; Or, Meg, Jo, Beth, and Amy", [
      "Alcott, Louisa May",
      "Merrill, Frank T. [Illustrator]",
    ]);
    const unrelatedBody =
      "Call me Ishmael. Some years ago never mind how long precisely having little or no money in my purse and nothing particular to interest me on shore I thought I would sail about a little and see the watery part of the world.";

    expect(
      compareBookContent(
        `*** START OF THE PROJECT GUTENBERG EBOOK LITTLE WOMEN ***\n${sharedText}`,
        `*** START OF EBOOK ***\n${sharedText}`,
      ),
    ).toBeGreaterThan(0.8);

    const blockedByContent = deduplicateCatalogBooks([editionA, editionB], {
      textById: { 514: sharedText, 37106: unrelatedBody },
    });
    expect(blockedByContent.primaryBooks.map((b) => b.id)).toEqual([514, 37106]);

    // Safeguard for newly fetched Gutendex pages in uniqueBooks() & groupEditions()
    const incomingPage = {
      count: 2,
      next: null,
      previous: null,
      results: [editionA, editionB],
    } as GPage;
    expect(uniqueBooks([incomingPage]).map((b) => b.id)).toEqual([514]);
    expect(canonicalWorkKey(editionA)).toBe(canonicalWorkKey(editionB));
    expect(groupEditions([editionA, editionB])).toHaveLength(1);
  });
});

describe("Non-destructive migration of progress, highlights, notes, bookmarks, and shelves", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoState();
  });

  it("safely migrates highlights, notes, vocabulary, quizzes, chapters, TTS resume, favorites, collections, and demo records from duplicate IDs without deleting data", async () => {
    // Seed guest data on duplicate ID 37106 (Little Women illus.) and conflicting primary 514
    const ann1 = createBookAnnotation({
      bookId: 37106,
      bookTitle: "Little Women; Or, Meg, Jo, Beth, and Amy",
      page: 2,
      paragraphIndex: 1,
      startOffset: 0,
      endOffset: 30,
      quote: "Christmas won't be Christmas",
      color: "yellow",
      note: "Opening line by Jo",
    });
    expect(ann1.bookAnnotations).toHaveLength(1);

    saveVocabularyWord({
      word: "amiable",
      definition: "friendly and pleasant",
      bookId: 37106,
      bookTitle: "Little Women; Or, Meg, Jo, Beth, and Amy",
    });

    saveQuizAttempt({
      key: "37106:sec-0",
      bookId: 37106,
      bookTitle: "Little Women; Or, Meg, Jo, Beth, and Amy",
      chapterTitle: "Chapter 1",
      bestScore: 3,
      total: 3,
      passed: true,
      energyEarned: 9,
      updatedAt: "2026-01-01T10:00:00.000Z",
    });
    saveQuizAttempt({
      key: "514:sec-0",
      bookId: 514,
      bookTitle: "Little Women",
      chapterTitle: "Chapter 1",
      bestScore: 2,
      total: 3,
      passed: false,
      energyEarned: 3,
      updatedAt: "2026-01-01T08:00:00.000Z",
    });

    recordChapterRead({
      bookId: 37106,
      bookTitle: "Little Women; Or, Meg, Jo, Beth, and Amy",
      chapterKey: "sec-1",
      chapterTitle: "Chapter 2",
      chapterIndex: 1,
      totalChapters: 47,
      completed: true,
    });
    saveTtsResumePosition(37106, 4, 2);

    toggleFavoriteBook({
      id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      authors: "Louisa May Alcott",
      cover: null,
      subjects: ["Fiction"],
    });
    const { created: col } = createCollection("Holiday Classics");
    addBookToCollection(col.id, {
      id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      authors: "Louisa May Alcott",
      cover: null,
      subjects: ["Fiction"],
    });

    // Seed Demo state rows pointing to duplicate 37106 and lower-progress 514
    const demo = getDemoState();
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demo));
    demo.user_books.push({
      id: "dup-lw",
      user_id: DEMO_USER_ID,
      book_id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      authors: "Louisa May Alcott",
      status: "reading",
      cover_url: null,
      subjects: ["Fiction"],
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
    });
    demo.reading_progress.push({
      user_id: DEMO_USER_ID,
      book_id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      authors: "Louisa May Alcott",
      cover_url: null,
      page: 14,
      total_pages: 80,
      percent: 42,
      completed_at: null,
      last_read_at: "2026-01-02T00:00:00.000Z",
    });
    demo.bookmarks.push({
      id: "bm-lw-dup",
      user_id: DEMO_USER_ID,
      book_id: 37106,
      title: "Little Women; Or, Meg, Jo, Beth, and Amy",
      page: 14,
      label: "Laurence House",
      created_at: "2026-01-02T00:00:00.000Z",
    });
    saveDemoState(demo);

    const summary = migrateDuplicateBookReferences(
      { 37106: 514 },
      { metadataByPrimaryId: { 514: { title: "Little Women", authors: "Louisa May Alcott" } } },
    );

    expect(summary.annotationsMigrated).toBe(1);
    expect(summary.vocabularyMigrated).toBe(1);
    expect(summary.quizzesMigrated).toBe(1);
    expect(summary.chaptersMigrated).toBe(1);
    expect(summary.favoritesMigrated).toBe(1);
    expect(summary.collectionsUpdated).toBe(1);
    expect(summary.ttsMigrated).toBe(1);
    expect(summary.demoRowsMigrated).toBe(3);

    // Zero annotations or notes lost, now accessible under primary ID #514
    expect(getAllAnnotations()).toHaveLength(1);
    expect(getBookAnnotations(514)[0]?.note).toBe("Opening line by Jo");
    expect(getVocabulary()[0]?.bookId).toBe(514);

    // Quiz attempts merged preserving bestScore (3) and combined energy (12)
    const quizMerged = getQuizHistory()["514:sec-0"];
    expect(quizMerged?.bestScore).toBe(3);
    expect(quizMerged?.passed).toBe(true);
    expect(quizMerged?.energyEarned).toBe(12);

    // Chapters, TTS resume, favorites, collections all migrated cleanly
    expect(getChaptersRead().find((c) => c.key === "514:sec-1")?.completed).toBe(true);
    expect(getTtsResumePosition(514)?.page).toBe(4);
    expect(getFavorites().map((f) => f.id)).toEqual([514]);
    expect(getCollections()[0]?.books.map((b) => b.id)).toEqual([514]);

    // Demo shelves, progress, and bookmarks migrated safely to 514 without losing bookmark
    const afterDemo = getDemoState();
    expect(afterDemo.user_books.some((b) => b["book_id"] === 514)).toBe(true);
    expect(afterDemo.user_books.some((b) => b["book_id"] === 37106)).toBe(false);
    expect(afterDemo.reading_progress.find((p) => p["book_id"] === 514)?.["percent"]).toBe(42);
    expect(afterDemo.bookmarks.find((bm) => bm["id"] === "bm-lw-dup")?.["book_id"]).toBe(514);

    // Verify signed-in account DB migration helper upserts before deleting dup pointer
    const ops: string[] = [];
    const mockDb = {
      auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
      from: (table: string) => {
        const filters: Record<string, unknown> = {};
        const builder = {
          select: () => builder,
          eq: (k: string, v: unknown) => {
            filters[k] = v;
            if (table === "user_books" && !ops.includes(`select:${table}`)) {
              ops.push(`select:${table}`);
            }
            return builder;
          },
          upsert: async (row: Record<string, unknown>) => {
            ops.push(`upsert:${table}:${row["book_id"]}`);
            return { error: null };
          },
          update: () => ({
            eq: async () => {
              ops.push(`update:${table}`);
              return { error: null };
            },
          }),
          delete: () => {
            const delFilters: Record<string, unknown> = {};
            const delBuilder = {
              eq: (k: string, v: unknown) => {
                delFilters[k] = v;
                if (k === "book_id") {
                  ops.push(`delete:${table}:${v}`);
                  return Promise.resolve({ error: null });
                }
                return delBuilder;
              },
            };
            return delBuilder;
          },
          then: (res: (v: { data: unknown[]; error: null }) => void) => {
            const rows =
              table === "user_books"
                ? [
                    {
                      user_id: "user-1",
                      book_id: 37106,
                      title: "Little Women; Or...",
                      status: "reading",
                    },
                  ]
                : table === "reading_progress"
                  ? [
                      {
                        user_id: "user-1",
                        book_id: 37106,
                        title: "Little Women; Or...",
                        page: 9,
                        total_pages: 40,
                        percent: 25,
                      },
                    ]
                  : [{ id: "bm-1", user_id: "user-1", book_id: 37106, page: 9 }];
            res({ data: rows, error: null });
          },
        };
        return builder;
      },
    };

    const dbChanged = await migrateAccountDatabaseReferences(mockDb, { 37106: 514 });
    expect(dbChanged).toBe(true);
    // Upsert to primary #514 MUST happen BEFORE delete of duplicate #37106
    expect(ops.indexOf("upsert:user_books:514")).toBeLessThan(
      ops.indexOf("delete:user_books:37106"),
    );
    expect(ops.indexOf("upsert:reading_progress:514")).toBeLessThan(
      ops.indexOf("delete:reading_progress:37106"),
    );
    expect(ops).toContain("update:bookmarks");
  });
});
