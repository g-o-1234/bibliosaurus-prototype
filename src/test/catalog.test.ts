import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildBrowseUrl,
  coverOf,
  fetchPage,
  LANGUAGES,
  uniqueBooks,
  type GBook,
  type GPage,
} from "@/lib/gutendex";
import { coverVariant, isVerifiedCover, normalizeTitle } from "@/lib/book-display";

afterEach(() => vi.unstubAllGlobals());
describe("Catalog rules", () => {
  it.each(["en", "es", "fr", "de", "it", "pt", "zh", "ja"])(
    "requests %s through the languages parameter",
    (code) => {
      expect(LANGUAGES.some((language) => language.code === code)).toBe(true);
      const url = new URL(buildBrowseUrl({ language: code }));
      expect(url.searchParams.get("languages")).toBe(code);
      expect(url.searchParams.has("page")).toBe(false);
    },
  );
  it("sends title/author search and subject filters to Gutendex", () => {
    const url = new URL(
      buildBrowseUrl({ search: " Jules Verne ", topic: "sea stories", language: "fr" }),
    );
    expect(url.searchParams.get("search")).toBe("Jules Verne");
    expect(url.searchParams.get("topic")).toBe("sea stories");
    expect(url.searchParams.get("sort")).toBe("popular");
  });
  it("follows the supplied next-page URL and preserves API records", async () => {
    const next = "https://gutendex.com/books/?languages=fr&page=2";
    const response = { count: 90, next, previous: null, results: [] };
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
    vi.stubGlobal("fetch", fetch);
    expect(await fetchPage(next)).toBe(response);
    expect(fetch.mock.calls[0]?.[0]).toBe(next);
  });
  it("does not substitute demo books when discovery fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(fetchPage(buildBrowseUrl({ language: "es" }))).rejects.toThrow("live library");
  });
  it("removes repeated IDs across pages", () => {
    const a = { id: 11 } as GBook;
    const b = { id: 16 } as GBook;
    const pages = [{ results: [a] }, { results: [a, b] }] as GPage[];
    expect(uniqueBooks(pages).map((book) => book.id)).toEqual([11, 16]);
  });
  it("separates Peter Pan's subtitle without catalog artifacts", () => {
    expect(normalizeTitle("Peter Pan : $b [Peter and Wendy]")).toEqual({
      title: "Peter Pan",
      subtitle: "Peter and Wendy",
      fullTitle: "Peter Pan: Peter and Wendy",
    });
  });
  it("retains meaningful subtitles and later colons", () => {
    expect(normalizeTitle("Adventure: A story: Volume II").fullTitle).toBe(
      "Adventure: A story: Volume II",
    );
  });
  it("does not grant cover rights from public-domain text metadata", () => {
    expect(
      coverOf({
        id: 16,
        formats: { "image/jpeg": "https://www.gutenberg.org/cache/epub/16/pg16.cover.medium.jpg" },
      }),
    ).toBeNull();
    expect(isVerifiedCover("https://www.gutenberg.org/cache/epub/16/pg16.cover.medium.jpg")).toBe(
      false,
    );
  });
  it("deterministically distinguishes metadata-based cover palettes", () => {
    const variants = [
      "Peter Pan",
      "Treasure Island",
      "The Wonderful Wizard of Oz",
      "The Jungle Book",
      "Alice's Adventures in Wonderland",
    ].map((title) => coverVariant(title));
    expect(new Set(variants).size).toBeGreaterThan(1);
    expect(coverVariant("Peter Pan", "J. M. Barrie")).toBe(
      coverVariant("Peter Pan", "J. M. Barrie"),
    );
  });
});
import {
  accentInsensitiveVariants,
  groupEditions,
  readableFormat,
  shouldRetryCatalog,
  CatalogError,
  optimizeCatalogUrl,
} from "@/lib/gutendex";
import { toSegments } from "@/lib/text-format";
import { readableCandidates, stripGutenbergBoilerplate } from "@/lib/book-text.functions";

describe("Reading and search fixes", () => {
  it("finds Misérables when typed without accents", () => {
    expect(accentInsensitiveVariants("les miserables")).toContain("les mis rables");
  });
  it("strips accents from a typed query as a fallback", () => {
    expect(accentInsensitiveVariants("Misérables")[0]).toBe("miserables");
  });
  it("italicises _I_ but leaves snake_case alone", () => {
    expect(toSegments("I'm sure _I_ shan't be able!")).toEqual([
      { text: "I'm sure ", em: false },
      { text: "I", em: true },
      { text: " shan't be able!", em: false },
    ]);
    expect(toSegments("file_name_here")).toEqual([{ text: "file_name_here", em: false }]);
  });
  it("prefers HTML, then UTF-8 text, and skips zips", () => {
    const f = {
      "text/plain; charset=us-ascii": "https://www.gutenberg.org/a.txt",
      "text/plain; charset=utf-8": "https://www.gutenberg.org/b.txt",
      "text/html": "https://www.gutenberg.org/c.html",
      "application/zip": "https://www.gutenberg.org/d.zip",
    };
    expect(readableCandidates(f).map((c) => c.url)).toEqual([
      "https://www.gutenberg.org/c.html",
      "https://www.gutenberg.org/b.txt",
      "https://www.gutenberg.org/a.txt",
    ]);
    expect(readableFormat({ formats: f })?.type).toBe("html");
    expect(readableFormat({ formats: { "image/jpeg": "x.jpg" } })).toBeNull();
  });
  it("groups same-title editions but keeps adaptations separate", () => {
    const mk = (id: number, title: string, d: number, author = "Carroll, Lewis") =>
      ({
        id,
        title,
        authors: [{ name: author, birth_year: null, death_year: null }],
        subjects: [],
        bookshelves: [],
        languages: ["en"],
        download_count: d,
        formats: {},
      }) as unknown as GBook;
    const g = groupEditions([
      mk(11, "Alice's Adventures in Wonderland", 900),
      mk(28885, "Alice's Adventures in Wonderland: Illustrated", 100),
      mk(19002, "Alice's Adventures Retold in Words of One Syllable", 50, "Gorham, J. C."),
    ]);
    expect(g).toHaveLength(2);
    expect(g[0]!.primary.id).toBe(11);
    expect(g[0]!.others.map((b) => b.id)).toEqual([28885]);
  });
  it("retries timeouts but not missing books", () => {
    expect(shouldRetryCatalog(0, new Error("timeout"))).toBe(true);
    expect(shouldRetryCatalog(0, new CatalogError("nf", 404))).toBe(false);
    expect(shouldRetryCatalog(0, new CatalogError("too many requests", 429))).toBe(false);
    expect(shouldRetryCatalog(0, new CatalogError("slow", 0, "timeout"))).toBe(true);
    expect(shouldRetryCatalog(0, new CatalogError("offline", 0, "connection"))).toBe(true);
    expect(shouldRetryCatalog(1, new CatalogError("slow", 0, "timeout"))).toBe(false);
    expect(shouldRetryCatalog(2, new Error("timeout"))).toBe(false);
  });
  it("omits mime_type to prevent slow unindexed queries on Gutendex", () => {
    const url = new URL(buildBrowseUrl({ language: "en", topic: "children" }));
    expect(url.searchParams.has("mime_type")).toBe(false);
  });
  it("strips Gutenberg boilerplate cleanly without blanking out book text", () => {
    const sampleStory =
      "Once upon a time in a faraway kingdom, there lived a curious dinosaur named Lex who loved to read ancient scrolls and climb volcanoes. Every morning, Lex would gather friends to tell tales of wonder and discovery, filling the library with joy and excitement. The end of the first chapter was only the beginning of a grand adventure across the valley of books.";
    const fullText = `The Project Gutenberg eBook of Lex's Tale\n\n*** START OF THE PROJECT GUTENBERG EBOOK LEX'S TALE ***\n\n${sampleStory}\n\n*** END OF THE PROJECT GUTENBERG EBOOK LEX'S TALE ***\n\nEnd of Project Gutenberg metadata.`;
    const cleaned = stripGutenbergBoilerplate(fullText);
    expect(cleaned).toContain("Once upon a time in a faraway kingdom");
    expect(cleaned).not.toContain("*** START OF");
    expect(cleaned).not.toContain("*** END OF");
  });
  it("preserves text safely when boilerplate marker is absent or stripped length is too short", () => {
    const shortStory =
      "A short story without standard markers that should not be accidentally blanked out by the parser.";
    expect(stripGutenbergBoilerplate(shortStory)).toBe(shortStory);
  });
  it("filters out audiobooks and non-text media in uniqueBooks", () => {
    const textBook = {
      id: 100,
      title: "Story Book",
      media_type: "Text",
      formats: { "text/plain; charset=utf-8": "https://gutenberg.org/100.txt" },
    } as unknown as GBook;
    const soundBook = {
      id: 101,
      title: "Audio Adventure",
      media_type: "Sound",
      formats: { "audio/mp4": "https://gutenberg.org/101.mp4" },
    } as unknown as GBook;
    const imageOnlyBook = {
      id: 102,
      title: "Pictures Only",
      media_type: "Text",
      formats: { "image/jpeg": "https://gutenberg.org/102.jpg" },
    } as unknown as GBook;

    const pages = [{ results: [textBook, soundBook, imageOnlyBook] }] as unknown as GPage[];
    const filtered = uniqueBooks(pages);
    expect(filtered.map((b) => b.id)).toEqual([100]);
  });
  it("optimizes catalog query parameters to prevent database filesorts and cross-table timeouts", () => {
    // Topic with English and sort=popular strips both sort and languages
    const topicUrl = optimizeCatalogUrl(
      "https://gutendex.com/books/?languages=en&sort=popular&topic=animals",
    );
    expect(topicUrl).toBe("https://gutendex.com/books/?topic=animals");

    // Non-English languages strip sort=popular
    const frenchUrl = optimizeCatalogUrl("https://gutendex.com/books/?languages=fr&sort=popular");
    expect(frenchUrl).toBe("https://gutendex.com/books/?languages=fr");

    // Next-page pagination URLs are preserved exactly
    const pageUrl = optimizeCatalogUrl("https://gutendex.com/books/?languages=fr&page=2");
    expect(pageUrl).toBe("https://gutendex.com/books/?languages=fr&page=2");

    // Default popular English books keep sort=popular
    const defaultUrl = optimizeCatalogUrl("https://gutendex.com/books/?languages=en&sort=popular");
    expect(defaultUrl).toBe("https://gutendex.com/books/?languages=en&sort=popular");
  });

  it("folds accents, ligatures, punctuation, and preserves Unicode scripts in search text", async () => {
    const { foldSearchText } = await import("@/server/catalog-service");
    expect(foldSearchText("Les Misérables")).toBe("les miserables");
    expect(foldSearchText("Æsop's Fables")).toBe("aesops fables");
    expect(foldSearchText("L. Frank Baum")).toBe("l frank baum");
    expect(foldSearchText("Alice's Adventures in Wonderland")).toBe(
      "alices adventures in wonderland",
    );
    expect(foldSearchText("羅生門")).toBe("羅生門");
  });

  it("keeps HTML TOC tables intact and avoids generating heading-only chapter pages", async () => {
    const { htmlToText } = await import("@/lib/book-text-loader");
    const { paginate } = await import("@/lib/paginate");
    const { isHeading } = await import("@/lib/text-format");

    const sampleHtml = [
      "<h1>The Odyssey</h1>",
      "<h2>Contents</h2>",
      "<table><tbody>",
      '<tr><td><a href="#c1">BOOK I.</a></td></tr>',
      '<tr><td><a href="#c2">BOOK II.</a></td></tr>',
      '<tr><td><a href="#c3">BOOK III.</a></td></tr>',
      '<tr><td><a href="#c4">BOOK IV.</a></td></tr>',
      "</tbody></table>",
      '<h2><a id="c1"></a>BOOK I</h2>',
      "<p>Tell me, O Muse, of that ingenious hero who travelled far and wide after he had sacked the famous town of Troy. " +
        "Many cities did he visit, and many were the nations with whose manners and customs he was acquainted.</p>",
      '<h2><a id="c2"></a>BOOK II</h2>',
      "<p>Now when the child of morning, rosy-fingered Dawn, appeared, Telemachus rose and dressed himself. " +
        "He bound his sandals on to his comely feet and slung his sword across his shoulders.</p>",
    ].join("\r\n");

    const extracted = htmlToText(sampleHtml);
    expect(extracted).not.toContain("\r");
    const paged = paginate(extracted);

    // Every page must contain body content (no empty heading-only pages like "BOOK I." alone)
    const headingOnlyPages = paged.pages.filter((page) => page.every((p) => isHeading(p)));
    expect(headingOnlyPages).toHaveLength(0);

    // Chapter sections point directly to pages containing both the chapter heading and story paragraphs
    const book1Section = paged.sections.find((s) => s.title === "BOOK I");
    expect(book1Section).toBeDefined();
    expect(paged.pages[book1Section!.page]!.join(" ")).toContain("Tell me, O Muse");

    const book2Section = paged.sections.find((s) => s.title === "BOOK II");
    expect(book2Section).toBeDefined();
    expect(paged.pages[book2Section!.page]!.join(" ")).toContain("rosy-fingered Dawn");
  });

  it("prevents plain-text TOC heading lists from creating empty heading-only pages", async () => {
    const { paginate } = await import("@/lib/paginate");
    const { isHeading } = await import("@/lib/text-format");

    const plainBook = [
      "Contents",
      "BOOK I.",
      "BOOK II.",
      "BOOK III.",
      "BOOK IV.",
      "BOOK I.",
      "Tell me, O Muse, of that ingenious hero who travelled far and wide after he had sacked the famous town of Troy. " +
        "Many cities did he visit, and many were the nations with whose manners and customs he was acquainted, moreover he suffered much by sea while trying to save his own life.",
      "BOOK II.",
      "Now when the child of morning, rosy-fingered Dawn, appeared, Telemachus rose and dressed himself cleanly and called an assembly of the Achaeans.",
    ].join("\n\n");

    const paged = paginate(plainBook);
    const headingOnlyPages = paged.pages.filter((page) => page.every((p) => isHeading(p)));
    expect(headingOnlyPages).toHaveLength(0);
    expect(paged.sections.map((s) => s.title)).toEqual(["BOOK I.", "BOOK II."]);
  });
});
