import { describe, expect, it } from "vitest";
import type { GBook } from "@/lib/gutendex";
import { getRelatedBooks, isSameAuthor, selectRelatedBookQueries } from "@/lib/related-books";

function makeBook(overrides: Partial<GBook> & { id: number; title: string }): GBook {
  return {
    authors: [{ name: "Author, Test", birth_year: 1850, death_year: 1920 }],
    subjects: ["Juvenile fiction"],
    bookshelves: [],
    languages: ["en"],
    copyright: false,
    media_type: "Text",
    formats: { "text/html": `https://www.gutenberg.org/ebooks/${overrides.id}.html` },
    download_count: 1000,
    ...overrides,
  };
}

describe("Related books ('You Might Also Like') engine", () => {
  it("prioritizes thematically relevant fantasy books over unrelated books", () => {
    const alice = makeBook({
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 }],
      subjects: ["Fantasy fiction", "Magic", "Children's stories", "Juvenile fiction"],
    });

    const oz = makeBook({
      id: 55,
      title: "The Wonderful Wizard of Oz",
      authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
      subjects: ["Fantasy fiction", "Magic", "Wizards", "Juvenile fiction"],
    });
    const peterPan = makeBook({
      id: 16,
      title: "Peter Pan",
      authors: [{ name: "Barrie, J. M.", birth_year: 1860, death_year: 1937 }],
      subjects: ["Fantasy fiction", "Fairies", "Adventure", "Juvenile fiction"],
    });
    const unrelatedAccounting = makeBook({
      id: 901,
      title: "Principles of Double-Entry Bookkeeping",
      authors: [{ name: "Ledger, Sam", birth_year: 1840, death_year: 1900 }],
      subjects: ["Accounting", "Business mathematics"],
      download_count: 90000,
    });

    const results = getRelatedBooks(alice, [oz, peterPan, unrelatedAccounting], {
      limit: 6,
      language: "en",
    });

    expect(results.map((r) => r.book.id)).toEqual(expect.arrayContaining([55, 16]));
    expect(results.map((r) => r.book.id)).not.toContain(901);
  });

  it("prioritizes mystery books when viewing a mystery book", () => {
    const sherlock = makeBook({
      id: 1661,
      title: "The Adventures of Sherlock Holmes",
      authors: [{ name: "Doyle, Arthur Conan", birth_year: 1859, death_year: 1930 }],
      subjects: ["Detective and mystery stories", "Private investigators", "London"],
    });
    const mysteryPeer = makeBook({
      id: 2852,
      title: "The Mysterious Affair at Styles",
      authors: [{ name: "Christie, Agatha", birth_year: 1890, death_year: 1976 }],
      subjects: ["Detective and mystery stories", "Mystery fiction", "Clues"],
    });
    const secretCase = makeBook({
      id: 2097,
      title: "The Moonstone",
      authors: [{ name: "Collins, Wilkie", birth_year: 1824, death_year: 1889 }],
      subjects: ["Detective and mystery stories", "Suspense"],
    });
    const farmBook = makeBook({
      id: 3000,
      title: "Modern Dairy Farming",
      authors: [{ name: "Farmer, Joe", birth_year: 1870, death_year: 1930 }],
      subjects: ["Agriculture", "Cattle"],
    });
    const londonTravel = makeBook({
      id: 3001,
      title: "Walks Around London",
      authors: [{ name: "Walker, Dan", birth_year: 1860, death_year: 1920 }],
      subjects: ["London", "Travel"],
    });

    const results = getRelatedBooks(sherlock, [farmBook, londonTravel, secretCase, mysteryPeer], {
      limit: 6,
      language: "en",
      ageFilter: "11-13",
    });

    expect(results.map((r) => r.book.id).slice(0, 2)).toEqual(expect.arrayContaining([2852, 2097]));
    expect(results.map((r) => r.book.id)).not.toContain(3000);
  });

  it("excludes current book, canonical/alternate editions, duplicate editions, and invalid media", () => {
    const source = makeBook({
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 }],
      subjects: ["Fantasy fiction", "Magic"],
      alternate_editions: [
        { id: 19033, title: "Alice's Adventures in Wonderland", download_count: 500 },
      ],
    });

    const dupById = makeBook({
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 }],
      subjects: ["Fantasy fiction", "Magic"],
    });
    const dupAlt = makeBook({
      id: 19033,
      title: "Alice's Adventures in Wonderland (Illustrated)",
      authors: [{ name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 }],
      subjects: ["Fantasy fiction", "Magic"],
    });
    const dupWorkDiffId = makeBook({
      id: 28885,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis", birth_year: 1832, death_year: 1898 }],
      subjects: ["Fantasy fiction", "Magic"],
    });
    const audioOnly = makeBook({
      id: 77777,
      title: "Magic Dragons",
      media_type: "Sound",
      subjects: ["Fantasy fiction", "Magic"],
    });
    const noReadableFormat = makeBook({
      id: 88888,
      title: "Enchanted Castle",
      formats: { "application/pdf": "https://example.com/book.pdf" },
      subjects: ["Fantasy fiction", "Magic"],
    });
    const oz1 = makeBook({
      id: 55,
      title: "The Wonderful Wizard of Oz",
      authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
      subjects: ["Fantasy fiction", "Magic"],
      download_count: 5000,
    });
    const oz2 = makeBook({
      id: 43936,
      title: "The Wonderful Wizard of Oz",
      authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
      subjects: ["Fantasy fiction", "Magic"],
      download_count: 100,
    });

    const results = getRelatedBooks(
      source,
      [dupById, dupAlt, dupWorkDiffId, audioOnly, noReadableFormat, oz1, oz2],
      { limit: 6, language: "en" },
    );

    expect(results.map((r) => r.book.id)).toEqual([55]);
  });

  it("caps same-author books for diversity when other relevant authors exist, and ignores anonymous authors", () => {
    const source = makeBook({
      id: 1,
      title: "The Emerald City of Oz",
      authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
      subjects: ["Fantasy fiction", "Magic", "Oz"],
    });
    const sameAuthorBooks = [2, 3, 4, 5].map((id) =>
      makeBook({
        id,
        title: `Oz Adventure Book ${id}`,
        authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
        subjects: ["Fantasy fiction", "Magic", "Oz"],
      }),
    );
    const otherAuthors = [10, 11, 12, 13].map((id) =>
      makeBook({
        id,
        title: `Wonder Tales Volume ${id}`,
        authors: [{ name: `Writer${id}, Ada`, birth_year: 1870, death_year: 1940 }],
        subjects: ["Fantasy fiction", "Magic"],
      }),
    );

    const results = getRelatedBooks(source, [...sameAuthorBooks, ...otherAuthors], {
      limit: 6,
      language: "en",
      maxPerAuthor: 2,
    });

    expect(results).toHaveLength(6);
    const baumCount = results.filter((r) => r.sameAuthor).length;
    expect(baumCount).toBe(2);

    const anonA = makeBook({
      id: 201,
      title: "Ancient Tale A",
      authors: [{ name: "Anonymous", birth_year: null, death_year: null }],
    });
    const anonB = makeBook({
      id: 202,
      title: "Ancient Tale B",
      authors: [{ name: "Anonymous", birth_year: null, death_year: null }],
    });
    expect(isSameAuthor(anonA, anonB)).toBe(false);
  });

  it("respects age filters, language preferences, and returns fewer than 6 rather than adding unrelated books", () => {
    const source = makeBook({
      id: 500,
      title: "Fábulas de magia",
      languages: ["es"],
      authors: [{ name: "Autor, Elena", birth_year: 1880, death_year: 1945 }],
      subjects: ["Fantasy fiction", "Fables", "Picture books"],
    });
    const spanishEarlyMatch = makeBook({
      id: 501,
      title: "El bosque encantado",
      languages: ["es"],
      authors: [{ name: "Lopez, Juan", birth_year: 1890, death_year: 1950 }],
      subjects: ["Fantasy fiction", "Fables", "Picture books"],
    });
    const englishBook = makeBook({
      id: 502,
      title: "The Enchanted Castle",
      languages: ["en"],
      authors: [{ name: "Nesbit, E.", birth_year: 1858, death_year: 1924 }],
      subjects: ["Fantasy fiction", "Fables", "Picture books"],
    });
    const olderSpanish = makeBook({
      id: 503,
      title: "Cuentos de magia",
      languages: ["es"],
      authors: [{ name: "Cuentista, Ana", birth_year: 1870, death_year: 1930 }],
      subjects: ["Fantasy fiction", "Fairy tales", "Juvenile fiction"],
    });
    const adultSpanish = makeBook({
      id: 504,
      title: "Filosofía de la magia y metafísica",
      languages: ["es"],
      authors: [{ name: "Pensador, Carlos", birth_year: 1820, death_year: 1890 }],
      subjects: ["Fantasy fiction", "Philosophy", "Metaphysics"],
    });

    const esEarlyResults = getRelatedBooks(
      source,
      [spanishEarlyMatch, englishBook, olderSpanish, adultSpanish],
      {
        limit: 6,
        language: "es",
        ageFilter: "5-7",
      },
    );

    expect(esEarlyResults.map((r) => r.book.id)).toEqual([501]);

    const queries = selectRelatedBookQueries(source, { language: "es", ageFilter: "5-7" });
    expect(queries.length).toBeGreaterThanOrEqual(1);
    expect(queries.length).toBeLessThanOrEqual(3);
    for (const qUrl of queries) {
      expect(qUrl).toContain("languages=es");
      expect(qUrl).toContain("age=5-7");
    }
  });
});
