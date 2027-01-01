import { scopedStorageGet, scopedStorageSet } from "./account-switcher";
import { classifyBookInterests, getInterestOption, type InterestId } from "./recommendations";
import {
  getAllAnnotations,
  getChaptersRead,
  getFavorites,
  getQuizHistory,
  getVocabulary,
  type ChapterReadRecord,
  type FavoriteBook,
  type QuizAttemptRecord,
  type VocabEntry,
} from "./guest-store";
import { localLexMemoryAdapter, type LexLearningProfile } from "./lex-memory";

export type ChallengePeriod = "weekly" | "monthly";

export type ChallengeCategory =
  "genre" | "world" | "story" | "vocabulary" | "comprehension" | "reflection";

export type ReadingChallengeDefinition = {
  id: string;
  period: ChallengePeriod;
  category: ChallengeCategory;
  title: string;
  description: string;
  paceNote: string;
  target: number;
  unitLabel: string;
  badgeId: string;
  href: string;
  ctaLabel: string;
};

export type MilestoneBadgeDefinition = {
  id: string;
  category: ChallengeCategory;
  name: string;
  description: string;
  hint: string;
};

export type BookOriginInfo = {
  country: string;
  code: string;
};

export type ChallengeStorageState = {
  version: number;
  joinedByPeriod: Record<string, string[]>;
  awardedBadges: Record<string, string>;
  completedChallenges: Record<string, string>;
  updatedAt: string;
};

export type ChallengeShelfBookInput = {
  book_id: number;
  title: string;
  authors?: string | null;
  subjects?: string[] | null;
  status: string;
  updated_at?: string | null;
};

export type ChallengeProgressInput = {
  book_id: number;
  title: string;
  authors?: string | null;
  percent?: number | null;
  completed_at?: string | null;
  last_read_at?: string | null;
};

export type ChallengeAnnotationInput = {
  bookId: number;
  createdAt: string;
};

export type ChallengeEvaluationInputs = {
  now?: Date | undefined;
  state: ChallengeStorageState;
  userBooks?: ChallengeShelfBookInput[] | undefined;
  progressList?: ChallengeProgressInput[] | undefined;
  favorites?: FavoriteBook[] | undefined;
  chapters?: ChapterReadRecord[] | undefined;
  quizHistory?: Record<string, QuizAttemptRecord> | undefined;
  vocabulary?: VocabEntry[] | undefined;
  annotations?: ChallengeAnnotationInput[] | undefined;
  lexProfile?: LexLearningProfile | null | undefined;
};

export type ComputedChallenge = ReadingChallengeDefinition & {
  periodKey: string;
  daysLeft: number;
  joined: boolean;
  current: number;
  percent: number;
  completed: boolean;
  completedAt: string | null;
  matchedItems: string[];
  badgeName: string;
};

export type ComputedBadge = MilestoneBadgeDefinition & {
  earned: boolean;
  earnedAt: string | null;
};

export type LexChallengeContextPayload = {
  earnedBadges?: string[] | undefined;
  activeChallenges?: Array<{ title: string; progressLabel: string }> | undefined;
};

export type ChallengeEvaluationResult = {
  weekKey: string;
  monthKey: string;
  weekDaysLeft: number;
  monthDaysLeft: number;
  challenges: ComputedChallenge[];
  weeklyChallenges: ComputedChallenge[];
  monthlyChallenges: ComputedChallenge[];
  joinedChallenges: ComputedChallenge[];
  badges: ComputedBadge[];
  earnedBadges: ComputedBadge[];
  newlyEarnedBadgeIds: string[];
  newlyCompletedChallengeKeys: Array<{ key: string; challengeId: string; periodKey: string }>;
  countriesDiscovered: BookOriginInfo[];
  genresExplored: InterestId[];
  completedBooksCount: number;
  lexContext: LexChallengeContextPayload;
};

export const CHALLENGES_STORAGE_KEY_PREFIX = "bibliosaurus:guest:challenges:v1";
const STORAGE_VERSION = 1;

export const READING_CHALLENGES: ReadingChallengeDefinition[] = [
  // Weekly (optional, gentle, mindful pace — zero reading-time or speed-reading targets)
  {
    id: "weekly_word_collector",
    period: "weekly",
    category: "vocabulary",
    title: "Word Collector",
    description: "Save 3 new words you discover while reading or using Ask Lex this week.",
    paceNote: "Pause when a word sparks curiosity.",
    target: 3,
    unitLabel: "words",
    badgeId: "word_collector",
    href: "/lex",
    ctaLabel: "Open Word Notebook",
  },
  {
    id: "weekly_genre_taste",
    period: "weekly",
    category: "genre",
    title: "Genre Taste Test",
    description: "Explore or save a story from a genre you haven't sampled yet this week.",
    paceNote: "A single chapter is enough to test a new world.",
    target: 1,
    unitLabel: "new genre",
    badgeId: "genre_hopper",
    href: "/explore",
    ctaLabel: "Explore genres",
  },
  {
    id: "weekly_thoughtful_chapters",
    period: "weekly",
    category: "story",
    title: "Steady Chapters",
    description: "Read 2 chapters at your own comfortable pace this week.",
    paceNote: "Steady discovery beats rushing.",
    target: 2,
    unitLabel: "chapters",
    badgeId: "steady_explorer",
    href: "/shelf",
    ctaLabel: "Go to My Library",
  },
  {
    id: "weekly_quiz_checkin",
    period: "weekly",
    category: "comprehension",
    title: "Comprehension Check-In",
    description: "Pass 1 chapter quiz to celebrate how well you understood the story.",
    paceNote: "It's okay to reread a tricky page first.",
    target: 1,
    unitLabel: "quiz passed",
    badgeId: "story_thinker",
    href: "/shelf",
    ctaLabel: "Pick a chapter",
  },
  {
    id: "weekly_lex_curiosity",
    period: "weekly",
    category: "reflection",
    title: "Curious Reader",
    description: "Save 2 highlights, notes, or book discussions with Lex this week.",
    paceNote: "Questions make stories stick.",
    target: 2,
    unitLabel: "notes / chats",
    badgeId: "curious_companion",
    href: "/shelf",
    ctaLabel: "Read with Lex",
  },

  // Monthly (optional, broader variety and meaningful milestones)
  {
    id: "monthly_world_reader",
    period: "monthly",
    category: "world",
    title: "World Reader",
    description: "Read or save stories by authors from 2 different countries this month.",
    paceNote: "Travel across cultures one chapter at a time.",
    target: 2,
    unitLabel: "countries",
    badgeId: "world_reader",
    href: "/explore",
    ctaLabel: "Browse world classics",
  },
  {
    id: "monthly_story_finisher",
    period: "monthly",
    category: "story",
    title: "Story Finisher",
    description: "Complete 1 book from start to finish at your own pace this month.",
    paceNote: "No timer — savor the ending.",
    target: 1,
    unitLabel: "book",
    badgeId: "first_finish",
    href: "/shelf",
    ctaLabel: "Continue reading",
  },
  {
    id: "monthly_genre_explorer",
    period: "monthly",
    category: "genre",
    title: "Genre Explorer",
    description: "Read, start, or save books from 2 different genres this month.",
    paceNote: "Mix favorites with something unexpected.",
    target: 2,
    unitLabel: "genres",
    badgeId: "genre_explorer",
    href: "/explore",
    ctaLabel: "Discover new genres",
  },
  {
    id: "monthly_word_bank",
    period: "monthly",
    category: "vocabulary",
    title: "Word Bank Builder",
    description: "Collect 8 new vocabulary words in your notebook this month.",
    paceNote: "Even a couple of words a week adds up.",
    target: 8,
    unitLabel: "words",
    badgeId: "vocab_curator",
    href: "/lex",
    ctaLabel: "Visit Vocabulary",
  },
  {
    id: "monthly_mindful_notes",
    period: "monthly",
    category: "reflection",
    title: "Thoughtful Notes",
    description: "Save 3 highlights, annotations, or chapter discussions with Lex this month.",
    paceNote: "Notice moments that surprised or moved you.",
    target: 3,
    unitLabel: "reflections",
    badgeId: "mindful_reader",
    href: "/shelf",
    ctaLabel: "Open a book",
  },
];

export const MILESTONE_BADGES: MilestoneBadgeDefinition[] = [
  {
    id: "first_finish",
    category: "story",
    name: "Story Finisher",
    description: "Finished a complete book from beginning to end.",
    hint: "Complete any book at your own pace.",
  },
  {
    id: "genre_hopper",
    category: "genre",
    name: "Genre Hopper",
    description: "Stepped outside your usual reads to explore a genre.",
    hint: "Read or save a book from a genre you haven't tried this week.",
  },
  {
    id: "genre_explorer",
    category: "genre",
    name: "Genre Explorer",
    description: "Explored stories across 2 or more different genres.",
    hint: "Read or save books from at least 2 genres.",
  },
  {
    id: "world_reader",
    category: "world",
    name: "Passport Reader",
    description: "Read stories from authors representing 2 or more countries.",
    hint: "Explore classics from authors in different countries.",
  },
  {
    id: "word_collector",
    category: "vocabulary",
    name: "Word Collector",
    description: "Saved 3 or more vocabulary words in your notebook.",
    hint: "Tap unfamiliar words while reading to save them.",
  },
  {
    id: "vocab_curator",
    category: "vocabulary",
    name: "Word Bank Builder",
    description: "Built a personal collection of 8 or more vocabulary words.",
    hint: "Keep saving words that catch your eye.",
  },
  {
    id: "story_thinker",
    category: "comprehension",
    name: "Comprehension Star",
    description: "Passed a chapter quiz by thinking carefully about the text.",
    hint: "Pass any chapter comprehension quiz.",
  },
  {
    id: "steady_explorer",
    category: "story",
    name: "Steady Explorer",
    description: "Read multiple chapters thoughtfully without rushing.",
    hint: "Finish reading 2 chapters at a comfortable pace.",
  },
  {
    id: "curious_companion",
    category: "reflection",
    name: "Lex Explorer",
    description: "Explored story questions or chapters together with Lex.",
    hint: "Ask Lex about a book, character, or tricky passage.",
  },
  {
    id: "mindful_reader",
    category: "reflection",
    name: "Mindful Reader",
    description: "Captured 3 or more reading highlights, notes, or reflections.",
    hint: "Highlight favorite lines or jot down thoughts as you read.",
  },
  {
    id: "challenge_champion",
    category: "comprehension",
    name: "Challenge Finisher",
    description: "Joined and completed an optional weekly or monthly challenge.",
    hint: "Join any optional challenge and reach its goal.",
  },
];

const BADGE_MAP = new Map<string, MilestoneBadgeDefinition>(MILESTONE_BADGES.map((b) => [b.id, b]));

/* ---------- Date & Period Helpers ---------- */

export function getIsoWeekKey(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getPeriodKey(period: ChallengePeriod, date: Date = new Date()): string {
  return period === "weekly" ? getIsoWeekKey(date) : getMonthKey(date);
}

export function getPeriodDateRange(
  period: ChallengePeriod,
  date: Date = new Date(),
): { start: Date; end: Date } {
  if (period === "monthly") {
    const start = new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
  }
  const dayOffset = (date.getDay() + 6) % 7; // Monday = 0
  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - dayOffset,
    0,
    0,
    0,
    0,
  );
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return { start, end };
}

export function getPeriodDaysLeft(period: ChallengePeriod, date: Date = new Date()): number {
  const { end } = getPeriodDateRange(period, date);
  const todayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const endStart = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 0, 0, 0, 0);
  return Math.max(1, Math.round((endStart.getTime() - todayStart.getTime()) / 86_400_000) + 1);
}

function isInPeriod(
  isoDate: string | null | undefined,
  range: { start: Date; end: Date },
): boolean {
  if (!isoDate) return false;
  const time = Date.parse(isoDate);
  if (!Number.isFinite(time)) return false;
  return time >= range.start.getTime() && time <= range.end.getTime();
}

/* ---------- Verified Country / Origin Detection ---------- */

type OriginRule = {
  country: string;
  code: string;
  authorPattern?: RegExp;
  subjectPattern?: RegExp;
};

const ORIGIN_RULES: OriginRule[] = [
  {
    country: "United Kingdom",
    code: "GB",
    authorPattern:
      /\b(carroll,\s*lewis|lewis carroll|barrie,\s*j\.\s*m\.|j\.?\s*m\.?\s*barrie|stevenson,\s*robert louis|robert louis stevenson|kipling,\s*rudyard|rudyard kipling|austen,\s*jane|jane austen|dickens,\s*charles|charles dickens|burnett,\s*frances hodgson|frances hodgson burnett|grahame,\s*kenneth|kenneth grahame|doyle,\s*arthur conan|arthur conan doyle|potter,\s*beatrix|beatrix potter|wilde,\s*oscar|oscar wilde|milne,\s*a\.\s*a\.|nesbit,\s*e\.|edith nesbit|sewell,\s*anna|anna sewell|defoe,\s*daniel|daniel defoe|shelley,\s*mary|mary shelley|wells,\s*h\.\s*g\.|h\.?\s*g\.?\s*wells|bront[eë],\s*(charlotte|emily|anne)|shakespeare,\s*william|william shakespeare)(?=$|[^a-z])/i,
    subjectPattern: /\b(england|english fiction|british|london|victorian)\b/i,
  },
  {
    country: "United States",
    code: "US",
    authorPattern:
      /\b(baum,\s*l\.\s*frank|l\.?\s*frank baum|alcott,\s*louisa may|louisa may alcott|twain,\s*mark|mark twain|london,\s*jack|jack london|melville,\s*herman|herman melville|poe,\s*edgar allan|edgar allan poe|hawthorne,\s*nathaniel|nathaniel hawthorne|porter,\s*eleanor h\.|wiggin,\s*kate douglas|pyle,\s*howard|irving,\s*washington|washington irving|cooper,\s*james fenimore|webster,\s*jean|whittier|emerson,\s*ralph waldo|thoreau,\s*henry david)(?=$|[^a-z])/i,
    subjectPattern: /\b(american fiction|new england|mississippi river|kansas|united states)\b/i,
  },
  {
    country: "Canada",
    code: "CA",
    authorPattern:
      /\b(montgomery,\s*l\.\s*m\.|l\.?\s*m\.?\s*montgomery|lucy maud montgomery|seton,\s*ernest thompson)(?=$|[^a-z])/i,
    subjectPattern: /\b(prince edward island|canada|canadian)\b/i,
  },
  {
    country: "France",
    code: "FR",
    authorPattern:
      /\b(verne,\s*jules|jules verne|dumas,\s*alexandre|alexandre dumas|hugo,\s*victor|victor hugo|perrault,\s*charles|charles perrault|la fontaine|saint-exup[eé]ry|malot,\s*hector|sand,\s*george|beaumont,\s*jeanne-marie|maupassant)\b/i,
    subjectPattern: /\b(french fiction|france|paris)\b/i,
  },
  {
    country: "Germany",
    code: "DE",
    authorPattern:
      /\b(grimm,\s*(jacob|wilhelm)|brothers grimm|hoffmann,\s*e\.\s*t\.\s*a\.|k[aä]stner|goethe|b[uü]rger,\s*gottfried)(?=$|[^a-z])/i,
    subjectPattern: /\b(germany|german fairy tales|german fiction)\b/i,
  },
  {
    country: "Switzerland",
    code: "CH",
    authorPattern: /\b(spyri,\s*johanna|johanna spyri|wyss,\s*johann david)\b/i,
    subjectPattern: /\b(switzerland|swiss alps)\b/i,
  },
  {
    country: "Denmark",
    code: "DK",
    authorPattern: /\b(andersen,\s*h\.\s*c\.|hans christian andersen)(?=$|[^a-z])/i,
    subjectPattern: /\b(danish|denmark)\b/i,
  },
  {
    country: "Italy",
    code: "IT",
    authorPattern: /\b(collodi,\s*carlo|carlo collodi|amicis,\s*edmondo|alighieri,\s*dante)\b/i,
    subjectPattern: /\b(italy|italian fiction|florence|venice)\b/i,
  },
  {
    country: "Russia",
    code: "RU",
    authorPattern:
      /\b(tolstoy,\s*leo|leo tolstoy|dostoevsky,\s*fyodor|chekhov,\s*anton|pushkin,\s*alexander|gogol,\s*nikolai|turgenev,\s*ivan)\b/i,
    subjectPattern: /\b(russian|russia)\b/i,
  },
  {
    country: "Spain",
    code: "ES",
    authorPattern: /\b(cervantes(?:\s+saavedra)?,\s*miguel|miguel de cervantes)\b/i,
    subjectPattern: /\b(spain|spanish fiction)\b/i,
  },
  {
    country: "Ireland",
    code: "IE",
    authorPattern:
      /\b(swift,\s*jonathan|jonathan swift|stoker,\s*bram|bram stoker|yeats,\s*w\.\s*b\.)(?=$|[^a-z])/i,
    subjectPattern: /\b(ireland|irish)\b/i,
  },
  {
    country: "Norway",
    code: "NO",
    authorPattern: /\b(asbj[oø]rnsen|moe,\s*j[oø]rgen|ibsen,\s*henrik)\b/i,
    subjectPattern: /\b(norway|norwegian)\b/i,
  },
  {
    country: "Sweden",
    code: "SE",
    authorPattern: /\b(lagerl[oö]f,\s*selma|selma lagerl[oö]f)\b/i,
    subjectPattern: /\b(sweden|swedish)\b/i,
  },
  {
    country: "Japan",
    code: "JP",
    authorPattern: /\b(ozaki,\s*yei theodora|hearn,\s*lafcadio|natsume,\s*s[oō]seki|akutagawa)\b/i,
    subjectPattern: /\b(japan|japanese)\b/i,
  },
  {
    country: "India",
    code: "IN",
    authorPattern: /\b(tagore,\s*rabindranath|rabindranath tagore|premchand)\b/i,
    subjectPattern: /\b(india|indian folklore|indian tales)\b/i,
  },
  {
    country: "Greece",
    code: "GR",
    authorPattern: /\b(homer|aesop|sophocles|euripides|plato|aristotle|apollodorus)\b/i,
    subjectPattern: /\b(greek mythology|ancient greece|greek fables)\b/i,
  },
  {
    country: "China",
    code: "CN",
    authorPattern: /\b(wu,\s*cheng'en|lu\s*xun|confucius|laozi)\b/i,
    subjectPattern: /\b(china|chinese)\b/i,
  },
  {
    country: "Middle East",
    code: "ME",
    authorPattern: /\b(lang,\s*andrew.*arabian|khayyam,\s*omar)\b/i,
    subjectPattern: /\b(arabian nights|persia|persian|baghdad)\b/i,
  },
  {
    country: "Australia",
    code: "AU",
    authorPattern: /\b(pedley,\s*ethel|turner,\s*ethel|paterson,\s*banjo)\b/i,
    subjectPattern: /\b(australia|australian)\b/i,
  },
  {
    country: "Netherlands",
    code: "NL",
    authorPattern: /\b(dodge,\s*mary mapes)\b/i,
    subjectPattern: /\b(netherlands|holland|dutch)\b/i,
  },
];

/**
 * Returns a verified author/subject country match, or null when origin cannot
 * be confirmed reliably. Never guesses blindly.
 */
export function detectBookCountry(book: {
  title?: string | null;
  authors?: string | null;
  subjects?: string[] | null;
}): BookOriginInfo | null {
  const authorText = (book.authors ?? "").trim();
  const titleText = (book.title ?? "").trim();
  const subjectText = (book.subjects ?? []).join(" ");

  for (const rule of ORIGIN_RULES) {
    if (rule.authorPattern && rule.authorPattern.test(authorText)) {
      return { country: rule.country, code: rule.code };
    }
  }
  const combinedMeta = `${titleText} ${subjectText}`;
  for (const rule of ORIGIN_RULES) {
    if (rule.subjectPattern && rule.subjectPattern.test(combinedMeta)) {
      return { country: rule.country, code: rule.code };
    }
  }
  return null;
}

/* ---------- Storage ---------- */

function normalizeProfileKey(profileId?: string | null): string {
  const clean = (profileId ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 64);
  if (!clean || clean === "guest") return CHALLENGES_STORAGE_KEY_PREFIX;
  return `${CHALLENGES_STORAGE_KEY_PREFIX}:${clean}`;
}

export function createEmptyChallengeState(): ChallengeStorageState {
  return {
    version: STORAGE_VERSION,
    joinedByPeriod: {},
    awardedBadges: {},
    completedChallenges: {},
    updatedAt: new Date(0).toISOString(),
  };
}

export function getChallengeState(profileId?: string | null): ChallengeStorageState {
  if (typeof window === "undefined") return createEmptyChallengeState();
  try {
    const raw = scopedStorageGet(normalizeProfileKey(profileId));
    if (!raw) return createEmptyChallengeState();
    const parsed = JSON.parse(raw) as Partial<ChallengeStorageState>;
    return {
      version: STORAGE_VERSION,
      joinedByPeriod:
        parsed.joinedByPeriod && typeof parsed.joinedByPeriod === "object"
          ? parsed.joinedByPeriod
          : {},
      awardedBadges:
        parsed.awardedBadges && typeof parsed.awardedBadges === "object"
          ? parsed.awardedBadges
          : {},
      completedChallenges:
        parsed.completedChallenges && typeof parsed.completedChallenges === "object"
          ? parsed.completedChallenges
          : {},
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyChallengeState();
  }
}

export function saveChallengeState(
  state: ChallengeStorageState,
  profileId?: string | null,
): ChallengeStorageState {
  const next: ChallengeStorageState = {
    ...state,
    version: STORAGE_VERSION,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === "undefined") return next;
  try {
    scopedStorageSet(normalizeProfileKey(profileId), JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export function isChallengeJoined(
  state: ChallengeStorageState,
  challengeId: string,
  periodKey: string,
): boolean {
  const list = state.joinedByPeriod[periodKey];
  return Array.isArray(list) && list.includes(challengeId);
}

export function toggleChallengeParticipation(
  challengeId: string,
  period: ChallengePeriod,
  profileId?: string | null,
  now: Date = new Date(),
): { state: ChallengeStorageState; joined: boolean } {
  const periodKey = getPeriodKey(period, now);
  const current = getChallengeState(profileId);
  const existing = Array.isArray(current.joinedByPeriod[periodKey])
    ? [...current.joinedByPeriod[periodKey]!]
    : [];
  const idx = existing.indexOf(challengeId);
  let joined: boolean;
  if (idx >= 0) {
    existing.splice(idx, 1);
    joined = false;
  } else {
    existing.push(challengeId);
    joined = true;
  }
  const next = saveChallengeState(
    {
      ...current,
      joinedByPeriod: {
        ...current.joinedByPeriod,
        [periodKey]: existing,
      },
    },
    profileId,
  );
  return { state: next, joined };
}

export function persistChallengeAwards(
  evaluation: ChallengeEvaluationResult,
  profileId?: string | null,
  now: Date = new Date(),
): ChallengeStorageState {
  const current = getChallengeState(profileId);
  if (
    evaluation.newlyEarnedBadgeIds.length === 0 &&
    evaluation.newlyCompletedChallengeKeys.length === 0
  ) {
    return current;
  }
  const iso = now.toISOString();
  const nextBadges = { ...current.awardedBadges };
  for (const id of evaluation.newlyEarnedBadgeIds) {
    if (!nextBadges[id]) nextBadges[id] = iso;
  }
  const nextCompleted = { ...current.completedChallenges };
  for (const item of evaluation.newlyCompletedChallengeKeys) {
    if (!nextCompleted[item.key]) nextCompleted[item.key] = iso;
  }
  return saveChallengeState(
    {
      ...current,
      awardedBadges: nextBadges,
      completedChallenges: nextCompleted,
    },
    profileId,
  );
}

/* ---------- Core Evaluation Engine ---------- */

type ActivityBook = {
  bookId: number;
  title: string;
  authors: string;
  subjects: string[];
  activityDates: string[];
  isCompleted: boolean;
  completedAt: string | null;
};

function mergeActivityBooks(inputs: ChallengeEvaluationInputs): ActivityBook[] {
  const map = new Map<number, ActivityBook>();
  const ensure = (bookId: number, title: string, authors?: string | null): ActivityBook => {
    const existing = map.get(bookId);
    if (existing) {
      if (!existing.title && title) existing.title = title;
      if (!existing.authors && authors) existing.authors = authors;
      return existing;
    }
    const created: ActivityBook = {
      bookId,
      title,
      authors: authors ?? "",
      subjects: [],
      activityDates: [],
      isCompleted: false,
      completedAt: null,
    };
    map.set(bookId, created);
    return created;
  };

  for (const b of inputs.userBooks ?? []) {
    const rec = ensure(b.book_id, b.title, b.authors);
    if (b.subjects?.length) {
      rec.subjects = [...new Set([...rec.subjects, ...b.subjects])];
    }
    if (b.updated_at) rec.activityDates.push(b.updated_at);
    if (b.status === "completed") {
      rec.isCompleted = true;
      if (b.updated_at && !rec.completedAt) rec.completedAt = b.updated_at;
    }
  }

  for (const p of inputs.progressList ?? []) {
    const rec = ensure(p.book_id, p.title, p.authors);
    if (p.last_read_at) rec.activityDates.push(p.last_read_at);
    if (p.completed_at || (typeof p.percent === "number" && p.percent >= 100)) {
      rec.isCompleted = true;
      if (p.completed_at) {
        rec.completedAt = p.completed_at;
        rec.activityDates.push(p.completed_at);
      }
    }
  }

  for (const fav of inputs.favorites ?? []) {
    const rec = ensure(fav.id, fav.title, fav.authors);
    if (fav.subjects?.length) {
      rec.subjects = [...new Set([...rec.subjects, ...fav.subjects])];
    }
    if (fav.addedAt) rec.activityDates.push(fav.addedAt);
  }

  for (const ch of inputs.chapters ?? []) {
    const rec = ensure(ch.bookId, ch.bookTitle);
    if (ch.lastReadAt) rec.activityDates.push(ch.lastReadAt);
  }

  return [...map.values()];
}

export function buildLexChallengeContext(
  earnedBadges: ComputedBadge[],
  joinedChallenges: ComputedChallenge[],
): LexChallengeContextPayload {
  const badgeNames = earnedBadges.slice(0, 8).map((b) => b.name);
  const active = joinedChallenges.slice(0, 5).map((c) => ({
    title: c.title,
    progressLabel: c.completed
      ? `Completed (${c.current}/${c.target} ${c.unitLabel})`
      : `${c.current}/${c.target} ${c.unitLabel} (${c.period})`,
  }));
  const payload: LexChallengeContextPayload = {};
  if (badgeNames.length > 0) payload.earnedBadges = badgeNames;
  if (active.length > 0) payload.activeChallenges = active;
  return payload;
}

export function evaluateChallengesAndBadges(
  inputs: ChallengeEvaluationInputs,
): ChallengeEvaluationResult {
  const now = inputs.now ?? new Date();
  const weekKey = getIsoWeekKey(now);
  const monthKey = getMonthKey(now);
  const weekRange = getPeriodDateRange("weekly", now);
  const monthRange = getPeriodDateRange("monthly", now);
  const weekDaysLeft = getPeriodDaysLeft("weekly", now);
  const monthDaysLeft = getPeriodDaysLeft("monthly", now);

  const books = mergeActivityBooks(inputs);
  const chapters = inputs.chapters ?? [];
  const quizList = Object.values(inputs.quizHistory ?? {});
  const vocab = inputs.vocabulary ?? [];
  const annotations = inputs.annotations ?? [];
  const lexBooks = inputs.lexProfile?.booksDiscussed ?? [];

  // Lifetime signals (for permanent milestone badges)
  const completedBooksAll = books.filter((b) => b.isCompleted);
  const allGenresSet = new Set<InterestId>();
  const allCountriesMap = new Map<string, BookOriginInfo>();

  // Period-specific book lists
  const booksThisWeek = books.filter((b) => b.activityDates.some((d) => isInPeriod(d, weekRange)));
  const booksThisMonth = books.filter((b) =>
    b.activityDates.some((d) => isInPeriod(d, monthRange)),
  );
  const priorBooksBeforeWeek = books.filter(
    (b) => !b.activityDates.some((d) => isInPeriod(d, weekRange)),
  );

  for (const b of books) {
    for (const g of classifyBookInterests({
      title: b.title,
      authors: b.authors,
      subjects: b.subjects,
    })) {
      allGenresSet.add(g);
    }
    const origin = detectBookCountry(b);
    if (origin && !allCountriesMap.has(origin.code)) {
      allCountriesMap.set(origin.code, origin);
    }
  }

  const priorGenres = new Set<InterestId>();
  for (const b of priorBooksBeforeWeek) {
    for (const g of classifyBookInterests({
      title: b.title,
      authors: b.authors,
      subjects: b.subjects,
    })) {
      priorGenres.add(g);
    }
  }

  const weekGenres = new Map<InterestId, string>();
  const monthGenres = new Map<InterestId, string>();
  for (const b of booksThisWeek) {
    for (const g of classifyBookInterests({
      title: b.title,
      authors: b.authors,
      subjects: b.subjects,
    })) {
      if (!weekGenres.has(g)) weekGenres.set(g, getInterestOption(g).label);
    }
  }
  for (const b of booksThisMonth) {
    for (const g of classifyBookInterests({
      title: b.title,
      authors: b.authors,
      subjects: b.subjects,
    })) {
      if (!monthGenres.has(g)) monthGenres.set(g, getInterestOption(g).label);
    }
  }
  const newGenresThisWeek = [...weekGenres.entries()].filter(([id]) => !priorGenres.has(id));
  // If reader has no prior history at all, any genre explored this week counts as exploring a new genre!
  const effectiveNewGenreMatches =
    newGenresThisWeek.length > 0 ? newGenresThisWeek : [...weekGenres.entries()];

  const monthCountries = new Map<string, BookOriginInfo>();
  for (const b of booksThisMonth) {
    const origin = detectBookCountry(b);
    if (origin && !monthCountries.has(origin.code)) {
      monthCountries.set(origin.code, origin);
    }
  }

  const weekVocab = vocab.filter((v) => isInPeriod(v.savedAt, weekRange));
  const monthVocab = vocab.filter((v) => isInPeriod(v.savedAt, monthRange));
  const weekChapters = chapters.filter((c) => c.completed && isInPeriod(c.lastReadAt, weekRange));
  const weekQuizzesPassed = quizList.filter((q) => q.passed && isInPeriod(q.updatedAt, weekRange));
  const completedBooksThisMonth = books.filter(
    (b) => b.isCompleted && isInPeriod(b.completedAt, monthRange),
  );

  const weekAnnotations = annotations.filter((a) => isInPeriod(a.createdAt, weekRange));
  const monthAnnotations = annotations.filter((a) => isInPeriod(a.createdAt, monthRange));
  const weekLexChats = lexBooks.filter((b) => isInPeriod(b.lastDiscussedAt, weekRange));
  const monthLexChats = lexBooks.filter((b) => isInPeriod(b.lastDiscussedAt, monthRange));
  const totalLexDiscussions = lexBooks.reduce((sum, b) => sum + (b.discussionCount || 1), 0);

  const computedChallenges: ComputedChallenge[] = READING_CHALLENGES.map((def) => {
    const periodKey = def.period === "weekly" ? weekKey : monthKey;
    const daysLeft = def.period === "weekly" ? weekDaysLeft : monthDaysLeft;
    const joined = isChallengeJoined(inputs.state, def.id, periodKey);
    const completionKey = `${periodKey}:${def.id}`;
    const storedCompletedAt = inputs.state.completedChallenges[completionKey] ?? null;

    let current = 0;
    let matchedItems: string[] = [];

    switch (def.id) {
      case "weekly_word_collector":
        current = weekVocab.length;
        matchedItems = weekVocab.slice(0, 5).map((v) => v.word);
        break;
      case "weekly_genre_taste":
        current = effectiveNewGenreMatches.length;
        matchedItems = effectiveNewGenreMatches.slice(0, 4).map(([, label]) => label);
        break;
      case "weekly_thoughtful_chapters":
        current = weekChapters.length;
        matchedItems = weekChapters.slice(0, 4).map((c) => c.chapterTitle);
        break;
      case "weekly_quiz_checkin":
        current = weekQuizzesPassed.length;
        matchedItems = weekQuizzesPassed.slice(0, 3).map((q) => q.chapterTitle);
        break;
      case "weekly_lex_curiosity": {
        current = weekAnnotations.length + weekLexChats.length;
        matchedItems = [
          ...weekLexChats.slice(0, 2).map((b) => `Chat: ${b.bookTitle}`),
          ...(weekAnnotations.length > 0
            ? [
                `${weekAnnotations.length} reading ${weekAnnotations.length === 1 ? "note" : "notes"}`,
              ]
            : []),
        ];
        break;
      }
      case "monthly_world_reader": {
        const list = [...monthCountries.values()];
        current = list.length;
        matchedItems = list.map((c) => c.country);
        break;
      }
      case "monthly_story_finisher":
        current = completedBooksThisMonth.length;
        matchedItems = completedBooksThisMonth.slice(0, 3).map((b) => b.title);
        break;
      case "monthly_genre_explorer": {
        const list = [...monthGenres.values()];
        current = list.length;
        matchedItems = list.slice(0, 5);
        break;
      }
      case "monthly_word_bank":
        current = monthVocab.length;
        matchedItems = monthVocab.slice(0, 6).map((v) => v.word);
        break;
      case "monthly_mindful_notes": {
        current = monthAnnotations.length + monthLexChats.length;
        matchedItems = [
          ...monthLexChats.slice(0, 2).map((b) => `Chat: ${b.bookTitle}`),
          ...(monthAnnotations.length > 0
            ? [
                `${monthAnnotations.length} saved ${monthAnnotations.length === 1 ? "note" : "notes"}`,
              ]
            : []),
        ];
        break;
      }
      default:
        current = 0;
    }

    const reached = current >= def.target;
    const completed = Boolean(storedCompletedAt) || (joined && reached);
    const percent = Math.min(100, Math.round((Math.min(current, def.target) / def.target) * 100));

    return {
      ...def,
      periodKey,
      daysLeft,
      joined,
      current: Math.min(current, def.target),
      percent,
      completed,
      completedAt: storedCompletedAt,
      matchedItems,
      badgeName: BADGE_MAP.get(def.badgeId)?.name ?? "Milestone Badge",
    };
  });

  const newlyCompletedChallengeKeys = computedChallenges
    .filter((c) => c.joined && c.current >= c.target && !c.completedAt)
    .map((c) => ({
      key: `${c.periodKey}:${c.id}`,
      challengeId: c.id,
      periodKey: c.periodKey,
    }));

  const anyChallengeCompletedEver =
    Object.keys(inputs.state.completedChallenges).length > 0 ||
    newlyCompletedChallengeKeys.length > 0;

  // Determine which milestone badges are unlocked (either previously awarded OR newly earned now)
  const criteriaMet: Record<string, boolean> = {
    first_finish: completedBooksAll.length >= 1,
    genre_hopper: effectiveNewGenreMatches.length >= 1 || allGenresSet.size >= 2,
    genre_explorer: allGenresSet.size >= 2,
    world_reader: allCountriesMap.size >= 2,
    word_collector: vocab.length >= 3,
    vocab_curator: vocab.length >= 8,
    story_thinker: quizList.some((q) => q.passed),
    steady_explorer: weekChapters.length >= 2 || chapters.filter((c) => c.completed).length >= 5,
    curious_companion: totalLexDiscussions >= 1,
    mindful_reader: annotations.length + totalLexDiscussions >= 3,
    challenge_champion: anyChallengeCompletedEver,
  };

  const newlyEarnedBadgeIds: string[] = [];
  const badges: ComputedBadge[] = MILESTONE_BADGES.map((def) => {
    const previouslyEarnedAt = inputs.state.awardedBadges[def.id] ?? null;
    const earnedNow = Boolean(criteriaMet[def.id]);
    if (earnedNow && !previouslyEarnedAt) {
      newlyEarnedBadgeIds.push(def.id);
    }
    return {
      ...def,
      earned: Boolean(previouslyEarnedAt) || earnedNow,
      earnedAt: previouslyEarnedAt ?? (earnedNow ? now.toISOString() : null),
    };
  });

  const weeklyChallenges = computedChallenges.filter((c) => c.period === "weekly");
  const monthlyChallenges = computedChallenges.filter((c) => c.period === "monthly");
  const joinedChallenges = computedChallenges.filter((c) => c.joined);
  const earnedBadges = badges.filter((b) => b.earned);

  return {
    weekKey,
    monthKey,
    weekDaysLeft,
    monthDaysLeft,
    challenges: computedChallenges,
    weeklyChallenges,
    monthlyChallenges,
    joinedChallenges,
    badges,
    earnedBadges,
    newlyEarnedBadgeIds,
    newlyCompletedChallengeKeys,
    countriesDiscovered: [...allCountriesMap.values()],
    genresExplored: [...allGenresSet],
    completedBooksCount: completedBooksAll.length,
    lexContext: buildLexChallengeContext(earnedBadges, joinedChallenges),
  };
}

/**
 * Convenience helper for non-hook callers (like LexCompanion) to attach a compact,
 * privacy-safe summary of earned badges & active opted-in reading challenges
 * without issuing any network requests.
 */
export function getCurrentChallengeContextForLex(
  profileId?: string | null,
): LexChallengeContextPayload {
  if (typeof window === "undefined") return {};
  try {
    const state = getChallengeState(profileId);
    const lexProfile = localLexMemoryAdapter.loadProfile(profileId ?? "guest");
    const result = evaluateChallengesAndBadges({
      state,
      favorites: getFavorites(),
      chapters: getChaptersRead(),
      quizHistory: getQuizHistory(),
      vocabulary: getVocabulary(),
      annotations: getAllAnnotations(),
      lexProfile,
    });
    return result.lexContext;
  } catch {
    return {};
  }
}
