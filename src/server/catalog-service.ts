import type { GBook, GPage } from "@/lib/gutendex";
import {
  deduplicateCatalogBooks,
  normalizeBookContributors,
  parseCsvContributor,
  splitContributorsByRole,
  type MergeAuditGroup,
} from "@/lib/catalog-dedup";
import { classifyBookReadingLevel, isValidAgeRange } from "@/lib/reading-level";

const UA = { "User-Agent": "Bibliosaurus/1.0 (Educational Children Library)" };
const CSV_FEED_URL = "https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv.gz";
const OPDS_SEARCH_URL = "https://www.gutenberg.org/ebooks/search.opds/";
const PAGE_SIZE = 32;
const CATALOG_TTL_MS = 6 * 60 * 60_000;
const OPDS_TTL_MS = 30 * 60_000;

export class CatalogUnavailableError extends Error {
  constructor(message = "The live library could not be reached. Please try again in a moment.") {
    super(message);
    this.name = "CatalogUnavailableError";
  }
}

type IndexedBook = {
  id: number;
  book: GBook;
  normTitle: string;
  normAuthors: string;
  normSubjects: string;
  normAll: string;
  isClassicShelf: boolean;
  isChildShelf: boolean;
  basePop: number;
};

type CatalogState = {
  loadedAt: number;
  items: IndexedBook[];
  allItemsCount: number;
  byId: Map<number, IndexedBook>;
  duplicateToPrimary: Map<number, number>;
  mergedGroups: MergeAuditGroup[];
  vocab: string[];
};

let catalogCache: CatalogState | null = null;
let catalogPromise: Promise<CatalogState> | null = null;

const opdsCache = new Map<string, { at: number; ids: number[] }>();
const popularityBoosts = new Map<number, number>();

export function foldSearchText(s: string): string {
  return s
    .replace(/[æÆ]/g, "ae")
    .replace(/[œŒ]/g, "oe")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[łŁ]/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const SPELLING_EQUIV: Record<string, string[]> = {
  quixote: ["quixote", "quijote"],
  quijote: ["quijote", "quixote"],
  aesop: ["aesop", "esop"],
  esop: ["esop", "aesop"],
  shakespear: ["shakespeare", "shakespear"],
  shakespeare: ["shakespeare", "shakespear"],
  dostoevsky: ["dostoevsky", "dostoyevsky"],
  dostoyevsky: ["dostoyevsky", "dostoevsky"],
  tolstoy: ["tolstoy", "tolstoi"],
  tolstoi: ["tolstoi", "tolstoy"],
  fairytale: ["fairytale", "fairy tale", "fairy tales", "fairy"],
  fairytales: ["fairytales", "fairy tales", "fairy tale", "fairy"],
  kids: ["kids", "children", "juvenile"],
  kid: ["kid", "children", "juvenile"],
  myth: ["myth", "myths", "mythology", "legend"],
  myths: ["myths", "myth", "mythology", "legends", "legend"],
  mythology: ["mythology", "myths", "myth", "legends", "folklore"],
  color: ["color", "colour"],
  colour: ["colour", "color"],
  gray: ["gray", "grey"],
  grey: ["grey", "gray"],
  humor: ["humor", "humour", "humorous"],
  humour: ["humour", "humor", "humorous"],
  traveler: ["traveler", "traveller"],
  traveller: ["traveller", "traveler"],
  marvelous: ["marvelous", "marvellous"],
  marvellous: ["marvellous", "marvelous"],
  honor: ["honor", "honour"],
  honour: ["honour", "honor"],
  scifi: ["scifi", "science fiction"],
  miserable: ["miserable", "miserables"],
  miserables: ["miserables", "miserable"],
  odissey: ["odyssey"],
  odysey: ["odyssey"],
};

const TOPIC_SYNONYMS: Record<string, string[]> = {
  children: [
    "children",
    "juvenile fiction",
    "juvenile literature",
    "nursery rhymes",
    "picture books",
  ],
  adventure: ["adventure", "voyages and travels", "pirates", "shipwrecks", "treasure"],
  animals: ["animals", "dogs", "cats", "horses", "birds", "wolves", "bears", "fables"],
  "fairy tales": ["fairy tales", "fairy tale", "folklore", "folk tales", "fairy"],
  fantasy: ["fantasy", "magic", "wizards", "dragons", "fairies", "wonderland"],
  mystery: ["mystery", "detective", "crime", "sherlock"],
  science: [
    "science",
    "astronomy",
    "physics",
    "chemistry",
    "biology",
    "natural history",
    "geology",
    "dinosaurs",
    "paleontology",
    "botany",
  ],
  poetry: ["poetry", "poems", "verse", "epic poetry", "sonnets"],
  history: ["history", "historical", "antiquity", "biography"],
  "sea stories": ["sea stories", "sea", "ocean", "sailors", "voyages", "pirates", "whaling"],
  mythology: ["mythology", "myths", "myth", "legends", "folklore"],
  humor: ["humor", "humorous", "comedy", "satire", "wit"],
  "realistic fiction": [
    "domestic fiction",
    "school stories",
    "girls and women",
    "family",
    "orphans",
    "friendship",
    "growing up",
    "country life",
    "manners and customs",
    "new england",
    "psychological fiction",
  ],
};

function expandTokenVariants(token: string): string[] {
  const out = new Set<string>([token]);
  const mapped = SPELLING_EQUIV[token];
  if (mapped) {
    for (const m of mapped) out.add(m);
  }
  if (token.endsWith("ies") && token.length >= 5) {
    out.add(token.slice(0, -3) + "y");
  } else if (token.endsWith("ves") && token.length >= 5) {
    out.add(token.slice(0, -3) + "f");
    out.add(token.slice(0, -3) + "fe");
  } else if (token.endsWith("es") && token.length >= 5) {
    out.add(token.slice(0, -2));
    out.add(token.slice(0, -1));
  } else if (token.endsWith("s") && !token.endsWith("ss") && token.length >= 4) {
    out.add(token.slice(0, -1));
  }
  if (token.endsWith("ing") && token.length >= 6) {
    out.add(token.slice(0, -3));
  }
  return [...out];
}

function expandPersonForms(name: string): string[] {
  const parts = name
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const firstLast = parts.length >= 2 ? `${parts.slice(1).join(" ")} ${parts[0]}` : name;
  return [name, firstLast];
}

function parseGutenbergCsv(csvText: string): IndexedBook[] {
  const items: IndexedBook[] = [];
  const len = csvText.length;
  let i = 0;

  // Skip CSV header line
  while (i < len && csvText.charCodeAt(i) !== 10) i++;
  i++;

  while (i < len) {
    const row: string[] = [];
    for (let col = 0; col < 9; col++) {
      if (i >= len) {
        row.push("");
        continue;
      }
      if (csvText.charCodeAt(i) === 34) {
        // Quoted field
        i++;
        let val = "";
        while (i < len) {
          const q = csvText.indexOf('"', i);
          if (q === -1) {
            val += csvText.slice(i);
            i = len;
            break;
          }
          val += csvText.slice(i, q);
          i = q + 1;
          if (i < len && csvText.charCodeAt(i) === 34) {
            val += '"';
            i++;
          } else {
            break;
          }
        }
        row.push(val);
        if (i < len && csvText.charCodeAt(i) === 44) i++;
        else {
          if (i < len && csvText.charCodeAt(i) === 13) i++;
          if (i < len && csvText.charCodeAt(i) === 10) i++;
        }
      } else {
        let end = i;
        while (end < len) {
          const code = csvText.charCodeAt(end);
          if (code === 44 || code === 10 || code === 13) break;
          end++;
        }
        row.push(csvText.slice(i, end));
        i = end;
        if (i < len && csvText.charCodeAt(i) === 44) i++;
        else {
          if (i < len && csvText.charCodeAt(i) === 13) i++;
          if (i < len && csvText.charCodeAt(i) === 10) i++;
        }
      }
    }

    if (row[1] !== "Text") continue;
    const id = Number(row[0]);
    if (!Number.isInteger(id) || id <= 0) continue;

    const title = (row[3] ?? "Untitled").replace(/\s*[\r\n]+\s*/g, ": ").trim() || "Untitled";
    const languages = (row[4] ?? "")
      .split(";")
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean);
    const rawAuthors = (row[5] ?? "")
      .split(";")
      .map((a) => a.trim())
      .filter(Boolean);
    const parsedContributors = rawAuthors.map(parseCsvContributor);
    const { authors, translators, contributors } = splitContributorsByRole(
      parsedContributors,
      title,
    );
    const subjects = (row[6] ?? "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    const bookshelves = (row[8] ?? "")
      .split(";")
      .map((b) => b.replace(/^Category:\s*/i, "").trim())
      .filter(Boolean);

    const normTitle = foldSearchText(title);
    const normAuthors = foldSearchText(authors.flatMap((a) => expandPersonForms(a.name)).join(" "));
    const normContributors = foldSearchText(
      contributors.flatMap((c) => expandPersonForms(c.name)).join(" "),
    );
    const normSubjects = foldSearchText([...subjects, ...bookshelves].join(" "));

    const lowerShelves = normSubjects;
    const isChildShelf =
      lowerShelves.includes("children") ||
      lowerShelves.includes("juvenile") ||
      lowerShelves.includes("fairy tale");
    const isClassicShelf =
      lowerShelves.includes("best books") ||
      lowerShelves.includes("harvard classics") ||
      lowerShelves.includes("classics of literature") ||
      lowerShelves.includes("novels") ||
      isChildShelf;

    // Deterministic baseline score before live OPDS/Gutendex download counts arrive
    const basePop =
      (isClassicShelf ? 180 : 0) +
      (isChildShelf ? 80 : 0) +
      (id <= 5000 ? Math.max(20, 120 - Math.floor(id / 50)) : 0);

    const book: GBook = {
      id,
      title,
      authors,
      ...(translators.length > 0 ? { translators } : {}),
      contributors,
      subjects,
      bookshelves,
      languages: languages.length ? languages : ["en"],
      copyright: false,
      media_type: "Text",
      formats: {
        "text/html": `https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.html`,
        "text/plain; charset=utf-8": `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
      },
      download_count: popularityBoosts.get(id) ?? basePop,
    };

    const readingInfo = classifyBookReadingLevel(book);
    const enrichedSubjects = foldSearchText(
      `${normSubjects} ${readingInfo.ageRange} ${readingInfo.readingLevel} ages ${readingInfo.ageRange}`,
    );

    items.push({
      id,
      book,
      normTitle,
      normAuthors,
      normSubjects: enrichedSubjects,
      normAll: `${normTitle} ${normContributors} ${enrichedSubjects}`.trim(),
      isClassicShelf,
      isChildShelf,
      basePop,
    });
  }

  return items;
}

export function buildCatalogStateFromItems(rawItems: IndexedBook[]): CatalogState {
  const rawById = new Map<number, IndexedBook>();
  for (const item of rawItems) {
    rawById.set(item.id, item);
  }

  const dedup = deduplicateCatalogBooks(rawItems.map((it) => it.book));
  const duplicateToPrimary = new Map<number, number>();
  for (const [dupIdStr, primaryId] of Object.entries(dedup.duplicateToPrimary)) {
    duplicateToPrimary.set(Number(dupIdStr), primaryId);
  }

  const byId = new Map<number, IndexedBook>();
  const primaryItems: IndexedBook[] = [];
  const vocabSet = new Set<string>();

  for (const primaryBook of dedup.primaryBooks) {
    const baseItem = rawById.get(primaryBook.id);
    if (!baseItem) continue;

    // Carry over searchable metadata (e.g. illustrator names, alternate subtitles) from merged editions
    // so searches still discover the canonical work without showing duplicate entries.
    const extraSearchBits: string[] = [];
    for (const alt of primaryBook.alternate_editions ?? []) {
      const altItem = rawById.get(alt.id);
      if (altItem) {
        extraSearchBits.push(altItem.normTitle, altItem.normAll);
        byId.set(alt.id, {
          ...altItem,
          book: { ...altItem.book, canonical_id: primaryBook.id },
        });
      }
    }

    const combinedNormAll = extraSearchBits.length
      ? `${baseItem.normAll} ${extraSearchBits.join(" ")}`.trim()
      : baseItem.normAll;

    const primaryIndexed: IndexedBook = {
      ...baseItem,
      book: primaryBook,
      normAll: combinedNormAll,
    };
    primaryItems.push(primaryIndexed);
    byId.set(primaryBook.id, primaryIndexed);

    for (const word of primaryIndexed.normTitle.split(" ")) {
      if (word.length >= 3 && word.length <= 24) vocabSet.add(word);
    }
    for (const word of primaryIndexed.normAuthors.split(" ")) {
      if (word.length >= 3 && word.length <= 24) vocabSet.add(word);
    }
  }

  return {
    loadedAt: Date.now(),
    items: primaryItems,
    allItemsCount: rawItems.length,
    byId,
    duplicateToPrimary,
    mergedGroups: dedup.mergedGroups,
    vocab: [...vocabSet],
  };
}

async function fetchOpdsIds(
  opdsQuery: string,
  startIndex = 1,
  timeoutMs = 2500,
): Promise<number[]> {
  const key = `${opdsQuery}|${startIndex}`;
  const cached = opdsCache.get(key);
  if (cached && Date.now() - cached.at < OPDS_TTL_MS) {
    return cached.ids;
  }
  const u = new URL(OPDS_SEARCH_URL);
  if (opdsQuery) u.searchParams.set("query", opdsQuery);
  u.searchParams.set("sort_order", "downloads");
  if (startIndex > 1) u.searchParams.set("start_index", String(startIndex));

  try {
    const res = await fetch(u.toString(), {
      headers: UA,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const seen = new Set<number>();
    const ids: number[] = [];
    for (const m of xml.matchAll(
      /<id>https?:\/\/www\.gutenberg\.org\/ebooks\/(\d+)\.opds<\/id>/g,
    )) {
      const id = Number(m[1]);
      if (id > 0 && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    opdsCache.set(key, { at: Date.now(), ids });
    return ids;
  } catch {
    return [];
  }
}

async function warmTopOpdsPopularity() {
  const pages = await Promise.all([
    fetchOpdsIds("", 1, 3000),
    fetchOpdsIds("", 26, 3000),
    fetchOpdsIds("", 51, 3000),
    fetchOpdsIds("", 76, 3000),
    fetchOpdsIds("", 101, 3000),
    fetchOpdsIds("", 126, 3000),
  ]);
  const combined = pages.flat();
  combined.forEach((id, idx) => {
    const score = Math.max(2000, 100_000 - idx * 450);
    const prev = popularityBoosts.get(id) ?? 0;
    if (score > prev) popularityBoosts.set(id, score);
    const entry = catalogCache?.byId.get(id);
    if (entry && entry.book.download_count < score) {
      entry.book.download_count = score;
    }
  });
}

async function getCatalog(): Promise<CatalogState> {
  if (catalogCache && Date.now() - catalogCache.loadedAt < CATALOG_TTL_MS) {
    return catalogCache;
  }
  if (catalogPromise) return catalogPromise;

  catalogPromise = (async () => {
    const res = await fetch(CSV_FEED_URL, {
      headers: UA,
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok || !res.body) {
      throw new CatalogUnavailableError(
        `Project Gutenberg catalog feed returned status ${res.status}`,
      );
    }
    // Start OPDS popularity warming concurrently with CSV download
    const warmPromise = warmTopOpdsPopularity().catch(() => {});

    const ds = new DecompressionStream("gzip");
    const csvText = await new Response(res.body.pipeThrough(ds)).text();
    const rawItems = parseGutenbergCsv(csvText);
    if (!rawItems.length) {
      throw new CatalogUnavailableError("Catalog feed returned zero readable books.");
    }

    catalogCache = buildCatalogStateFromItems(rawItems);

    await warmPromise;

    return catalogCache;
  })().finally(() => {
    catalogPromise = null;
  });

  return catalogPromise;
}

export async function auditCatalogDeduplication(): Promise<{
  totalRawRecords: number;
  totalPrimaryRecords: number;
  totalMergedDuplicates: number;
  mergedGroups: MergeAuditGroup[];
}> {
  const catalog = await getCatalog();
  return {
    totalRawRecords: catalog.allItemsCount,
    totalPrimaryRecords: catalog.items.length,
    totalMergedDuplicates: catalog.duplicateToPrimary.size,
    mergedGroups: catalog.mergedGroups,
  };
}

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > maxDist) return maxDist + 1;

  let prev = new Array<number>(blen + 1);
  let curr = new Array<number>(blen + 1);
  for (let j = 0; j <= blen; j++) prev[j] = j;

  for (let i = 1; i <= alen; i++) {
    curr[0] = i;
    let rowMin = curr[0]!;
    const ac = a.charCodeAt(i - 1);
    for (let j = 1; j <= blen; j++) {
      const cost = ac === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[blen]!;
}

function fuzzyVocabMatches(token: string, vocab: string[], limit = 6): string[] {
  if (token.length < 4) return [];
  const maxDist = token.length >= 7 ? 2 : 1;
  const firstChar = token[0];
  const scored: { word: string; dist: number }[] = [];

  for (const candidate of vocab) {
    if (candidate[0] !== firstChar) continue;
    if (Math.abs(candidate.length - token.length) > maxDist) continue;
    const dist = boundedEditDistance(token, candidate, maxDist);
    if (dist <= maxDist) {
      scored.push({ word: candidate, dist });
    }
  }
  scored.sort((a, b) => a.dist - b.dist || a.word.length - b.word.length);
  return scored.slice(0, limit).map((s) => s.word);
}

function matchesTopic(item: IndexedBook, topic: string): boolean {
  const normTopic = foldSearchText(topic);
  if (!normTopic) return true;
  const synonyms = TOPIC_SYNONYMS[normTopic];
  if (synonyms) {
    return synonyms.some((syn) => item.normSubjects.includes(syn) || item.normTitle.includes(syn));
  }
  return item.normSubjects.includes(normTopic) || item.normTitle.includes(normTopic);
}

function collectRelevantMergedMap(
  books: GBook[],
  catalog?: CatalogState,
  extraMappings?: Record<number, number>,
): Record<number, number> | undefined {
  const mergedMap: Record<number, number> = { ...(extraMappings ?? {}) };
  for (const b of books) {
    for (const alt of b.alternate_editions ?? []) {
      mergedMap[alt.id] = b.id;
    }
    if (catalog) {
      const idx = catalog.byId.get(b.id);
      for (const alt of idx?.book.alternate_editions ?? []) {
        mergedMap[alt.id] = b.id;
      }
    }
  }
  return Object.keys(mergedMap).length > 0 ? mergedMap : undefined;
}

function sanitizeIncomingCatalogPage(data: GPage, catalog?: CatalogState): GPage {
  const mappedResults: GBook[] = [];
  const mergedMap: Record<number, number> = {};

  for (const rawBook of data.results ?? []) {
    if (!rawBook || !rawBook.id) continue;
    const canonId = catalog?.duplicateToPrimary.get(rawBook.id);
    if (canonId && catalog) {
      mergedMap[rawBook.id] = canonId;
      const canonicalEntry = catalog.byId.get(canonId);
      if (canonicalEntry) {
        mappedResults.push({
          ...canonicalEntry.book,
          download_count: Math.max(canonicalEntry.book.download_count, rawBook.download_count ?? 0),
        });
        continue;
      }
    }
    mappedResults.push(normalizeBookContributors(rawBook));
  }

  // Deduplicate newly fetched batch against itself before returning to clients
  const report = deduplicateCatalogBooks(mappedResults);
  for (const [dupId, priId] of Object.entries(report.duplicateToPrimary)) {
    mergedMap[Number(dupId)] = priId;
  }

  // Recompute alternate_editions if CSV already knows others
  const finalResults = report.primaryBooks.map((b) => {
    const csvAlt = catalog?.byId.get(b.id)?.book.alternate_editions;
    if (!csvAlt?.length) return b;
    const seenAlt = new Set((b.alternate_editions ?? []).map((a) => a.id));
    const mergedAlts = [
      ...(b.alternate_editions ?? []),
      ...csvAlt.filter((a) => !seenAlt.has(a.id)),
    ];
    return { ...b, alternate_editions: mergedAlts };
  });

  const fullMap = collectRelevantMergedMap(finalResults, catalog, mergedMap);
  return {
    ...data,
    results: finalResults,
    ...(fullMap ? { merged_map: fullMap } : {}),
  };
}

async function tryFastGutendex(
  params: URLSearchParams,
  catalog?: CatalogState,
): Promise<GPage | null> {
  const u = new URL("https://gutendex.com/books/");
  for (const [k, v] of params.entries()) {
    if (v) u.searchParams.set(k, v);
  }
  // Never ask Gutendex for topic+languages=en+sort=popular (known timeout)
  if (u.searchParams.has("topic") && u.searchParams.get("languages") === "en") {
    return null;
  }
  if (
    u.searchParams.get("sort") === "popular" &&
    (u.searchParams.has("search") ||
      u.searchParams.has("topic") ||
      (u.searchParams.has("languages") && u.searchParams.get("languages") !== "en"))
  ) {
    u.searchParams.delete("sort");
  }
  try {
    const res = await fetch(u.toString(), {
      headers: UA,
      signal: AbortSignal.timeout(1800),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as GPage;
    if (Array.isArray(data?.results) && data.results.length > 0) {
      for (const b of data.results) {
        if (b?.id && b.download_count) {
          const prev = popularityBoosts.get(b.id) ?? 0;
          if (b.download_count > prev) popularityBoosts.set(b.id, b.download_count);
        }
      }
      return sanitizeIncomingCatalogPage(data, catalog);
    }
    return null;
  } catch {
    return null;
  }
}

export async function queryCatalogById(id: number): Promise<GBook | null> {
  try {
    const catalog = await getCatalog();
    const item = catalog.byId.get(id);
    if (item) {
      const pop = popularityBoosts.get(id);
      return pop && pop > item.book.download_count
        ? { ...item.book, download_count: pop }
        : item.book;
    }
  } catch {
    // Fallback to Gutendex single-book lookup below if CSV unavailable
  }

  try {
    const res = await fetch(`https://gutendex.com/books/${id}/`, {
      headers: UA,
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return normalizeBookContributors((await res.json()) as GBook);
  } catch {
    /* ignore */
  }
  return null;
}

export async function queryCatalog(rawParams: URLSearchParams): Promise<GPage> {
  const search = rawParams.get("search")?.trim() ?? "";
  const topic = rawParams.get("topic")?.trim() ?? "";
  const language = rawParams.get("languages")?.trim().toLowerCase() ?? "";
  const rawAge = rawParams.get("age")?.trim() ?? "";
  const age = isValidAgeRange(rawAge) ? rawAge : "";
  const page = Math.max(1, Number(rawParams.get("page")) || 1);

  let catalog: CatalogState;
  try {
    catalog = await getCatalog();
  } catch (err) {
    // If Gutenberg CSV fails temporarily, try Gutendex directly before throwing 503
    const fallback = await tryFastGutendex(rawParams);
    if (fallback) return fallback;
    throw new CatalogUnavailableError(
      err instanceof Error
        ? err.message
        : "The live library could not be reached. Please try again in a moment.",
    );
  }

  // Warm global top downloads once synchronously if not warmed yet (takes ~250ms first time)
  if (popularityBoosts.size < 25) {
    await warmTopOpdsPopularity();
  }

  const start = (page - 1) * PAGE_SIZE;

  const matchesAge = (it: IndexedBook) =>
    !age || classifyBookReadingLevel(it.book).ageRange === age;

  // Case 1: Pure browse without search/topic (e.g. All popular English, Spanish, French, German...)
  if (!search && !topic) {
    const opdsQuery = language && language !== "all" ? `l.${language}` : "";
    const opdsStart1 = start + 1;
    const opdsStart2 = start + 26;
    const canTryGutendex =
      !age &&
      page === 1 &&
      (!language || language === "en" || language === "es" || language === "fr");

    const [ids1, ids2, gutendexPage] = await Promise.all([
      age ? Promise.resolve([] as number[]) : fetchOpdsIds(opdsQuery, opdsStart1, 2200),
      age ? Promise.resolve([] as number[]) : fetchOpdsIds(opdsQuery, opdsStart2, 2200),
      canTryGutendex ? tryFastGutendex(rawParams, catalog) : Promise.resolve(null),
    ]);

    if (gutendexPage && gutendexPage.results.length > 0) {
      return gutendexPage;
    }

    const opdsIds = [...new Set([...ids1, ...ids2])];
    const hydrated: GBook[] = [];
    const seen = new Set<number>();
    for (let idx = 0; idx < opdsIds.length && hydrated.length < PAGE_SIZE; idx++) {
      const rawId = opdsIds[idx]!;
      const canonicalId = catalog.duplicateToPrimary.get(rawId) ?? rawId;
      const item = catalog.byId.get(canonicalId);
      if (!item || seen.has(canonicalId)) continue;
      if (language && language !== "all" && !item.book.languages.includes(language)) continue;
      if (!matchesAge(item)) continue;
      seen.add(canonicalId);
      const pop = Math.max(
        item.book.download_count,
        popularityBoosts.get(canonicalId) ?? 0,
        Math.max(1000, 90_000 - (start + idx) * 400),
      );
      hydrated.push({ ...item.book, download_count: pop });
    }

    const langItems = catalog.items.filter(
      (it) =>
        (!language || language === "all" || it.book.languages.includes(language)) && matchesAge(it),
    );
    const langTotal = langItems.length;

    if (hydrated.length > 0) {
      const hasMore =
        start + hydrated.length < langTotal && (ids2.length > 0 || langTotal > start + PAGE_SIZE);
      const mergedMap = collectRelevantMergedMap(hydrated, catalog);
      return {
        count: langTotal,
        next: hasMore ? buildNextUrl(rawParams, page + 1) : null,
        previous: page > 1 ? buildNextUrl(rawParams, page - 1) : null,
        results: hydrated,
        ...(mergedMap ? { merged_map: mergedMap } : {}),
      };
    }

    // Fallback: serve top-scored CSV books in that language + age filter
    const sortedLang = langItems
      .map((it) => ({
        it,
        score: (popularityBoosts.get(it.id) ?? 0) * 2 + it.basePop + (it.isClassicShelf ? 200 : 0),
      }))
      .sort((a, b) => b.score - a.score || a.it.id - b.it.id);
    const fallbackSlice = sortedLang.slice(start, start + PAGE_SIZE).map(({ it }) => {
      const pop = Math.max(it.book.download_count, popularityBoosts.get(it.id) ?? 0);
      return pop !== it.book.download_count ? { ...it.book, download_count: pop } : it.book;
    });
    const mergedMap = collectRelevantMergedMap(fallbackSlice, catalog);
    return {
      count: langTotal,
      next: start + PAGE_SIZE < langTotal ? buildNextUrl(rawParams, page + 1) : null,
      previous: page > 1 ? buildNextUrl(rawParams, page - 1) : null,
      results: fallbackSlice,
      ...(mergedMap ? { merged_map: mergedMap } : {}),
    };
  }

  // Case 2: Topic browsing without search (fast CSV + optional Gutendex boost on page 1)
  if (!search && topic) {
    const gutendexPromise =
      !age && page === 1 && !language ? tryFastGutendex(rawParams, catalog) : Promise.resolve(null);

    const matched = catalog.items.filter((it) => {
      if (language && language !== "all" && !it.book.languages.includes(language)) return false;
      if (!matchesAge(it)) return false;
      return matchesTopic(it, topic);
    });

    const gutendexPage = await gutendexPromise;
    const gutendexRanks = new Map<number, number>();
    if (gutendexPage) {
      gutendexPage.results.forEach((b, idx) => {
        const canonicalId = catalog.duplicateToPrimary.get(b.id) ?? b.id;
        gutendexRanks.set(canonicalId, 1_000_000 - idx * 1000);
      });
    }

    const scored = matched.map((it) => {
      const boost = popularityBoosts.get(it.id) ?? 0;
      const gBoost = gutendexRanks.get(it.id) ?? 0;
      const score = gBoost + boost * 2 + it.basePop + (it.isClassicShelf ? 300 : 0);
      return { it, score };
    });
    scored.sort((a, b) => b.score - a.score || a.it.id - b.it.id);

    const slice = scored.slice(start, start + PAGE_SIZE).map(({ it }) => {
      const pop = Math.max(it.book.download_count, popularityBoosts.get(it.id) ?? 0);
      return pop !== it.book.download_count ? { ...it.book, download_count: pop } : it.book;
    });

    const hasMore = start + PAGE_SIZE < scored.length;
    const mergedMap = collectRelevantMergedMap(slice, catalog);
    return {
      count: scored.length,
      next: hasMore ? buildNextUrl(rawParams, page + 1) : null,
      previous: page > 1 ? buildNextUrl(rawParams, page - 1) : null,
      results: slice,
      ...(mergedMap ? { merged_map: mergedMap } : {}),
    };
  }

  // Case 3: Search (with optional topic and language filters)
  const normQuery = foldSearchText(search);
  const rawTokens = normQuery.split(" ").filter(Boolean);
  const tokenVariants = rawTokens.map((t) => expandTokenVariants(t));

  // Query live OPDS downloads in parallel for popularity boost + non-CSV safety net
  const opdsSearchQuery = language && language !== "all" ? `${search} l.${language}` : search;
  const opdsIdsPromise = fetchOpdsIds(opdsSearchQuery, 1, 1600);

  const filterCandidate = (it: IndexedBook) => {
    if (language && language !== "all" && !it.book.languages.includes(language)) return false;
    if (!matchesAge(it)) return false;
    if (topic && !matchesTopic(it, topic)) return false;
    return true;
  };

  const candidates = catalog.items.filter(filterCandidate);

  type ScoredItem = { it: IndexedBook; score: number };
  let matches: ScoredItem[] = [];
  let usedFallback = false;

  const scoreMatches = (groups: string[][], opdsRanks: Map<number, number>) => {
    const out: ScoredItem[] = [];
    for (const it of candidates) {
      let ok = true;
      let titleHits = 0;
      let authorHits = 0;
      let subjectHits = 0;
      let allHits = 0;

      for (const variants of groups) {
        let hitToken = false;
        let hitTitle = false;
        let hitAuthor = false;
        let hitSubject = false;
        for (const v of variants) {
          if (!hitTitle && it.normTitle.includes(v)) {
            hitTitle = true;
            hitToken = true;
          }
          if (!hitAuthor && it.normAuthors.includes(v)) {
            hitAuthor = true;
            hitToken = true;
          }
          if (!hitSubject && it.normSubjects.includes(v)) {
            hitSubject = true;
            hitToken = true;
          }
          if (!hitToken && it.normAll.includes(v)) {
            hitToken = true;
            allHits++;
          }
        }
        if (!hitToken) {
          ok = false;
          break;
        }
        if (hitTitle) titleHits++;
        if (hitAuthor) authorHits++;
        if (hitSubject) subjectHits++;
      }

      if (!ok) continue;

      let score = 0;
      if (normQuery && it.normTitle === normQuery) score += 2000;
      else if (normQuery && it.normTitle.startsWith(normQuery)) score += 900;
      else if (normQuery && it.normTitle.includes(normQuery)) score += 450;

      if (normQuery && it.normAuthors.includes(normQuery)) score += 400;

      if (titleHits === groups.length) score += 320;
      score += titleHits * 90 + authorHits * 110 + subjectHits * 45 + allHits * 35;

      const opdsRank = opdsRanks.get(it.id);
      if (opdsRank !== undefined) score += Math.max(100, 700 - opdsRank * 22);

      const pop = popularityBoosts.get(it.id) ?? it.basePop;
      score += Math.log10(pop + 1) * 55 + (it.isClassicShelf ? 80 : 0);

      out.push({ it, score });
    }
    return out;
  };

  const opdsIds = await opdsIdsPromise;
  const opdsRanks = new Map<number, number>();
  opdsIds.forEach((rawId, idx) => {
    const canonicalId = catalog.duplicateToPrimary.get(rawId) ?? rawId;
    if (!opdsRanks.has(canonicalId)) opdsRanks.set(canonicalId, idx);
  });

  if (tokenVariants.length > 0) {
    matches = scoreMatches(tokenVariants, opdsRanks);
  }

  // Fallback 1: If strict AND match found nothing, try typo/fuzzy vocabulary corrections
  if (matches.length === 0 && rawTokens.length > 0) {
    const fuzzyGroups = tokenVariants.map((variants, idx) => {
      const fuzz = fuzzyVocabMatches(rawTokens[idx]!, catalog.vocab, 6);
      return [...new Set([...variants, ...fuzz])];
    });
    const fuzzyHits = scoreMatches(fuzzyGroups, opdsRanks);
    if (fuzzyHits.length > 0) {
      matches = fuzzyHits;
      usedFallback = true;
    }
  }

  // Fallback 2: If local scan still returned 0, hydrate any live OPDS hits matching language/topic
  if (matches.length === 0 && opdsIds.length > 0) {
    const seenFallback = new Set<number>();
    for (let idx = 0; idx < opdsIds.length; idx++) {
      const canonicalId = catalog.duplicateToPrimary.get(opdsIds[idx]!) ?? opdsIds[idx]!;
      if (seenFallback.has(canonicalId)) continue;
      const it = catalog.byId.get(canonicalId);
      if (it && filterCandidate(it)) {
        seenFallback.add(canonicalId);
        matches.push({ it, score: 500 - idx * 10 });
        usedFallback = true;
      }
    }
  }

  // Fallback 3: Multi-word relaxed OR match (requiring > 50% of meaningful tokens >= 3 chars)
  if (matches.length === 0 && tokenVariants.length >= 2) {
    const meaningful = tokenVariants.filter((g) => g[0]!.length >= 3);
    if (meaningful.length >= 2) {
      const minNeeded = Math.ceil(meaningful.length * 0.6);
      for (const it of candidates) {
        let hitCount = 0;
        for (const group of meaningful) {
          if (group.some((v) => it.normAll.includes(v))) hitCount++;
        }
        if (hitCount >= minNeeded) {
          const pop = popularityBoosts.get(it.id) ?? it.basePop;
          matches.push({ it, score: hitCount * 150 + Math.log10(pop + 1) * 40 });
        }
      }
      if (matches.length > 0) usedFallback = true;
    }
  }

  matches.sort((a, b) => b.score - a.score || a.it.id - b.it.id);

  const slice = matches.slice(start, start + PAGE_SIZE).map(({ it }, idx) => {
    const opdsRank = opdsRanks.get(it.id);
    const pop = Math.max(
      it.book.download_count,
      popularityBoosts.get(it.id) ?? 0,
      opdsRank !== undefined ? Math.max(1000, 60_000 - opdsRank * 800) : 0,
      Math.max(100, 5000 - (start + idx) * 20),
    );
    return { ...it.book, download_count: pop };
  });

  const hasMore = start + PAGE_SIZE < matches.length;
  const mergedMap = collectRelevantMergedMap(slice, catalog);
  return {
    count: matches.length,
    next: hasMore ? buildNextUrl(rawParams, page + 1) : null,
    previous: page > 1 ? buildNextUrl(rawParams, page - 1) : null,
    results: slice,
    ...(usedFallback ? { accentFallback: true } : {}),
    ...(mergedMap ? { merged_map: mergedMap } : {}),
  };
}

function buildNextUrl(params: URLSearchParams, nextPage: number): string {
  const u = new URL("https://gutendex.com/books/");
  for (const [k, v] of params.entries()) {
    if (k !== "page" && v) u.searchParams.set(k, v);
  }
  u.searchParams.set("page", String(nextPage));
  return u.toString();
}
