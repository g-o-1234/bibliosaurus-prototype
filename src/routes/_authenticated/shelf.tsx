import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BookMarked,
  FolderPlus,
  HardDrive,
  Heart,
  Highlighter,
  Layers,
  Pencil,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BookCard } from "@/components/BookCard";
import { Card, EmptyState, PageHeader } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  removeFromShelf,
  setShelf,
  useBookmarks,
  useProgressList,
  useRefreshMe,
  useUserBooks,
  type BookRef,
} from "@/hooks/use-data";
import { accountClient as supabase } from "@/lib/account-client";
import { normalizeTitle } from "@/lib/book-display";
import {
  getCanonicalAliasMap,
  migrateAccountDatabaseReferences,
  migrateDuplicateBookReferences,
} from "@/lib/book-migration";
import { HIGHLIGHT_COLOR_OPTIONS, type BookAnnotation } from "@/lib/annotations";
import {
  addBookToCollection,
  createCollection,
  deleteBookAnnotation,
  deleteCollection,
  getAllAnnotations,
  getCollections,
  getFavorites,
  getVocabulary,
  moveBookBetweenCollections,
  removeBookFromCollection,
  renameCollection,
  type CustomCollection,
  type FavoriteBook,
  type VocabEntry,
} from "@/lib/guest-store";
import { useOfflineBooks } from "@/hooks/use-offline";
import { formatByteSize } from "@/lib/offline-books";
import { cn } from "@/lib/utils";

type ShelfSearch = {
  tab?: string | undefined;
};

function validateShelfSearch(s: Record<string, unknown>): ShelfSearch {
  return {
    tab: typeof s["tab"] === "string" && s["tab"].trim() ? s["tab"] : undefined,
  };
}

export const Route = createFileRoute("/_authenticated/shelf")({
  validateSearch: validateShelfSearch,
  head: () => ({
    meta: [
      { title: "My Library — Bibliosaurus" },
      { property: "og:title", content: "My Library — Bibliosaurus" },
      {
        name: "description",
        content: "Your personalized bookshelf, custom collections, favorites, and saved words.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Your personalized bookshelf, custom collections, favorites, and saved words.",
      },
    ],
  }),
  component: Shelf,
});

const SHELF_GROUPS = [
  ["reading", "Currently Reading"],
  ["want", "Want to Read"],
  ["completed", "Completed"],
  ["saved", "Saved"],
] as const;

type ShelfStatus = (typeof SHELF_GROUPS)[number][0];

function ShelfBookControls({
  book,
  currentStatus,
  collections,
  currentCollectionId,
  onMoveShelf,
  onCollectionAction,
}: {
  book: BookRef;
  currentStatus?: ShelfStatus;
  collections: CustomCollection[];
  currentCollectionId?: string;
  onMoveShelf: (book: BookRef, target: ShelfStatus | "__remove__") => Promise<void>;
  onCollectionAction: (book: BookRef, action: string, fromCollectionId?: string) => void;
}) {
  const shortTitle = normalizeTitle(book.title).title;
  return (
    <div className="mt-1.5 flex flex-col gap-1 px-1">
      <select
        aria-label={`Move ${shortTitle} to shelf`}
        value={currentStatus ?? ""}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) return;
          void onMoveShelf(book, val as ShelfStatus | "__remove__");
        }}
        className="w-full rounded-lg border border-input bg-card px-2 py-1 text-xs font-semibold text-foreground"
      >
        {!currentStatus && <option value="">Move to shelf…</option>}
        {SHELF_GROUPS.map(([k, label]) => (
          <option key={k} value={k}>
            {currentStatus === k ? `Shelf: ${label}` : `Move to ${label}`}
          </option>
        ))}
        {currentStatus && <option value="__remove__">Remove from shelf</option>}
      </select>

      {(collections.length > 0 || currentCollectionId) && (
        <select
          aria-label={`Organize ${shortTitle} in collections`}
          value=""
          onChange={(e) => {
            const val = e.target.value;
            if (!val) return;
            onCollectionAction(book, val, currentCollectionId);
          }}
          className="w-full rounded-lg border border-input bg-card px-2 py-1 text-xs text-muted-foreground"
        >
          <option value="">
            {currentCollectionId ? "Move or remove collection…" : "+ Add to collection…"}
          </option>
          {collections
            .filter((c) => c.id !== currentCollectionId)
            .map((c) => {
              const alreadyIn = c.books.some((item) => item.id === book.id);
              return (
                <option
                  key={c.id}
                  value={`col:${c.id}`}
                  disabled={!currentCollectionId && alreadyIn}
                >
                  {currentCollectionId
                    ? `Move to “${c.name}”`
                    : alreadyIn
                      ? `In “${c.name}” ✓`
                      : `Add to “${c.name}”`}
                </option>
              );
            })}
          {currentCollectionId && (
            <option value="__remove_from_col__">Remove from this collection</option>
          )}
        </select>
      )}
    </div>
  );
}

function Shelf() {
  const { data: books } = useUserBooks();
  const { data: progressList } = useProgressList();
  const { data: marks } = useBookmarks();
  const refresh = useRefreshMe();

  const [favorites, setFavorites] = useState<FavoriteBook[]>([]);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [vocab, setVocab] = useState<VocabEntry[]>([]);
  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const { offlineBooks, totalBytes, storageEstimate, removeOffline, pendingSyncCount } =
    useOfflineBooks();

  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/shelf" });
  const activeTab = search.tab ?? "all";
  const setActiveTab = (next: string) => {
    void navigate({
      search: (s) => ({ ...s, tab: next === "all" ? undefined : next }),
      replace: true,
    });
  };
  const [showNewForm, setShowNewForm] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColName, setEditColName] = useState("");
  const [editColDesc, setEditColDesc] = useState("");
  const [confirmDeleteColId, setConfirmDeleteColId] = useState<string | null>(null);

  useEffect(() => {
    const aliasMap = getCanonicalAliasMap();
    migrateDuplicateBookReferences(aliasMap);
    void migrateAccountDatabaseReferences(supabase, aliasMap).then((changed) => {
      if (changed) refresh();
    });
    setFavorites(getFavorites());
    setCollections(getCollections());
    setVocab(getVocabulary());
    setAnnotations(getAllAnnotations());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncFavorites = () => setFavorites(getFavorites());

  const progressByBookId = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of progressList ?? []) {
      map.set(p.book_id, Number(p.percent));
    }
    return map;
  }, [progressList]);

  const statusByBookId = useMemo(() => {
    const map = new Map<number, ShelfStatus>();
    for (const b of books ?? []) {
      map.set(b.book_id, b.status as ShelfStatus);
    }
    return map;
  }, [books]);

  // Unique books across shelves & favorites so users can add any book into a custom collection
  const libraryPool = useMemo(() => {
    const map = new Map<number, BookRef>();
    for (const b of books ?? []) {
      map.set(b.book_id, {
        id: b.book_id,
        title: b.title,
        authors: b.authors ?? "",
        cover: b.cover_url,
        subjects: b.subjects ?? [],
      });
    }
    for (const f of favorites) {
      if (!map.has(f.id)) {
        map.set(f.id, {
          id: f.id,
          title: f.title,
          authors: f.authors,
          cover: f.cover,
          subjects: f.subjects,
        });
      }
    }
    return Array.from(map.values());
  }, [books, favorites]);

  async function handleMoveShelf(book: BookRef, target: ShelfStatus | "__remove__") {
    try {
      if (target === "__remove__") {
        await removeFromShelf(book.id);
        toast("Removed from reading shelf.");
      } else {
        await setShelf(book, target);
        const label = SHELF_GROUPS.find(([k]) => k === target)?.[1] ?? target;
        toast.success(`Moved “${normalizeTitle(book.title).title}” to ${label}!`);
      }
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "Could not update shelf");
    }
  }

  function handleCollectionAction(book: BookRef, action: string, fromCollectionId?: string) {
    if (action === "__remove_from_col__" && fromCollectionId) {
      setCollections(removeBookFromCollection(fromCollectionId, book.id));
      toast(`Removed “${normalizeTitle(book.title).title}” from collection.`);
      return;
    }
    if (action.startsWith("col:")) {
      const targetId = action.slice(4);
      const targetCol = collections.find((c) => c.id === targetId);
      if (fromCollectionId) {
        setCollections(moveBookBetweenCollections(book, fromCollectionId, targetId));
        toast.success(
          `Moved “${normalizeTitle(book.title).title}” to “${targetCol?.name ?? "collection"}”!`,
        );
      } else {
        setCollections(addBookToCollection(targetId, book));
        toast.success(
          `Added “${normalizeTitle(book.title).title}” to “${targetCol?.name ?? "collection"}”!`,
        );
      }
    }
  }

  function handleCreateCollection(e: FormEvent) {
    e.preventDefault();
    try {
      const { created, collections: next } = createCollection(newColName, newColDesc);
      setCollections(next);
      setNewColName("");
      setNewColDesc("");
      setShowNewForm(false);
      setActiveTab(`col:${created.id}`);
      toast.success(`Created collection “${created.name}”!`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  function handleSaveRename(collectionId: string) {
    try {
      const next = renameCollection(collectionId, editColName, editColDesc);
      setCollections(next);
      setEditingColId(null);
      toast.success("Collection updated.");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  function handleDeleteCollection(collectionId: string) {
    if (confirmDeleteColId !== collectionId) {
      setConfirmDeleteColId(collectionId);
      return;
    }
    const next = deleteCollection(collectionId);
    setCollections(next);
    setConfirmDeleteColId(null);
    if (activeTab === `col:${collectionId}`) {
      setActiveTab("all");
    }
    toast("Collection deleted.");
  }

  const showSection = (key: string) => activeTab === "all" || activeTab === key;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title="My Library"
          subtitle="Organize books across reading shelves, favorites, and custom collections."
        />
        <Button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="shrink-0 whitespace-nowrap rounded-full font-bold"
        >
          <FolderPlus className="h-4 w-4" aria-hidden />
          {showNewForm ? "Close" : "New collection"}
        </Button>
      </div>

      {showNewForm && (
        <Card>
          <form onSubmit={handleCreateCollection} className="space-y-3">
            <h2 className="text-lg font-semibold">Create a custom collection</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Collection name
                <input
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  maxLength={50}
                  required
                  placeholder="e.g., Bedtime Stories, Dinosaur Picks, Summer Reading"
                  className="mt-1 w-full rounded-xl border-2 border-input bg-background px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-sm font-semibold">
                Short note (optional)
                <input
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  maxLength={140}
                  placeholder="What kind of books belong here?"
                  className="mt-1 w-full rounded-xl border-2 border-input bg-background px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" className="rounded-full font-bold">
                Create collection
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowNewForm(false)}
                className="rounded-full"
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Interactive Bookshelf Category Tabs */}
      <nav
        aria-label="Bookshelf categories"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-muted/60 p-1.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
            activeTab === "all"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          All Shelves
        </button>
        {SHELF_GROUPS.map(([k, label]) => {
          const count = books?.filter((b) => b.status === k).length ?? 0;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setActiveTab(k)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
                activeTab === k
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label} ({count})
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setActiveTab("favorites")}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
            activeTab === "favorites"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Favorites ({favorites.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("offline")}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
            activeTab === "offline"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Saved Offline ({offlineBooks.length})
        </button>
        {collections.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActiveTab(`col:${c.id}`)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition",
              activeTab === `col:${c.id}`
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {c.name} ({c.books.length})
          </button>
        ))}
      </nav>

      {/* Built-in Reading Shelves */}
      {SHELF_GROUPS.map(([k, label]) => {
        if (!showSection(k)) return null;
        const list = books?.filter((b) => b.status === k) ?? [];
        return (
          <section key={k}>
            <h2 className="mb-2 text-2xl font-semibold">
              {label} ({list.length})
            </h2>
            {list.length ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
                {list.map((b) => {
                  const bookRef: BookRef = {
                    id: b.book_id,
                    title: b.title,
                    authors: b.authors ?? "",
                    cover: b.cover_url,
                    subjects: b.subjects ?? [],
                  };
                  return (
                    <div key={b.id} className="relative flex flex-col">
                      <BookCard
                        id={b.book_id}
                        title={b.title}
                        authors={b.authors ?? ""}
                        subjects={b.subjects ?? []}
                        cover={b.cover_url}
                        progress={progressByBookId.get(b.book_id)}
                        onFavoriteChange={syncFavorites}
                      />
                      <button
                        aria-label={`Remove ${normalizeTitle(b.title).fullTitle}`}
                        onClick={async () => {
                          await removeFromShelf(b.book_id);
                          refresh();
                        }}
                        className="absolute left-3 top-3 z-20 rounded-full bg-card p-1.5 shadow"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </button>
                      <ShelfBookControls
                        book={bookRef}
                        currentStatus={k}
                        collections={collections}
                        onMoveShelf={handleMoveShelf}
                        onCollectionAction={handleCollectionAction}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nothing in {label} yet.{" "}
                <Link to="/explore" className="font-bold text-primary">
                  Find books
                </Link>
              </p>
            )}
          </section>
        );
      })}

      {/* Favorites Category */}
      {showSection("favorites") && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 text-2xl font-semibold">
            <Heart className="h-5 w-5 fill-primary text-primary" aria-hidden />
            Favorites ({favorites.length})
          </h2>
          {favorites.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
              {favorites.map((b) => {
                const bookRef: BookRef = {
                  id: b.id,
                  title: b.title,
                  authors: b.authors,
                  cover: b.cover,
                  subjects: b.subjects,
                };
                return (
                  <div key={b.id} className="flex flex-col">
                    <BookCard
                      id={b.id}
                      title={b.title}
                      authors={b.authors}
                      subjects={b.subjects}
                      cover={b.cover}
                      progress={progressByBookId.get(b.id)}
                      onFavoriteChange={syncFavorites}
                    />
                    <ShelfBookControls
                      book={bookRef}
                      currentStatus={statusByBookId.get(b.id)}
                      collections={collections}
                      onMoveShelf={handleMoveShelf}
                      onCollectionAction={handleCollectionAction}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Tap the heart icon on any book to keep your favorites right here.{" "}
              <Link to="/explore" className="font-bold text-primary">
                Browse books
              </Link>
            </p>
          )}
        </section>
      )}

      {/* Saved Offline Books */}
      {showSection("offline") && (
        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-2xl font-semibold">
              <HardDrive className="h-5 w-5 text-primary" aria-hidden />
              Saved Offline ({offlineBooks.length})
            </h2>
            <div className="text-xs font-semibold text-muted-foreground">
              Using {formatByteSize(totalBytes)}
              {storageEstimate
                ? ` · ${formatByteSize(storageEstimate.available)} free in browser`
                : ""}
              {pendingSyncCount > 0
                ? ` · ${pendingSyncCount} reading update${pendingSyncCount === 1 ? "" : "s"} waiting to sync`
                : ""}
            </div>
          </div>
          {offlineBooks.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
              {offlineBooks.map((b) => (
                <div key={b.id} className="flex flex-col">
                  <BookCard
                    id={b.id}
                    title={b.title}
                    authors={b.authors}
                    subjects={b.subjects}
                    cover={b.cover}
                    progress={progressByBookId.get(b.id)}
                    onFavoriteChange={syncFavorites}
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-1 px-1 text-xs">
                    <span className="font-medium text-muted-foreground">
                      {formatByteSize(b.byteSize)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void removeOffline(b.id).then(() =>
                          toast(`Removed “${normalizeTitle(b.title).title}” from offline storage.`),
                        );
                      }}
                      className="rounded-full px-2 py-0.5 font-semibold text-destructive hover:bg-destructive/10"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Open any public-domain book and choose <strong>Save offline</strong> to read it
              without an internet connection.
            </p>
          )}
        </section>
      )}

      {/* Custom Collections */}
      {collections.map((col) => {
        if (!showSection(`col:${col.id}`)) return null;
        const availableToAdd = libraryPool.filter(
          (item) => !col.books.some((existing) => existing.id === item.id),
        );
        const isEditing = editingColId === col.id;
        return (
          <section key={col.id} className="space-y-3 border-t border-border/60 pt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              {isEditing ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    value={editColName}
                    onChange={(e) => setEditColName(e.target.value)}
                    maxLength={50}
                    aria-label="Edit collection name"
                    className="rounded-xl border border-input bg-card px-3 py-1.5 text-sm font-bold"
                  />
                  <input
                    value={editColDesc}
                    onChange={(e) => setEditColDesc(e.target.value)}
                    maxLength={140}
                    placeholder="Short description"
                    aria-label="Edit collection description"
                    className="min-w-48 flex-1 rounded-xl border border-input bg-card px-3 py-1.5 text-sm"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleSaveRename(col.id)}
                    className="rounded-full font-bold"
                  >
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingColId(null)}
                    className="rounded-full"
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <div>
                  <h2 className="flex items-center gap-2 text-2xl font-semibold">
                    <Layers className="h-5 w-5 text-primary" aria-hidden />
                    {col.name} ({col.books.length})
                  </h2>
                  {col.description && (
                    <p className="text-sm text-muted-foreground">{col.description}</p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {availableToAdd.length > 0 && (
                  <select
                    aria-label={`Add a book to ${col.name}`}
                    value=""
                    onChange={(e) => {
                      const bookId = Number(e.target.value);
                      const targetBook = availableToAdd.find((b) => b.id === bookId);
                      if (!targetBook) return;
                      setCollections(addBookToCollection(col.id, targetBook));
                      toast.success(
                        `Added “${normalizeTitle(targetBook.title).title}” to “${col.name}”!`,
                      );
                    }}
                    className="rounded-full border border-input bg-card px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="">+ Add book from library…</option>
                    {availableToAdd.map((item) => (
                      <option key={item.id} value={item.id}>
                        {normalizeTitle(item.title).title}
                      </option>
                    ))}
                  </select>
                )}
                {!isEditing && (
                  <button
                    type="button"
                    aria-label={`Rename ${col.name}`}
                    onClick={() => {
                      setEditingColId(col.id);
                      setEditColName(col.name);
                      setEditColDesc(col.description ?? "");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteCollection(col.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  {confirmDeleteColId === col.id ? "Confirm delete" : "Delete"}
                </button>
              </div>
            </div>

            {col.books.length ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
                {col.books.map((b) => (
                  <div key={b.id} className="flex flex-col">
                    <BookCard
                      id={b.id}
                      title={b.title}
                      authors={b.authors}
                      subjects={b.subjects}
                      cover={b.cover}
                      progress={progressByBookId.get(b.id)}
                      onFavoriteChange={syncFavorites}
                    />
                    <ShelfBookControls
                      book={b}
                      currentStatus={statusByBookId.get(b.id)}
                      collections={collections}
                      currentCollectionId={col.id}
                      onMoveShelf={handleMoveShelf}
                      onCollectionAction={handleCollectionAction}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No books in “{col.name}” yet. Use the picker above or any book card to add books
                here.
              </p>
            )}
          </section>
        );
      })}

      {activeTab === "all" && collections.length === 0 && (
        <section className="border-t border-border/60 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-2xl font-semibold">
              <Layers className="h-5 w-5 text-primary" aria-hidden />
              Custom Collections
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Group your favorite reads into custom shelves like “Bedtime Stories” or “Science Picks”.{" "}
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="font-bold text-primary hover:underline"
            >
              Create your first collection
            </button>
          </p>
        </section>
      )}

      {/* Existing Study & Reading Sections preserved below when viewing All Shelves */}
      {activeTab === "all" && (
        <>
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-2xl font-semibold">
                <BookMarked className="h-5 w-5 text-primary" aria-hidden />
                Vocabulary Notebook ({vocab.length})
              </h2>
              <Link to="/lex" className="text-sm font-bold text-primary hover:underline">
                Open full notebook →
              </Link>
            </div>
            {vocab.length ? (
              <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {vocab.slice(0, 6).map((v) => (
                  <div key={v.id} className="rounded-xl bg-muted/60 p-3">
                    <div className="font-display font-bold">
                      {v.word}{" "}
                      {v.pos && (
                        <span className="text-xs font-normal italic text-muted-foreground">
                          {v.pos}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {v.definition}
                    </p>
                  </div>
                ))}
              </Card>
            ) : (
              <EmptyState
                title="No saved words yet"
                body="Tap unfamiliar words while reading or search in Ask Lex to build your vocabulary notebook."
              />
            )}
          </section>

          <section>
            <h2 className="mb-2 flex items-center gap-2 text-2xl font-semibold">
              <Highlighter className="h-5 w-5 text-primary" aria-hidden />
              Highlights & Notes ({annotations.length})
            </h2>
            {annotations.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {annotations.map((ann) => {
                  const colorInfo =
                    HIGHLIGHT_COLOR_OPTIONS.find((c) => c.id === ann.color) ??
                    HIGHLIGHT_COLOR_OPTIONS[0]!;
                  return (
                    <li
                      key={ann.id}
                      className="flex flex-col justify-between gap-2 rounded-2xl bg-card p-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <span
                              className={cn(
                                "inline-block h-2.5 w-2.5 rounded-full border",
                                colorInfo.swatchClass,
                              )}
                              aria-hidden
                            />
                            <span>
                              {ann.bookTitle
                                ? normalizeTitle(ann.bookTitle).title
                                : `Book #${ann.bookId}`}
                            </span>
                            <span aria-hidden>·</span>
                            <span>Page {ann.page + 1}</span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Delete highlight from page ${ann.page + 1}`}
                            onClick={() => setAnnotations(deleteBookAnnotation(ann.id))}
                            className="rounded-full p-1 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                        <p className="line-clamp-3 text-sm italic text-foreground/90">
                          “{ann.quote}”
                        </p>
                        {ann.note.trim() && (
                          <p className="rounded-xl bg-secondary/60 px-3 py-2 text-xs text-secondary-foreground">
                            {ann.note}
                          </p>
                        )}
                      </div>
                      <Link
                        to="/read/$id"
                        params={{ id: String(ann.bookId) }}
                        search={{ page: ann.page, highlight: ann.id }}
                        className="text-xs font-bold text-primary hover:underline"
                      >
                        Jump to passage →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                title="No highlights yet"
                body="Select any passage while reading to highlight it in color and save your personal notes."
              />
            )}
          </section>

          <section>
            <h2 className="mb-2 text-2xl font-semibold">Bookmarks</h2>
            {marks?.length ? (
              <ul className="space-y-2">
                {marks.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between rounded-2xl bg-card p-3"
                  >
                    <Link
                      to="/read/$id"
                      params={{ id: String(m.book_id) }}
                      className="font-semibold"
                    >
                      {normalizeTitle(m.title).fullTitle} — {m.label}
                    </Link>
                    <button
                      aria-label="Delete bookmark"
                      onClick={async () => {
                        await supabase.from("bookmarks").delete().eq("id", m.id);
                        refresh();
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No bookmarks"
                body="Tap the bookmark icon while reading to save a page."
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
