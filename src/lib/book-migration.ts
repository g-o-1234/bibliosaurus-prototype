import type { BookAnnotation } from "./annotations";
import type {
  ChapterReadRecord,
  CustomCollection,
  FavoriteBook,
  QuizAttemptRecord,
  TtsResumePosition,
  VocabEntry,
} from "./guest-store";
import { DEMO_STORAGE_KEY, getDemoState, saveDemoState } from "./demo-store";

const LEARNED_MAP_KEY = "bibliosaurus:canonical-id-map:v1";

const ANNOTATIONS_KEY = "bibliosaurus:guest:annotations:v1";
const VOCAB_KEY = "bibliosaurus:guest:vocabulary:v1";
const QUIZ_KEY = "bibliosaurus:guest:quizzes:v1";
const CHAPTERS_KEY = "bibliosaurus:guest:chapters:v1";
const FAVORITES_KEY = "bibliosaurus:guest:favorites:v1";
const COLLECTIONS_KEY = "bibliosaurus:guest:collections:v1";
const TTS_RESUME_KEY = "bibliosaurus:tts-resume:v1";

/**
 * Well-known duplicate Gutenberg ebook editions mapped to their canonical primary ID.
 * Expanded automatically at runtime as /api/catalog returns `merged_map` entries.
 */
export const KNOWN_CANONICAL_ID_MAP: Record<number, number> = {
  37106: 514, // Little Women; Or, Meg, Jo, Beth, and Amy (Merrill illus.) -> Little Women (#514)
  928: 11, // Alice's Adventures in Wonderland (HTML Ed.) -> #11
  19033: 11, // Alice's Adventures in Wonderland (Robinson illus.) -> #11
  28885: 11, // Alice's Adventures in Wonderland (Rackham illus.) -> #11
  19337: 46, // A Christmas Carol (Williams illus.) -> #46
  24022: 46, // A Christmas Carol (Rackham illus.) -> #46
  42671: 1342, // Pride and Prejudice (Chapman ed.) -> #1342
  27780: 120, // Treasure Island (Winter illus.) -> #120
  41445: 84, // Frankenstein -> #84
  42324: 84, // Frankenstein -> #84
};

const SHELF_PRIORITY: Record<string, number> = {
  completed: 4,
  reading: 3,
  want: 2,
  saved: 1,
};

export type BookMigrationMetadata = {
  title?: string;
  authors?: string;
  cover?: string | null;
  subjects?: string[];
};

export type MigrationSummary = {
  annotationsMigrated: number;
  vocabularyMigrated: number;
  quizzesMigrated: number;
  chaptersMigrated: number;
  favoritesMigrated: number;
  collectionsUpdated: number;
  ttsMigrated: number;
  demoRowsMigrated: number;
};

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

export function getCanonicalAliasMap(extra?: Record<number, number>): Record<number, number> {
  const stored = readStorageJson<Record<string, number>>(LEARNED_MAP_KEY, {});
  const merged: Record<number, number> = { ...KNOWN_CANONICAL_ID_MAP };
  for (const [k, v] of Object.entries(stored)) {
    const dupId = Number(k);
    const priId = Number(v);
    if (dupId > 0 && priId > 0 && dupId !== priId) merged[dupId] = priId;
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      const dupId = Number(k);
      const priId = Number(v);
      if (dupId > 0 && priId > 0 && dupId !== priId) merged[dupId] = priId;
    }
  }
  return merged;
}

export function rememberCanonicalAliases(mapping: Record<number, number>) {
  if (typeof window === "undefined") return;
  const entries = Object.entries(mapping).filter(
    ([k, v]) => Number(k) > 0 && v > 0 && Number(k) !== v,
  );
  if (!entries.length) return;
  const existing = readStorageJson<Record<string, number>>(LEARNED_MAP_KEY, {});
  let changed = false;
  for (const [k, v] of entries) {
    if (existing[k] !== v) {
      existing[k] = v;
      changed = true;
    }
  }
  if (changed) writeStorageJson(LEARNED_MAP_KEY, existing);
}

/**
 * Resolves transitive mappings cleanly so A -> B -> C becomes A -> C without cycles.
 */
function buildTargetResolver(mapping: Record<number, number>): (id: number) => number | null {
  const map = new Map<number, number>();
  for (const [k, v] of Object.entries(mapping)) {
    const dup = Number(k);
    const pri = Number(v);
    if (dup > 0 && pri > 0 && dup !== pri) {
      map.set(dup, pri);
    }
  }
  return (id: number): number | null => {
    let curr = id;
    const visited = new Set<number>([curr]);
    while (map.has(curr)) {
      const next = map.get(curr)!;
      if (visited.has(next)) break;
      visited.add(next);
      curr = next;
    }
    return curr !== id ? curr : null;
  };
}

/**
 * Safely migrates highlights, notes, vocabulary, quiz scores, chapters read, TTS resume,
 * favorites, custom collections, and demo-account shelves/progress/bookmarks from duplicate
 * book IDs to their canonical primary ID without deleting any record.
 */
export function migrateDuplicateBookReferences(
  mapping: Record<number, number>,
  options?: { metadataByPrimaryId?: Record<number, BookMigrationMetadata> },
): MigrationSummary {
  const summary: MigrationSummary = {
    annotationsMigrated: 0,
    vocabularyMigrated: 0,
    quizzesMigrated: 0,
    chaptersMigrated: 0,
    favoritesMigrated: 0,
    collectionsUpdated: 0,
    ttsMigrated: 0,
    demoRowsMigrated: 0,
  };
  if (typeof window === "undefined") return summary;

  rememberCanonicalAliases(mapping);
  const resolveTarget = buildTargetResolver(mapping);
  const metaMap = options?.metadataByPrimaryId ?? {};

  // 1. Highlights & Notes
  const annotations = readStorageJson<BookAnnotation[]>(ANNOTATIONS_KEY, []);
  if (annotations.length > 0) {
    let changed = false;
    const next = annotations.map((ann) => {
      const target = resolveTarget(ann.bookId);
      if (!target) return ann;
      changed = true;
      summary.annotationsMigrated++;
      return {
        ...ann,
        bookId: target,
        bookTitle: metaMap[target]?.title ?? ann.bookTitle,
      };
    });
    if (changed) writeStorageJson(ANNOTATIONS_KEY, next);
  }

  // 2. Vocabulary Notebook
  const vocab = readStorageJson<VocabEntry[]>(VOCAB_KEY, []);
  if (vocab.length > 0) {
    let changed = false;
    const next = vocab.map((entry) => {
      if (!entry.bookId) return entry;
      const target = resolveTarget(entry.bookId);
      if (!target) return entry;
      changed = true;
      summary.vocabularyMigrated++;
      return {
        ...entry,
        bookId: target,
        bookTitle: metaMap[target]?.title ?? entry.bookTitle,
      };
    });
    if (changed) writeStorageJson(VOCAB_KEY, next);
  }

  // 3. Quiz History (merge colliding chapter keys order-independently without losing highest score/energy)
  const quizzes = readStorageJson<Record<string, QuizAttemptRecord>>(QUIZ_KEY, {});
  const quizEntries = Object.entries(quizzes);
  if (quizEntries.length > 0) {
    let changed = false;
    const mergedQuizzes: Record<string, QuizAttemptRecord> = {};
    for (const [oldKey, rec] of quizEntries) {
      const target = resolveTarget(rec.bookId);
      const bookId = target ?? rec.bookId;
      const chapterPart = oldKey.includes(":") ? oldKey.slice(oldKey.indexOf(":") + 1) : "0";
      const targetKey = target ? `${target}:${chapterPart}` : oldKey;
      if (target) {
        changed = true;
        summary.quizzesMigrated++;
      }
      const existing = mergedQuizzes[targetKey];
      const normalizedIncoming: QuizAttemptRecord = {
        ...rec,
        key: targetKey,
        bookId,
        bookTitle: metaMap[bookId]?.title ?? rec.bookTitle,
      };
      if (!existing) {
        mergedQuizzes[targetKey] = normalizedIncoming;
      } else {
        mergedQuizzes[targetKey] = {
          ...existing,
          key: targetKey,
          bookId,
          bookTitle: metaMap[bookId]?.title ?? existing.bookTitle ?? normalizedIncoming.bookTitle,
          bestScore: Math.max(existing.bestScore, normalizedIncoming.bestScore),
          lastScore:
            normalizedIncoming.updatedAt > existing.updatedAt
              ? (normalizedIncoming.lastScore ?? normalizedIncoming.bestScore)
              : existing.lastScore,
          attempts: (existing.attempts ?? 1) + (normalizedIncoming.attempts ?? 1),
          total: Math.max(existing.total, normalizedIncoming.total),
          passed: existing.passed || normalizedIncoming.passed,
          energyEarned: existing.energyEarned + normalizedIncoming.energyEarned,
          updatedAt:
            normalizedIncoming.updatedAt > existing.updatedAt
              ? normalizedIncoming.updatedAt
              : existing.updatedAt,
        };
      }
    }
    if (changed) writeStorageJson(QUIZ_KEY, mergedQuizzes);
  }

  // 4. Chapters Read Progress
  const chapters = readStorageJson<ChapterReadRecord[]>(CHAPTERS_KEY, []);
  if (chapters.length > 0) {
    let changed = false;
    const byKey = new Map<string, ChapterReadRecord>();
    for (const rec of chapters) {
      const target = resolveTarget(rec.bookId);
      const bookId = target ?? rec.bookId;
      const key = `${bookId}:${rec.chapterKey}`;
      if (target) {
        changed = true;
        summary.chaptersMigrated++;
      }
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          ...rec,
          key,
          bookId,
          bookTitle: metaMap[bookId]?.title ?? rec.bookTitle,
        });
      } else {
        byKey.set(key, {
          ...existing,
          completed: existing.completed || rec.completed,
          totalChapters: Math.max(existing.totalChapters, rec.totalChapters),
          firstReadAt:
            rec.firstReadAt < existing.firstReadAt ? rec.firstReadAt : existing.firstReadAt,
          lastReadAt: rec.lastReadAt > existing.lastReadAt ? rec.lastReadAt : existing.lastReadAt,
        });
      }
    }
    if (changed) writeStorageJson(CHAPTERS_KEY, Array.from(byKey.values()));
  }

  // 5. Favorites
  const favs = readStorageJson<FavoriteBook[]>(FAVORITES_KEY, []);
  if (favs.length > 0) {
    let changed = false;
    const byId = new Map<number, FavoriteBook>();
    for (const fav of favs) {
      const target = resolveTarget(fav.id);
      const id = target ?? fav.id;
      if (target) {
        changed = true;
        summary.favoritesMigrated++;
      }
      const meta = metaMap[id];
      const existing = byId.get(id);
      if (!existing) {
        byId.set(id, {
          ...fav,
          id,
          title: meta?.title ?? fav.title,
          authors: meta?.authors ?? fav.authors,
          cover: meta?.cover !== undefined ? meta.cover : fav.cover,
          subjects: meta?.subjects ?? fav.subjects,
        });
      } else {
        byId.set(id, {
          ...existing,
          addedAt: fav.addedAt < existing.addedAt ? fav.addedAt : existing.addedAt,
        });
      }
    }
    if (changed) writeStorageJson(FAVORITES_KEY, Array.from(byId.values()));
  }

  // 6. Custom Collections
  const collections = readStorageJson<CustomCollection[]>(COLLECTIONS_KEY, []);
  if (collections.length > 0) {
    let anyChanged = false;
    const nextCols = collections.map((col) => {
      let colChanged = false;
      const byId = new Map<number, CustomCollection["books"][number]>();
      for (const ref of col.books) {
        const target = resolveTarget(ref.id);
        const id = target ?? ref.id;
        if (target) colChanged = true;
        const meta = metaMap[id];
        if (!byId.has(id)) {
          byId.set(id, {
            ...ref,
            id,
            title: meta?.title ?? ref.title,
            authors: meta?.authors ?? ref.authors,
            cover: meta?.cover !== undefined ? meta.cover : ref.cover,
            subjects: meta?.subjects ?? ref.subjects,
          });
        }
      }
      if (!colChanged) return col;
      anyChanged = true;
      summary.collectionsUpdated++;
      return {
        ...col,
        books: Array.from(byId.values()),
        updatedAt: new Date().toISOString(),
      };
    });
    if (anyChanged) writeStorageJson(COLLECTIONS_KEY, nextCols);
  }

  // 7. TTS Resume Position
  const ttsMap = readStorageJson<Record<string, TtsResumePosition>>(TTS_RESUME_KEY, {});
  if (Object.keys(ttsMap).length > 0) {
    let changed = false;
    const nextTts: Record<string, TtsResumePosition> = {};
    for (const pos of Object.values(ttsMap)) {
      const target = resolveTarget(pos.bookId);
      const bookId = target ?? pos.bookId;
      const key = String(bookId);
      if (target) {
        changed = true;
        summary.ttsMigrated++;
      }
      const existing = nextTts[key];
      if (!existing || pos.updatedAt > existing.updatedAt) {
        nextTts[key] = { ...pos, bookId };
      }
    }
    if (changed) writeStorageJson(TTS_RESUME_KEY, nextTts);
  }

  // 8. Demo Account State (shelves, reading progress, bookmarks, reading sessions)
  try {
    const hasDemoStorage =
      typeof window !== "undefined" && Boolean(window.localStorage.getItem(DEMO_STORAGE_KEY));
    if (hasDemoStorage) {
      const demo = getDemoState();
      let demoChanged = false;

      // Migrate user_books keeping highest shelf priority (completed > reading > want > saved)
      const booksById = new Map<number, Record<string, unknown>>();
      for (const row of demo.user_books) {
        const rawId = Number(row["book_id"]);
        const target = resolveTarget(rawId);
        const bookId = target ?? rawId;
        if (target) {
          demoChanged = true;
          summary.demoRowsMigrated++;
        }
        const meta = metaMap[bookId];
        const normalizedRow = target
          ? {
              ...row,
              book_id: bookId,
              title: meta?.title ?? row["title"],
              authors: meta?.authors ?? row["authors"],
            }
          : { ...row };
        const existing = booksById.get(bookId);
        if (!existing) {
          booksById.set(bookId, normalizedRow);
        } else {
          const prevP = SHELF_PRIORITY[String(existing["status"])] ?? 0;
          const nextP = SHELF_PRIORITY[String(normalizedRow["status"])] ?? 0;
          if (nextP > prevP) {
            booksById.set(bookId, { ...existing, ...normalizedRow, id: existing["id"] });
          }
        }
      }

      // Migrate reading_progress preserving highest percent and completed_at
      const progById = new Map<number, Record<string, unknown>>();
      for (const row of demo.reading_progress) {
        const rawId = Number(row["book_id"]);
        const target = resolveTarget(rawId);
        const bookId = target ?? rawId;
        if (target) {
          demoChanged = true;
          summary.demoRowsMigrated++;
        }
        const meta = metaMap[bookId];
        const normalizedRow = target
          ? {
              ...row,
              book_id: bookId,
              title: meta?.title ?? row["title"],
              authors: meta?.authors ?? row["authors"],
            }
          : { ...row };
        const existing = progById.get(bookId);
        if (!existing) {
          progById.set(bookId, normalizedRow);
        } else {
          const bestPct = Math.max(
            Number(existing["percent"] ?? 0),
            Number(normalizedRow["percent"] ?? 0),
          );
          const pickNewerPct =
            Number(normalizedRow["percent"] ?? 0) > Number(existing["percent"] ?? 0);
          progById.set(bookId, {
            ...(pickNewerPct ? normalizedRow : existing),
            book_id: bookId,
            percent: bestPct,
            completed_at: existing["completed_at"] ?? normalizedRow["completed_at"] ?? null,
            last_read_at:
              String(normalizedRow["last_read_at"] ?? "") > String(existing["last_read_at"] ?? "")
                ? normalizedRow["last_read_at"]
                : existing["last_read_at"],
          });
        }
      }

      // Migrate bookmarks cleanly without removing any bookmark
      const nextBookmarks = demo.bookmarks.map((bm) => {
        const target = resolveTarget(Number(bm["book_id"]));
        if (!target) return bm;
        demoChanged = true;
        summary.demoRowsMigrated++;
        return {
          ...bm,
          book_id: target,
          title: metaMap[target]?.title ?? bm["title"],
        };
      });

      // Migrate reading_sessions so reading minutes per book remain intact
      const nextSessions = demo.reading_sessions.map((s) => {
        const target = resolveTarget(Number(s["book_id"]));
        if (!target) return s;
        demoChanged = true;
        summary.demoRowsMigrated++;
        return { ...s, book_id: target };
      });

      if (demoChanged) {
        demo.user_books = Array.from(booksById.values());
        demo.reading_progress = Array.from(progById.values());
        demo.bookmarks = nextBookmarks;
        demo.reading_sessions = nextSessions;
        saveDemoState(demo);
      }
    }
  } catch {
    /* ignore if demo state unavailable */
  }

  return summary;
}

type DbLike = {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: any) => any;
};

/**
 * Safely migrates signed-in user rows (shelves, reading_progress, bookmarks) by upserting/updating
 * the canonical primary record FIRST and only removing superseded duplicate pointers afterward.
 */
export async function migrateAccountDatabaseReferences(
  db: DbLike,
  mapping: Record<number, number>,
  metadataByPrimaryId?: Record<number, BookMigrationMetadata>,
): Promise<boolean> {
  const resolveTarget = buildTargetResolver(mapping);
  const { data: authData } = await db.auth.getUser();
  const userId = authData.user?.id;
  if (!userId) return false;

  let changed = false;

  // 1. Migrate user_books safely
  const { data: shelfRows } = await db.from("user_books").select("*").eq("user_id", userId);
  if (Array.isArray(shelfRows) && shelfRows.length > 0) {
    const byBookId = new Map<number, Record<string, unknown>>();
    for (const row of shelfRows) {
      byBookId.set(Number(row.book_id), row);
    }
    for (const row of shelfRows) {
      const dupId = Number(row.book_id);
      const primaryId = resolveTarget(dupId);
      if (!primaryId) continue;
      const existingPrimary = byBookId.get(primaryId);
      const bestStatus =
        existingPrimary &&
        (SHELF_PRIORITY[String(existingPrimary.status)] ?? 0) >=
          (SHELF_PRIORITY[String(row.status)] ?? 0)
          ? String(existingPrimary.status)
          : String(row.status);
      const meta = metadataByPrimaryId?.[primaryId];
      const { error: upsertErr } = await db.from("user_books").upsert(
        {
          user_id: userId,
          book_id: primaryId,
          title: meta?.title ?? existingPrimary?.title ?? row.title,
          authors: meta?.authors ?? existingPrimary?.authors ?? row.authors,
          cover_url:
            meta?.cover !== undefined ? meta.cover : (existingPrimary?.cover_url ?? row.cover_url),
          subjects: meta?.subjects ?? existingPrimary?.subjects ?? row.subjects,
          status: bestStatus,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,book_id" },
      );
      if (!upsertErr) {
        await db.from("user_books").delete().eq("user_id", userId).eq("book_id", dupId);
        changed = true;
      }
    }
  }

  // 2. Migrate reading_progress safely (highest percent & completed_at preserved before delete)
  const { data: progRows } = await db.from("reading_progress").select("*").eq("user_id", userId);
  if (Array.isArray(progRows) && progRows.length > 0) {
    const byBookId = new Map<number, Record<string, unknown>>();
    for (const row of progRows) {
      byBookId.set(Number(row.book_id), row);
    }
    for (const row of progRows) {
      const dupId = Number(row.book_id);
      const primaryId = resolveTarget(dupId);
      if (!primaryId) continue;
      const existingPrimary = byBookId.get(primaryId);
      const dupPct = Number(row.percent ?? 0);
      const priPct = Number(existingPrimary?.percent ?? 0);
      const pickDup = dupPct > priPct;
      const meta = metadataByPrimaryId?.[primaryId];
      const { error: upsertErr } = await db.from("reading_progress").upsert(
        {
          user_id: userId,
          book_id: primaryId,
          title: meta?.title ?? existingPrimary?.title ?? row.title,
          authors: meta?.authors ?? existingPrimary?.authors ?? row.authors,
          cover_url:
            meta?.cover !== undefined ? meta.cover : (existingPrimary?.cover_url ?? row.cover_url),
          page: pickDup ? row.page : (existingPrimary?.page ?? row.page),
          total_pages: pickDup
            ? row.total_pages
            : (existingPrimary?.total_pages ?? row.total_pages),
          percent: Math.max(dupPct, priPct),
          completed_at: existingPrimary?.completed_at ?? row.completed_at ?? null,
          last_read_at:
            String(row.last_read_at ?? "") > String(existingPrimary?.last_read_at ?? "")
              ? row.last_read_at
              : (existingPrimary?.last_read_at ?? row.last_read_at),
        },
        { onConflict: "user_id,book_id" },
      );
      if (!upsertErr) {
        await db.from("reading_progress").delete().eq("user_id", userId).eq("book_id", dupId);
        changed = true;
      }
    }
  }

  // 3. Remap bookmarks in-place to primaryId (zero deletion)
  const { data: bookmarkRows } = await db.from("bookmarks").select("*").eq("user_id", userId);
  if (Array.isArray(bookmarkRows) && bookmarkRows.length > 0) {
    for (const bm of bookmarkRows) {
      const primaryId = resolveTarget(Number(bm.book_id));
      if (!primaryId || !bm.id) continue;
      const meta = metadataByPrimaryId?.[primaryId];
      await db
        .from("bookmarks")
        .update({
          book_id: primaryId,
          ...(meta?.title ? { title: meta.title } : {}),
        })
        .eq("id", bm.id);
      changed = true;
    }
  }

  return changed;
}
