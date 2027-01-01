import { describe, expect, it, beforeEach } from "vitest";
import type { GBook } from "@/lib/gutendex";
import {
  buildReaderTasteProfile,
  buildRecommendationShelves,
  classifyBookInterests,
  getSavedReadingInterests,
  isAgeCompatible,
  isBookSafeAndReadable,
  saveReadingInterests,
  selectRecommendationTopics,
} from "@/lib/recommendations";

function makeBook(overrides: Partial<GBook> & { id: number; title: string }): GBook {
  return {
    authors: [{ name: "Unknown, Author", birth_year: 1850, death_year: 1920 }],
    subjects: ["Children's stories"],
    bookshelves: [],
    languages: ["en"],
    copyright: false,
    media_type: "Text",
    formats: { "text/html": `https://example.org/${overrides.id}.html` },
    download_count: 1000,
    ...overrides,
  };
}

const SAMPLE_CATALOG: GBook[] = [
  // Completed book & alternate edition (must NEVER be recommended)
  makeBook({
    id: 55,
    title: "The Wonderful Wizard of Oz",
    authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
    subjects: ["Fantasy fiction", "Children's stories"],
    download_count: 25000,
  }),
  makeBook({
    id: 99955,
    title: "The Wonderful Wizard of Oz (Illustrated Edition)",
    authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
    subjects: ["Fantasy fiction", "Children's stories"],
    download_count: 9000,
  }),
  // Author-affinity + adventure match
  makeBook({
    id: 421,
    title: "Kidnapped",
    authors: [{ name: "Stevenson, Robert Louis", birth_year: 1850, death_year: 1894 }],
    subjects: ["Adventure stories", "Historical fiction"],
    download_count: 12000,
  }),
  // Fantasy children's books
  makeBook({
    id: 436,
    title: "The Marvelous Land of Oz",
    authors: [{ name: "Baum, L. Frank", birth_year: 1856, death_year: 1919 }],
    subjects: ["Fantasy fiction", "Children's stories"],
    download_count: 8000,
  }),
  makeBook({
    id: 708,
    title: "The Princess and the Goblin",
    authors: [{ name: "MacDonald, George", birth_year: 1824, death_year: 1905 }],
    subjects: ["Fantasy fiction", "Children's stories", "Fairy tales"],
    download_count: 6500,
  }),
  makeBook({
    id: 289,
    title: "The Wind in the Willows",
    authors: [{ name: "Grahame, Kenneth", birth_year: 1859, death_year: 1932 }],
    subjects: ["Animals -- Juvenile fiction", "Children's stories"],
    download_count: 15000,
  }),
  // Mystery
  makeBook({
    id: 1661,
    title: "The Adventures of Sherlock Holmes",
    authors: [{ name: "Doyle, Arthur Conan", birth_year: 1859, death_year: 1930 }],
    subjects: ["Mystery", "Detective stories"],
    download_count: 35000,
  }),
  makeBook({
    id: 204,
    title: "The Mystery of the Yellow Room",
    authors: [{ name: "Leroux, Gaston", birth_year: 1868, death_year: 1927 }],
    subjects: ["Mystery", "Children's stories", "Detective"],
    download_count: 5000,
  }),
  // Science (kid-friendly)
  makeBook({
    id: 147,
    title: "Starland: Being Talks with Young People About the Wonders of the Heavens",
    authors: [{ name: "Ball, Robert S.", birth_year: 1840, death_year: 1913 }],
    subjects: ["Science", "Astronomy", "Children's stories"],
    download_count: 4200,
  }),
  // History (kid-friendly)
  makeBook({
    id: 2001,
    title: "A Child's History of England",
    authors: [{ name: "Dickens, Charles", birth_year: 1812, death_year: 1870 }],
    subjects: ["History", "Children's stories", "England"],
    download_count: 7100,
  }),
  // Realistic fiction (kid-friendly)
  makeBook({
    id: 45,
    title: "Anne of Green Gables",
    authors: [{ name: "Montgomery, L. M.", birth_year: 1874, death_year: 1942 }],
    subjects: ["Domestic fiction", "Orphans", "Friendship", "Children's stories"],
    download_count: 22000,
  }),
  makeBook({
    id: 1448,
    title: "Heidi",
    authors: [{ name: "Spyri, Johanna", birth_year: 1827, death_year: 1901 }],
    subjects: ["Domestic fiction", "Children's stories", "Country life"],
    download_count: 14000,
  }),
  // Extra adventure / humor / mythology for popular shelf
  makeBook({
    id: 74,
    title: "The Adventures of Tom Sawyer",
    authors: [{ name: "Twain, Mark", birth_year: 1835, death_year: 1910 }],
    subjects: ["Adventure stories", "Humor", "Children's stories"],
    download_count: 29000,
  }),
  makeBook({
    id: 1250,
    title: "Robin Hood",
    authors: [{ name: "Pyle, Howard", birth_year: 1853, death_year: 1911 }],
    subjects: ["Legends", "Mythology", "Adventure", "Children's stories"],
    download_count: 11000,
  }),
  // Unsafe / adult book (must NEVER be recommended)
  makeBook({
    id: 77777,
    title: "Forbidden Erotic Tales",
    authors: [{ name: "Unknown", birth_year: null, death_year: null }],
    subjects: ["Erotica", "Sexual behavior"],
    download_count: 99999,
  }),
  // Dry reference index (must NEVER be recommended)
  makeBook({
    id: 88888,
    title: "Annual Report of the Catalogue of Birds",
    authors: [{ name: "Museum", birth_year: null, death_year: null }],
    subjects: ["Science", "Birds"],
    download_count: 50000,
  }),
  // Non-text audiobook (must NEVER be recommended)
  makeBook({
    id: 66666,
    title: "Children's Audio Stories",
    media_type: "Sound",
    subjects: ["Children's stories"],
    download_count: 40000,
  }),
];

describe("recommendations engine", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("filters out adult content, dry reference catalogs, and non-text media", () => {
    expect(isBookSafeAndReadable(SAMPLE_CATALOG.find((b) => b.id === 77777)!)).toBe(false);
    expect(isBookSafeAndReadable(SAMPLE_CATALOG.find((b) => b.id === 88888)!)).toBe(false);
    expect(isBookSafeAndReadable(SAMPLE_CATALOG.find((b) => b.id === 66666)!)).toBe(false);
    expect(isBookSafeAndReadable(SAMPLE_CATALOG.find((b) => b.id === 45)!)).toBe(true);
  });

  it("enforces age compatibility across reading levels", () => {
    expect(isAgeCompatible("14+", "5-7")).toBe(false);
    expect(isAgeCompatible("14+", "8-10")).toBe(false);
    expect(isAgeCompatible("8-10", "8-10")).toBe(true);
    expect(isAgeCompatible("5-7", "8-10")).toBe(true);
    expect(isAgeCompatible("11-13", "11-13")).toBe(true);
    expect(isAgeCompatible("8-10", "11-13")).toBe(true);
    expect(isAgeCompatible("14+", "14+")).toBe(true);
  });

  it("classifies realistic fiction, mystery, science, history, adventure, and fantasy", () => {
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 45)!)).toContain(
      "realistic fiction",
    );
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 147)!)).toContain("science");
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 2001)!)).toContain("history");
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 204)!)).toContain("mystery");
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 421)!)).toContain("adventure");
    expect(classifyBookInterests(SAMPLE_CATALOG.find((b) => b.id === 708)!)).toContain("fantasy");

    // Umbrella shelf "Category: Science-Fiction & Fantasy" & "Political science" must not trigger "science"
    expect(
      classifyBookInterests({
        title: "The Wonderful Wizard of Oz",
        subjects: ["Fantasy literature"],
        bookshelves: ["Category: Science-Fiction & Fantasy"],
      }),
    ).not.toContain("science");
    expect(
      classifyBookInterests({
        title: "Common Sense",
        subjects: ["Political science -- Early works to 1800"],
        bookshelves: ["Category: Politics"],
      }),
    ).not.toContain("science");
  });

  it("builds personalized shelves with explanations, skips completed books & alternate editions, and avoids cross-shelf duplicates", () => {
    const profile = buildReaderTasteProfile({
      shelfBooks: [
        {
          book_id: 55,
          title: "The Wonderful Wizard of Oz",
          authors: "L. Frank Baum",
          subjects: ["Fantasy"],
          status: "completed",
        },
        {
          book_id: 120,
          title: "Treasure Island",
          authors: "Robert Louis Stevenson",
          subjects: ["Adventure"],
          status: "reading",
        },
      ],
      progressList: [
        {
          book_id: 55,
          title: "The Wonderful Wizard of Oz",
          authors: "L. Frank Baum",
          percent: 100,
          completed_at: "2026-12-01T00:00:00Z",
        },
      ],
      selectedInterests: ["realistic fiction", "science"],
      explicitAge: "8-10",
    });

    const topics = selectRecommendationTopics(profile);
    expect(topics).toContain("realistic fiction");
    expect(topics).toContain("science");
    expect(topics).toContain("fantasy");

    const shelves = buildRecommendationShelves({
      candidates: SAMPLE_CATALOG,
      profile,
      itemsPerShelf: 3,
    });

    const kinds = shelves.map((s) => s.kind);
    expect(kinds).toContain("because_you_enjoyed");
    expect(kinds).toContain("selected_interests");
    expect(kinds).toContain("explore_new");
    expect(kinds).toContain("popular_for_age");

    const allIds = shelves.flatMap((s) => s.items.map((item) => item.book.id));
    // Completed book #55 AND its alternate edition #99955 must never appear
    expect(allIds).not.toContain(55);
    expect(allIds).not.toContain(99955);
    // Unsafe / non-text / dry reference items must never appear
    expect(allIds).not.toContain(77777);
    expect(allIds).not.toContain(88888);
    expect(allIds).not.toContain(66666);
    // Zero duplicates across shelves
    expect(new Set(allIds).size).toBe(allIds.length);
    // Every recommendation has a clear, concise reason
    for (const shelf of shelves) {
      for (const item of shelf.items) {
        expect(item.reason.length).toBeGreaterThan(15);
      }
    }
    // Author match appears in "Because you enjoyed The Wonderful Wizard of Oz"
    const anchorShelf = shelves.find((s) => s.kind === "because_you_enjoyed")!;
    expect(anchorShelf.title).toContain("The Wonderful Wizard of Oz");
    expect(anchorShelf.items.some((i) => i.book.id === 436)).toBe(true);
    expect(anchorShelf.items.find((i) => i.book.id === 436)?.reason).toMatch(/Baum/i);
  });

  it("persists student interests per profile in localStorage", () => {
    saveReadingInterests(["mystery", "science", "realistic fiction"], "reader-a");
    saveReadingInterests(["fantasy"], "reader-b");
    expect(getSavedReadingInterests("reader-a")).toEqual([
      "mystery",
      "science",
      "realistic fiction",
    ]);
    expect(getSavedReadingInterests("reader-b")).toEqual(["fantasy"]);
  });

  it("explicit age filter overrides inferred reading age", () => {
    const profile = buildReaderTasteProfile({
      shelfBooks: [
        {
          book_id: 55,
          title: "The Wonderful Wizard of Oz",
          authors: "L. Frank Baum",
          subjects: ["Fantasy", "Children's stories"],
          status: "completed",
        },
      ],
      explicitAge: "11-13",
    });
    expect(profile.targetAge).toBe("11-13");
  });
});
