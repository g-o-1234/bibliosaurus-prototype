import { beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_STORAGE_KEY,
  DEMO_USER_ID,
  demoClient,
  getDemoState,
  resetDemoState,
} from "@/lib/demo-store";
import {
  addBookToCollection,
  createCollection,
  deleteCollection,
  getBookCollectionIds,
  getCollections,
  getFavorites,
  moveBookBetweenCollections,
  removeBookFromCollection,
  renameCollection,
  toggleFavoriteBook,
} from "@/lib/guest-store";

const ALICE = {
  id: 11,
  title: "Alice's Adventures in Wonderland",
  authors: "Lewis Carroll",
  cover: null,
  subjects: ["Fantasy"],
};

const TREASURE = {
  id: 120,
  title: "Treasure Island",
  authors: "Robert Louis Stevenson",
  cover: null,
  subjects: ["Adventure"],
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetDemoState();
});

describe("Personalized Bookshelf & Custom Collections", () => {
  it("creates, validates, renames, and deletes custom collections with local persistence", () => {
    expect(getCollections()).toEqual([]);

    expect(() => createCollection("   ")).toThrow("Enter a collection name.");

    const { created: bedtime } = createCollection("  Bedtime Stories  ", "Cozy evening reads");
    expect(bedtime.name).toBe("Bedtime Stories");
    expect(bedtime.description).toBe("Cozy evening reads");

    expect(() => createCollection("bedtime stories")).toThrow("already have a collection");

    const { created: dinoPicks } = createCollection("Dinosaur Picks");
    expect(getCollections()).toHaveLength(2);

    // Rename validation & success
    expect(() => renameCollection(dinoPicks.id, "BEDTIME STORIES")).toThrow(
      "Another collection is already named",
    );
    const renamed = renameCollection(dinoPicks.id, "Dino & Fossil Picks", "Prehistoric favorites");
    expect(renamed.find((c) => c.id === dinoPicks.id)).toMatchObject({
      name: "Dino & Fossil Picks",
      description: "Prehistoric favorites",
    });

    // Reload directly from localStorage
    const raw = localStorage.getItem("bibliosaurus:guest:collections:v1");
    expect(raw).toBeTruthy();
    expect(getCollections()).toHaveLength(2);

    // Delete collection
    const afterDelete = deleteCollection(bedtime.id);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0]?.id).toBe(dinoPicks.id);
  });

  it("adds, deduplicates, moves books between custom collections, and removes books", () => {
    const { created: colA } = createCollection("Weekend Reads");
    const { created: colB } = createCollection("Finished Favorites");

    addBookToCollection(colA.id, ALICE);
    addBookToCollection(colA.id, TREASURE);
    // Re-adding Alice should not duplicate her
    addBookToCollection(colA.id, ALICE);

    expect(getCollections().find((c) => c.id === colA.id)?.books).toHaveLength(2);
    expect(getBookCollectionIds(ALICE.id)).toEqual([colA.id]);

    // Move Alice from colA to colB
    moveBookBetweenCollections(ALICE, colA.id, colB.id);

    expect(getBookCollectionIds(ALICE.id)).toEqual([colB.id]);
    expect(
      getCollections()
        .find((c) => c.id === colA.id)
        ?.books.map((b) => b.id),
    ).toEqual([TREASURE.id]);
    expect(
      getCollections()
        .find((c) => c.id === colB.id)
        ?.books.map((b) => b.id),
    ).toEqual([ALICE.id]);

    // Remove Treasure Island from colA
    removeBookFromCollection(colA.id, TREASURE.id);
    expect(getCollections().find((c) => c.id === colA.id)?.books).toEqual([]);
  });

  it("persists favorites alongside shelves", () => {
    const added = toggleFavoriteBook(ALICE);
    expect(added.favorited).toBe(true);
    expect(getFavorites().map((f) => f.id)).toEqual([ALICE.id]);

    const removed = toggleFavoriteBook(ALICE);
    expect(removed.favorited).toBe(false);
    expect(getFavorites()).toEqual([]);
  });

  it("moves books between built-in shelves and persists changes across sessions", async () => {
    // Initial state has book 113 in "want" and 236 in "saved"
    const initial = getDemoState().user_books;
    expect(initial.find((b) => b["book_id"] === 113)?.["status"]).toBe("want");

    // Move The Secret Garden (113) from Want to Read -> Currently Reading
    await demoClient.from("user_books").upsert(
      {
        user_id: DEMO_USER_ID,
        book_id: 113,
        title: "The Secret Garden",
        authors: "Frances Hodgson Burnett",
        cover_url: null,
        subjects: ["Children's stories"],
        status: "reading",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,book_id" },
    );

    // Move Jungle Book (236) -> Completed
    await demoClient.from("user_books").upsert(
      {
        user_id: DEMO_USER_ID,
        book_id: 236,
        title: "The Jungle Book",
        authors: "Rudyard Kipling",
        cover_url: null,
        subjects: ["Animals"],
        status: "completed",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,book_id" },
    );

    // Simulate closing and reopening the browser (localStorage persists, memory cleared)
    const persistedJson = localStorage.getItem(DEMO_STORAGE_KEY);
    expect(persistedJson).toBeTruthy();
    resetDemoState();
    localStorage.setItem(DEMO_STORAGE_KEY, persistedJson!);

    const reloadedBooks = getDemoState().user_books;
    expect(reloadedBooks.find((b) => b["book_id"] === 113)?.["status"]).toBe("reading");
    expect(reloadedBooks.find((b) => b["book_id"] === 236)?.["status"]).toBe("completed");
  });
});
