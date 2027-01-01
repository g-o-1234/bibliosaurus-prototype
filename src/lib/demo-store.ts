import type { Database } from "@/integrations/supabase/types";
import { demoCatalog } from "./demo-catalog";
import {
  DEFAULT_DEMO_ACCOUNT_ID,
  getActiveAccount,
  getActiveStorageScopeId,
  isGuestPrivateSessionActive,
  scopedStorageGet,
  scopedStorageRemove,
  scopedStorageSet,
} from "./account-switcher";
import { PREHISTORIC_CREATURES } from "./prehistoric-creatures";
import { MAP_DISCOVERY_ACTIVITIES } from "./prehistoric-exploration";
import { EXPLORATION_BADGES, EXPLORATION_REWARD_AMOUNTS } from "./prehistoric-progression";

type Tables = Database["public"]["Tables"];
type Table = keyof Tables;
type Row = Record<string, unknown>;
export const DEMO_USER_ID = "demo-reader";
export const DEMO_STORAGE_KEY = "bibliosaurus-demo-v1";
type State = Record<Table, Row[]>;
const stamp = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString();

export function createDemoState(): State {
  const now = stamp();
  const books = [
    [11, "Alice's Adventures in Wonderland", "Lewis Carroll", "reading", 34, "Fantasy"],
    [120, "Treasure Island", "Robert Louis Stevenson", "reading", 18, "Adventure"],
    [55, "The Wonderful Wizard of Oz", "L. Frank Baum", "completed", 100, "Fantasy"],
    [16, "Peter Pan", "J. M. Barrie", "completed", 100, "Children's stories"],
    [113, "The Secret Garden", "Frances Hodgson Burnett", "want", 0, "Children's stories"],
    [236, "The Jungle Book", "Rudyard Kipling", "saved", 0, "Animals"],
  ];
  const shelves = books.map(([book_id, title, authors, status, , genre], i) => ({
    id: `book-${book_id}`,
    user_id: DEMO_USER_ID,
    book_id,
    title,
    authors,
    status,
    cover_url: null,
    subjects: [genre],
    created_at: day(14),
    updated_at: day(i),
  }));
  const progress = books
    .filter((b) => Number(b[4]) > 0)
    .map(([book_id, title, authors, status, percent], i) => ({
      user_id: DEMO_USER_ID,
      book_id,
      title,
      authors,
      cover_url: null,
      page: status === "completed" ? 79 : book_id === 11 ? 8 : 5,
      total_pages: 80,
      percent,
      completed_at: status === "completed" ? day(i + 2) : null,
      last_read_at: day(i),
    }));
  return {
    ...demoCatalog,
    profiles: [
      {
        id: DEMO_USER_ID,
        display_name: "StarReader",
        preferred_language: "en",
        onboarded: true,
        eggs: 185,
        energy: 120,
        xp: 340,
        total_eggs_earned: 260,
        active_dinosaur_id: "demo-sprout",
        created_at: day(21),
        updated_at: now,
      },
    ],
    user_books: shelves,
    reading_progress: progress,
    user_dinosaurs: [
      {
        id: "demo-sprout",
        user_id: DEMO_USER_ID,
        species_id: "sproutling",
        nickname: "Sprout",
        xp: 185,
        skin_id: "skin_sunset",
        created_at: day(21),
      },
      {
        id: "demo-ember",
        user_id: DEMO_USER_ID,
        species_id: "emberwing",
        nickname: "Ember",
        xp: 65,
        skin_id: null,
        created_at: day(7),
      },
    ],
    dinosaur_inventory: ["sproutling", "emberwing", "skin_sunset"].map((collectible_id) => ({
      user_id: DEMO_USER_ID,
      collectible_id,
      acquired_at: day(7),
    })),
    reading_streaks: [
      {
        user_id: DEMO_USER_ID,
        current_streak: 5,
        longest_streak: 7,
        last_read_date: now.slice(0, 10),
      },
    ],
    bookmarks: [
      {
        id: "demo-bookmark",
        user_id: DEMO_USER_ID,
        book_id: 11,
        title: "Alice's Adventures in Wonderland",
        page: 8,
        label: "Down the rabbit-hole",
        created_at: day(1),
      },
    ],
    reading_sessions: Array.from({ length: 12 }, (_, i) => ({
      id: `history-${i}`,
      user_id: DEMO_USER_ID,
      book_id: [11, 120, 55, 16][i % 4],
      genre: ["Fantasy", "Adventure", "Fantasy", "Children's stories"][i % 4],
      started_at: day(Math.floor(i / 2)),
      ended_at: day(Math.floor(i / 2)),
      active_seconds: 600 + (i % 3) * 120,
      pages_read: 8 + (i % 5),
      verified: true,
      eggs_awarded: 4,
    })),
    user_achievements: [
      "first_session",
      "sessions_10",
      "minutes_30",
      "minutes_120",
      "first_book",
      "streak_3",
      "streak_7",
      "genres_3",
    ].map((achievement_id) => ({ user_id: DEMO_USER_ID, achievement_id, earned_at: day(3) })),
    reward_transactions: [
      {
        id: "reward-1",
        user_id: DEMO_USER_ID,
        currency: "eggs",
        amount: 50,
        reason: 'Finished "Peter Pan"',
        ref: "book:16",
        created_at: day(3),
      },
      {
        id: "reward-2",
        user_id: DEMO_USER_ID,
        currency: "eggs",
        amount: 4,
        reason: "Verified reading session",
        ref: "session:history-0",
        created_at: now,
      },
    ],
  } as State;
}

function createEmptyAccountState(accountId: string, displayName: string): State {
  const now = stamp();
  const dinoId = `${accountId}-sprout`;
  return {
    ...demoCatalog,
    profiles: [
      {
        id: accountId,
        display_name: displayName || "Reader",
        preferred_language: "en",
        onboarded: true,
        eggs: 0,
        energy: 0,
        xp: 0,
        total_eggs_earned: 0,
        active_dinosaur_id: dinoId,
        created_at: now,
        updated_at: now,
      },
    ],
    user_books: [],
    reading_progress: [],
    user_dinosaurs: [
      {
        id: dinoId,
        user_id: accountId,
        species_id: "sproutling",
        nickname: "Sprout",
        xp: 0,
        skin_id: null,
        created_at: now,
      },
    ],
    dinosaur_inventory: [
      {
        user_id: accountId,
        collectible_id: "sproutling",
        acquired_at: now,
      },
    ],
    reading_streaks: [
      {
        user_id: accountId,
        current_streak: 0,
        longest_streak: 0,
        last_read_date: null,
      },
    ],
    bookmarks: [],
    reading_sessions: [],
    user_achievements: [],
    reward_transactions: [],
  } as State;
}

let cached: State | undefined;
let cachedScope: string | undefined;

function currentUserId(): string {
  const scope = getActiveStorageScopeId();
  return scope === DEFAULT_DEMO_ACCOUNT_ID ? DEMO_USER_ID : scope;
}

export function getDemoState(): State {
  const scope = getActiveStorageScopeId();
  if (typeof window === "undefined") return createDemoState();
  if (!cached || cachedScope !== scope) {
    cachedScope = scope;
    cached = undefined;
    try {
      const raw =
        scopedStorageGet(DEMO_STORAGE_KEY, scope) ??
        (scope === DEFAULT_DEMO_ACCOUNT_ID ? sessionStorage.getItem(DEMO_STORAGE_KEY) : null);
      if (raw) cached = JSON.parse(raw) as State;
    } catch {
      /* storage may be unavailable */
    }
    if (!cached) {
      if (scope === DEFAULT_DEMO_ACCOUNT_ID) {
        cached = createDemoState();
      } else {
        const active = getActiveAccount();
        cached = createEmptyAccountState(scope, active?.displayName ?? "Reader");
      }
    }
  }
  return cached;
}

export function saveDemoState(state: State) {
  if (typeof window === "undefined") return;
  const scope = getActiveStorageScopeId();
  cached = state;
  cachedScope = scope;
  const serialized = JSON.stringify(state);
  try {
    scopedStorageSet(DEMO_STORAGE_KEY, serialized, scope);
  } catch {
    /* keep memory persistence */
  }
  if (scope === DEFAULT_DEMO_ACCOUNT_ID && !isGuestPrivateSessionActive()) {
    try {
      sessionStorage.setItem(DEMO_STORAGE_KEY, serialized);
    } catch {
      /* keep memory persistence */
    }
  }
}

export function resetDemoState() {
  const scope = getActiveStorageScopeId();
  cached = undefined;
  cachedScope = undefined;
  if (typeof window !== "undefined") {
    try {
      scopedStorageRemove(DEMO_STORAGE_KEY, scope);
    } catch {
      /* ignore */
    }
    if (scope === DEFAULT_DEMO_ACCOUNT_ID) {
      try {
        sessionStorage.removeItem(DEMO_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
  }
}

export function clearDemoStateCache() {
  cached = undefined;
  cachedScope = undefined;
}

class DemoQuery {
  private filters: ((row: Row) => boolean)[] = [];
  private mode = "select";
  private payload: Row[] = [];
  private single = false;
  private sort?: { key: string; ascending: boolean };
  private max = Infinity;
  private conflict = "id";
  constructor(private table: Table) {}
  select(_columns?: string) {
    return this;
  }
  eq(key: string, value: unknown) {
    this.filters.push((r) => r[key] === value);
    return this;
  }
  not(key: string, _op: string, value: unknown) {
    this.filters.push((r) => r[key] !== value);
    return this;
  }
  order(key: string, opts?: { ascending?: boolean }) {
    this.sort = { key, ascending: opts?.ascending !== false };
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  maybeSingle() {
    this.single = true;
    return this;
  }
  insert(data: Row | Row[]) {
    this.mode = "insert";
    this.payload = Array.isArray(data) ? data : [data];
    return this;
  }
  upsert(data: Row, opts?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = [data];
    this.conflict = opts?.onConflict ?? "id";
    return this;
  }
  update(data: Row) {
    this.mode = "update";
    this.payload = [data];
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  async then(
    resolve: (value: { data: Row[] | Row | null; error: null }) => unknown,
    reject?: (reason: unknown) => unknown,
  ) {
    try {
      const state = getDemoState();
      let rows = state[this.table];
      const matches = (r: Row) => this.filters.every((f) => f(r));
      if (this.mode === "delete") state[this.table] = rows.filter((r) => !matches(r));
      if (this.mode === "update")
        rows
          .filter(matches)
          .forEach((r) => Object.assign(r, this.payload[0], { updated_at: stamp() }));
      if (this.mode === "insert" || this.mode === "upsert")
        for (const data of this.payload) {
          const keys = this.conflict.split(",");
          const existing =
            this.mode === "upsert"
              ? rows.find((r) => keys.every((k) => r[k] === data[k]))
              : undefined;
          if (existing) Object.assign(existing, data);
          else rows.push({ id: id(), created_at: stamp(), completed_at: null, ...data });
        }
      if (this.mode !== "select") saveDemoState(state);
      rows = state[this.table].filter(matches);
      const sort = this.sort;
      if (sort)
        rows = [...rows].sort(
          (a, b) =>
            String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true }) *
            (sort.ascending ? 1 : -1),
        );
      rows = rows.slice(0, this.max);
      return resolve({
        data: this.single ? (rows[0] ?? null) : rows.map((r) => ({ ...r })),
        error: null,
      });
    } catch (e) {
      if (reject) return reject(e);
      throw e;
    }
  }
}

export function runDemoAction(name: string, args: Record<string, unknown>) {
  // Mutations are atomic: rejected actions never spend demo balances.
  const state: State = JSON.parse(JSON.stringify(getDemoState()));
  const profile = state.profiles[0];
  if (!profile) throw new Error("Demo profile unavailable");
  const rule = (key: string) =>
    Number(state.reward_rules.find((r) => r["key"] === key)?.["value"] ?? 0);
  const record = (currency: string, amount: number, reason: string, ref: string = id()) => {
    const nextBalance = Number(profile[currency]) + amount;
    if ((currency === "energy" || currency === "eggs") && nextBalance < 0) {
      throw new Error(currency === "energy" ? "Not enough Fossil Energy" : "Not enough Dino Eggs");
    }
    profile[currency] = nextBalance;
    if (currency === "eggs" && amount > 0)
      profile["total_eggs_earned"] = Number(profile["total_eggs_earned"]) + amount;
    state.reward_transactions.unshift({
      id: id(),
      user_id: DEMO_USER_ID,
      currency,
      amount,
      reason,
      ref,
      created_at: stamp(),
    });
  };
  const positive = (value: unknown) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1) throw new Error("Choose a positive whole number");
    return n;
  };
  const activeDino = () => {
    const d = state.user_dinosaurs.find((d) => d["id"] === profile["active_dinosaur_id"]);
    if (!d) throw new Error("No active dinosaur");
    return d;
  };
  const achievements = () => {
    const sessions = state.reading_sessions.filter((s) => s["verified"]);
    const passedQuizzes = state.reward_transactions.filter((t) =>
      String(t["ref"] ?? "").startsWith("quiz-pass:"),
    ).length;
    const completedBookIds = new Set<unknown>([
      ...state.reading_progress.filter((p) => p["completed_at"]).map((p) => p["book_id"]),
      ...state.user_books.filter((b) => b["status"] === "completed").map((b) => b["book_id"]),
    ]);
    const metrics: Record<string, number> = {
      sessions: sessions.length,
      minutes: Math.floor(sessions.reduce((a, s) => a + Number(s["active_seconds"]), 0) / 60),
      books: completedBookIds.size,
      streak: Number(state.reading_streaks[0]?.["longest_streak"] ?? 0),
      genres: new Set(sessions.map((s) => s["genre"])).size,
      quizzes: passedQuizzes,
    };
    const earned = state.achievements.filter(
      (a) =>
        !state.user_achievements.some((u) => u["achievement_id"] === a["id"]) &&
        (metrics[String(a["metric"])] ?? 0) >= Number(a["threshold"]),
    );
    earned.forEach((a) => {
      state.user_achievements.push({
        user_id: DEMO_USER_ID,
        achievement_id: a["id"],
        earned_at: stamp(),
      });
      record("eggs", Number(a["reward_eggs"]), `Achievement: ${a["name"]}`);
    });
    return earned;
  };
  let result: unknown = { ok: true };
  if (name === "convert_eggs") {
    const n = positive(args["p_eggs"]);
    if (n > Number(profile["eggs"])) throw new Error("Not enough Dino Eggs");
    record("eggs", -n, "Converted to Fossil Energy");
    record("energy", n * rule("energy_per_egg"), "Converted from Dino Eggs");
    result = { energy_gained: n * rule("energy_per_egg") };
  } else if (name === "feed_dinosaur") {
    const n = positive(args["p_energy"]);
    if (n > Number(profile["energy"])) throw new Error("Not enough Fossil Energy");
    const dino = activeDino();
    record("energy", -n, "Fed your dinosaur");
    dino["xp"] = Number(dino["xp"]) + n * rule("dino_xp_per_energy");
    result = { xp: dino["xp"] };
  } else if (name === "unlock_collectible") {
    const c = state.collectibles.find((c) => c["id"] === args["p_collectible_id"]);
    if (!c) throw new Error("Unknown collectible");
    const cost = Number(c["cost_energy"]);
    if (!Number.isFinite(cost) || cost < 0) throw new Error("Invalid Fossil Energy cost");
    if (state.dinosaur_inventory.some((i) => i["collectible_id"] === c["id"]))
      throw new Error("You already own this");
    const unlockRef = `unlock:${c["id"]}`;
    if (state.reward_transactions.some((t) => t["ref"] === unlockRef))
      throw new Error("You already own this");
    if (cost > 0) {
      if (Number(profile["energy"]) < cost) throw new Error("Not enough Fossil Energy");
      record("energy", -cost, `Unlocked ${c["name"]}`, unlockRef);
    }
    state.dinosaur_inventory.push({
      user_id: DEMO_USER_ID,
      collectible_id: c["id"],
      acquired_at: stamp(),
    });
    if (c["kind"] === "species")
      state.user_dinosaurs.push({
        id: id(),
        user_id: DEMO_USER_ID,
        species_id: c["id"],
        nickname: c["name"],
        xp: 0,
        skin_id: null,
        created_at: stamp(),
      });
  } else if (name === "set_active_dinosaur" || name === "equip_skin") {
    const dino = state.user_dinosaurs.find((d) => d["id"] === args["p_dinosaur_id"]);
    if (!dino) throw new Error("Dinosaur not found");
    if (name === "set_active_dinosaur") profile["active_dinosaur_id"] = dino["id"];
    else {
      if (
        args["p_skin_id"] &&
        !state.dinosaur_inventory.some(
          (i) =>
            i["collectible_id"] === args["p_skin_id"] &&
            state.collectibles.some((c) => c["id"] === i["collectible_id"] && c["kind"] === "skin"),
        )
      )
        throw new Error("You do not own this skin");
      dino["skin_id"] = args["p_skin_id"];
    }
  } else if (name === "start_reading_session") {
    const sid = id();
    state.reading_sessions.push({
      id: sid,
      user_id: DEMO_USER_ID,
      book_id: args["p_book_id"],
      genre: args["p_genre"],
      started_at: stamp(),
      ended_at: null,
      active_seconds: 0,
      pages_read: 0,
      verified: false,
      eggs_awarded: 0,
    });
    result = sid;
  } else if (name === "finish_reading_session") {
    const s = state.reading_sessions.find((s) => s["id"] === args["p_session_id"]);
    if (!s) throw new Error("Session not found");
    if (s["ended_at"]) return { verified: s["verified"], eggs: 0, achievements: [] };
    const seconds = Math.max(
      0,
      Math.min(
        Number(args["p_active_seconds"]) || 0,
        Math.floor((Date.now() - Date.parse(String(s["started_at"]))) / 1000),
      ),
    );
    const pages = Math.max(0, Math.min(Number(args["p_pages_read"]) || 0, 500));
    const verified = seconds >= rule("session_min_seconds") && pages >= rule("session_min_pages");
    const today = stamp().slice(0, 10);
    const used = state.reading_sessions
      .filter((s) => String(s["ended_at"]).startsWith(today))
      .reduce((a, s) => a + Number(s["eggs_awarded"]), 0);
    const eggs = verified
      ? Math.max(
          0,
          Math.min(
            rule("session_max_eggs"),
            rule("session_base_eggs") +
              Math.floor((seconds - rule("session_min_seconds")) / 300) *
                rule("eggs_per_extra_5_min"),
            rule("daily_session_egg_cap") - used,
          ),
        )
      : 0;
    Object.assign(s, {
      ended_at: stamp(),
      active_seconds: seconds,
      pages_read: pages,
      verified,
      eggs_awarded: eggs,
    });
    if (verified) {
      record("eggs", eggs, "Verified reading session");
      record("xp", Math.floor(seconds / 60) * rule("xp_per_minute"), "Reading time");
      const dino = activeDino();
      dino["xp"] = Number(dino["xp"]) + Math.floor(seconds / 60) * rule("dino_xp_per_minute");
      const streak = state.reading_streaks[0];
      if (streak && streak["last_read_date"] !== today) {
        const yesterday = day(1).slice(0, 10);
        streak["current_streak"] =
          streak["last_read_date"] === yesterday ? Number(streak["current_streak"]) + 1 : 1;
        streak["longest_streak"] = Math.max(
          Number(streak["longest_streak"]),
          Number(streak["current_streak"]),
        );
        streak["last_read_date"] = today;
        const bonus = rule(`streak_${streak["current_streak"]}_bonus`);
        if (bonus) record("eggs", bonus, "Reading streak bonus");
      }
    }
    result = { verified, eggs, achievements: achievements() };
  } else if (name === "complete_book") {
    const p = state.reading_progress.find((p) => p["book_id"] === args["p_book_id"]);
    if (!p || Number(p["percent"]) < rule("book_complete_min_percent"))
      return { ok: false, reason: "Keep reading — you need to reach the end of the book first." };
    const seconds = state.reading_sessions
      .filter((s) => s["book_id"] === args["p_book_id"] && s["verified"])
      .reduce((a, s) => a + Number(s["active_seconds"]), 0);
    if (seconds < rule("book_complete_min_seconds"))
      return { ok: false, reason: "Lex needs to see a bit more reading time on this book first." };
    const eggs = p["completed_at"] ? 0 : rule("book_complete_eggs");
    p["completed_at"] ??= stamp();
    const book = state.user_books.find((b) => b["book_id"] === p["book_id"]);
    if (book) book["status"] = "completed";
    if (eggs) record("eggs", eggs, `Finished "${p["title"]}"`);
    result = { ok: true, eggs, achievements: achievements() };
  } else if (name === "submit_quiz") {
    const bookId = Number(args["p_book_id"]);
    const chapterKey = String(args["p_chapter_key"] ?? "0");
    const chapterTitle = String(args["p_chapter_title"] ?? "Chapter quiz").slice(0, 60);
    const score = Math.max(0, Number(args["p_score"]) || 0);
    const total = Math.max(1, Number(args["p_total"]) || 1);
    const percent = Math.round((score / total) * 100);
    const minPercent = rule("quiz_min_percent") || 67;
    const passed = percent >= minPercent;
    const today = stamp().slice(0, 10);
    const dailyCap = rule("quiz_daily_cap") || 3;
    const rewardedToday = state.reward_transactions.filter(
      (t) =>
        String(t["ref"] ?? "").startsWith("quiz-part:") &&
        String(t["created_at"]).startsWith(today),
    ).length;

    const partRef = `quiz-part:${bookId}:${chapterKey}`;
    const passRef = `quiz-pass:${bookId}:${chapterKey}`;
    const alreadyParticipated = state.reward_transactions.some((t) => t["ref"] === partRef);
    const alreadyPassed = state.reward_transactions.some((t) => t["ref"] === passRef);

    let energyEarned = 0;
    let eggsEarned = 0;

    if (!alreadyParticipated && rewardedToday < dailyCap + 5) {
      energyEarned += 3;
      record("energy", 3, `Quiz participation (${chapterTitle})`, partRef);
    }

    if (passed && !alreadyPassed && rewardedToday < dailyCap + 5) {
      energyEarned += 6;
      record("energy", 6, `Quiz mastery (${chapterTitle})`, passRef);
      const quizEggs = rule("quiz_eggs") || 5;
      if (quizEggs > 0) {
        eggsEarned = quizEggs;
        record(
          "eggs",
          quizEggs,
          `Passed quiz: ${chapterTitle}`,
          `quiz-eggs:${bookId}:${chapterKey}`,
        );
      }
    }

    result = {
      passed,
      percent,
      energy: energyEarned,
      eggs: eggsEarned,
      achievements: achievements(),
    };
  } else if (name === "claim_map_reward") {
    const kind = String(args["p_kind"] ?? "");
    const refId = String(args["p_ref_id"] ?? "");
    const label = String(args["p_label"] ?? "Prehistoric discovery").slice(0, 80);

    let currency: "energy" | "eggs" = "energy";
    let amount = 0;
    let txRef = "";

    if (kind === "creature") {
      if (!PREHISTORIC_CREATURES.some((c) => c.id === refId)) {
        throw new Error("Unknown prehistoric creature");
      }
      // Discovering or clicking a creature on a prehistoric map must never award Fossil Energy.
      return { awarded: false, currency: "energy", amount: 0, ref: `map-discovery:${refId}` };
    } else if (kind === "activity") {
      if (!MAP_DISCOVERY_ACTIVITIES.some((a) => a.id === refId)) {
        throw new Error("Unknown discovery activity");
      }
      currency = "energy";
      amount = EXPLORATION_REWARD_AMOUNTS.activityCompletionEnergy;
      txRef = `map-activity:${refId}`;
    } else if (kind === "badge") {
      if (!EXPLORATION_BADGES.some((b) => b.id === refId)) {
        throw new Error("Unknown exploration badge");
      }
      currency = "eggs";
      amount = EXPLORATION_REWARD_AMOUNTS.badgeEggs;
      txRef = `map-badge:${refId}`;
    } else {
      throw new Error("Unknown map reward type");
    }

    const alreadyAwarded = state.reward_transactions.some((t) => t["ref"] === txRef);
    if (alreadyAwarded) {
      result = { awarded: false, currency, amount: 0, ref: txRef };
    } else {
      record(currency, amount, label, txRef);
      result = { awarded: true, currency, amount, ref: txRef };
    }
  } else throw new Error(`Unknown demo action: ${name}`);
  profile["updated_at"] = stamp();
  saveDemoState(state);
  return result;
}

export const demoClient = {
  from: (table: Table) => new DemoQuery(table),
  auth: {
    getUser: async () => {
      const active = getActiveAccount();
      const id = currentUserId();
      const displayName = active?.displayName ?? "StarReader";
      return {
        data: { user: { id, user_metadata: { display_name: displayName } } },
        error: null,
      };
    },
  },
  rpc: async (name: string, args: Record<string, unknown>) => {
    try {
      return { data: runDemoAction(name, args), error: null };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : "Action failed" } };
    }
  },
};
