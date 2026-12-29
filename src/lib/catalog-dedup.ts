import { normalizeTitle } from "./book-display";
import { stripGutenbergBoilerplate } from "./book-text-loader";
import type { BookContributor, ContributorRole, GBook, GPerson } from "./gutendex";

export type EditionQualifierSummary = {
  language: string;
  volumeTag: string;
  issueOrYearTag: string;
  isAbridged: boolean;
  isPlayOrDrama: boolean;
  isManuscript: boolean;
  translatorKey: string;
};

export type MergeAuditGroup = {
  canonicalKey: string;
  primaryId: number;
  primaryTitle: string;
  mergedIds: number[];
  mergedTitles: string[];
  reason: string;
};

export type DedupReport = {
  primaryBooks: GBook[];
  duplicateToPrimary: Record<number, number>;
  mergedGroups: MergeAuditGroup[];
};

const ROLE_PATTERNS: { re: RegExp; role: ContributorRole }[] = [
  { re: /\billustrator\b|\bengraver\b|\bphotographer\b|\bartist\b/i, role: "illustrator" },
  { re: /\btranslator\b/i, role: "translator" },
  { re: /\beditor\b|\bcompiler\b|\bannotator\b|\bcommentator\b/i, role: "editor" },
  { re: /\badapter\b|\babridger\b|\breteller\b/i, role: "adapter" },
  {
    re: /\bcontributor\b|\bother\b|\bintroducer\b|\bauthor of introduction\b|\bpreface\b|\bproem\b/i,
    role: "contributor",
  },
];

export function foldCatalogText(s: string): string {
  return s
    .replace(/\s+&\s+/g, " and ")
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

export function classifyBracketRole(tagContent: string): ContributorRole {
  for (const { re, role } of ROLE_PATTERNS) {
    if (re.test(tagContent)) return role;
  }
  return "contributor";
}

/**
 * Parses a raw Project Gutenberg CSV contributor entry such as
 * "Merrill, Frank T., 1848-1923 [Illustrator]" into structured name, dates, and role.
 */
export function parseCsvContributor(raw: string): BookContributor {
  const bracketMatches = [...raw.matchAll(/\[([^\]]+)\]/g)];
  const role: ContributorRole = bracketMatches.length
    ? classifyBracketRole(bracketMatches.map((m) => m[1]).join(" "))
    : "author";

  let s = raw.replace(/\s*\[[^\]]+\]\s*/g, " ").trim();
  let birth: number | null = null;
  let death: number | null = null;

  const yearMatch = s.match(/,\s*(\d{3,4})\s*-\s*(\d{3,4})?\s*$/);
  if (yearMatch) {
    birth = Number(yearMatch[1]) || null;
    death = yearMatch[2] ? Number(yearMatch[2]) || null : null;
    s = s.slice(0, yearMatch.index).trim();
  } else {
    s = s
      .replace(
        /,\s*(?:active|fl\.?|ca\.?|c\.?)?\s*\d{2,4}\??\s*(?:BCE|CE|AD|BC)?(?:\s*-\s*\d{2,4}\??\s*(?:BCE|CE|AD|BC)?)?\s*$/i,
        "",
      )
      .trim();
  }

  s = s.replace(/,\s*$/, "").trim() || "Unknown";
  return { name: s, birth_year: birth, death_year: death, role };
}

function inferRoleFromTitle(name: string, titleLower: string): ContributorRole {
  const clean = name.replace(/\([^)]*\)/g, "").trim();
  const surname = foldCatalogText(clean.split(",")[0] ?? clean).split(" ")[0] ?? "";
  if (surname.length < 3) return "author";

  const escaped = surname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`\\billustrat\\w*\\s+by\\b[^;:.]*\\b${escaped}\\b`, "i").test(titleLower)) {
    return "illustrator";
  }
  if (new RegExp(`\\btranslat\\w*\\s+by\\b[^;:.]*\\b${escaped}\\b`, "i").test(titleLower)) {
    return "translator";
  }
  if (new RegExp(`\\bedit\\w*\\s+by\\b[^;:.]*\\b${escaped}\\b`, "i").test(titleLower)) {
    return "editor";
  }
  if (
    new RegExp(`\\b(?:abridged|retold|adapted)\\s+by\\b[^;:.]*\\b${escaped}\\b`, "i").test(
      titleLower,
    )
  ) {
    return "adapter";
  }
  if (
    new RegExp(
      `\\bwith\\s+(?:a|an)\\s+(?:proem|introduction|preface|foreword|memoir|biographical sketch)\\s+by\\b[^;:.]*\\b${escaped}\\b`,
      "i",
    ).test(titleLower)
  ) {
    return "contributor";
  }
  return "author";
}

/**
 * Splits raw CSV contributors into true primary authors vs non-author contributors
 * (illustrators, translators, editors, etc.). Uses title cues when multi-contributor
 * records omit bracket tags (e.g. "With a Proem by Austin Dobson").
 */
export function splitContributorsByRole(
  parsed: BookContributor[],
  title = "",
): {
  authors: GPerson[];
  translators: GPerson[];
  contributors: BookContributor[];
} {
  const titleLower = title.toLowerCase();
  const refined =
    parsed.length > 1 && titleLower
      ? parsed.map((c) => {
          if (c.role !== "author") return c;
          const inferred = inferRoleFromTitle(c.name, titleLower);
          return inferred !== "author" ? { ...c, role: inferred } : c;
        })
      : parsed;

  const primary = refined.filter((c) => c.role === "author");
  const fallbackAuthors =
    primary.length > 0 ? primary : refined.filter((c) => c.role !== "illustrator");
  const finalAuthors = (fallbackAuthors.length > 0 ? fallbackAuthors : refined).map((c) => ({
    name: c.name,
    birth_year: c.birth_year,
    death_year: c.death_year,
  }));

  const translators = refined
    .filter((c) => c.role === "translator")
    .map((c) => ({ name: c.name, birth_year: c.birth_year, death_year: c.death_year }));

  return {
    authors: finalAuthors,
    translators,
    contributors: refined,
  };
}

/**
 * Normalizes contributors on incoming Gutendex or catalog book records:
 * reclassifies bracketed roles or co-listed illustrators/translators/editors mentioned
 * in the title (e.g. "Illustrated by Frank T. Merrill") when a primary author exists.
 */
export function normalizeBookContributors(book: GBook): GBook {
  if (!book || !book.title) return book;

  const titleLower = book.title.toLowerCase();
  const rawAuthors = book.authors ?? [];
  const rawTranslators = book.translators ?? [];

  const sourceContributors: BookContributor[] =
    book.contributors && book.contributors.length > 0
      ? book.contributors
      : [
          ...rawAuthors.map((a) =>
            /\[[^\]]+\]/.test(a.name)
              ? parseCsvContributor(a.name)
              : {
                  name: a.name,
                  birth_year: a.birth_year ?? null,
                  death_year: a.death_year ?? null,
                  role: "author" as ContributorRole,
                },
          ),
          ...rawTranslators
            .filter((t) => !rawAuthors.some((a) => a.name === t.name))
            .map((t) => ({
              name: t.name,
              birth_year: t.birth_year ?? null,
              death_year: t.death_year ?? null,
              role: "translator" as ContributorRole,
            })),
        ];

  const { authors, translators, contributors } = splitContributorsByRole(
    sourceContributors,
    titleLower,
  );
  return {
    ...book,
    authors,
    translators: translators.length > 0 ? translators : book.translators,
    contributors,
  };
}

export function extractVolumeTag(title: string): string {
  const m =
    title.match(/\b(?:volume|vol\.?|part|tome|band|teil|book)\s*(\d+|[ivx]+)\b/i) ??
    title.match(/\b(\d+)\s*\(\s*of\s*\d+\s*\)/i);
  if (!m) return "";
  const raw = m[1]!.toLowerCase();
  const romanMap: Record<string, string> = {
    i: "1",
    ii: "2",
    iii: "3",
    iv: "4",
    v: "5",
    vi: "6",
    vii: "7",
    viii: "8",
    ix: "9",
    x: "10",
  };
  return `vol-${romanMap[raw] ?? raw}`;
}

export function extractIssueOrYearTag(title: string): string {
  const issueMatch = title.match(/\b(?:no\.?|number|issue|#)\s*(\d+)\b/i);
  if (issueMatch) return `no-${issueMatch[1]}`;
  // Distinguish annuals, factbooks, almanacs, or explicit year-stamped titles
  const yearMatch = title.match(/(?:^|[\s,(])(1[789]\d{2}|20[0-2]\d)(?:$|[\s,)])/);
  if (yearMatch) return `yr-${yearMatch[1]}`;
  return "";
}

export function extractEditionQualifiers(book: GBook): EditionQualifierSummary {
  const title = book.title ?? "";
  const subjectsText = [...(book.subjects ?? []), ...(book.bookshelves ?? [])].join(" ");
  const language = (book.languages?.[0] ?? "en").toLowerCase();
  const volumeTag = extractVolumeTag(title);
  const issueOrYearTag = extractIssueOrYearTag(title);

  const isAbridged =
    /\b(abridged|retold|simplified|words of one syllable|young folks(?:'|’)? edition|easy reader|condensed)\b/i.test(
      `${title} ${subjectsText}`,
    );

  const hasDramaCue = /\b(a play|drama|dramatized|stage version|libretto)\b/i.test(title);
  const hasFictionSubject = /\b(fiction|novels|stories|fairy tales)\b/i.test(subjectsText);
  const hasDramaSubject = /\bdrama\b/i.test(subjectsText);
  const isPlayOrDrama = hasDramaCue || (hasDramaSubject && !hasFictionSubject);

  const isManuscript = /\b(original manuscript|manuscript facsimile)\b/i.test(title);

  const translators = (book.contributors ?? [])
    .filter((c) => c.role === "translator")
    .map((c) => foldCatalogText(c.name.split(",")[0] ?? c.name))
    .filter(Boolean)
    .sort();
  const translatorKey = translators.join("+");

  return {
    language,
    volumeTag,
    issueOrYearTag,
    isAbridged,
    isPlayOrDrama,
    isManuscript,
    translatorKey,
  };
}

/**
 * Normalizes a book title into a canonical work title by ignoring capitalization,
 * punctuation, edition clutter, and alternative subtitles (e.g. "; Or, Meg, Jo, Beth, and Amy").
 */
export function canonicalWorkTitle(rawTitle: string): {
  canonical: string;
  hasSubtitleOrEditionClutter: boolean;
} {
  const display = normalizeTitle(rawTitle);
  const original = display.fullTitle;
  let cleaned = original;

  // Strip catalog/edition noise descriptors
  cleaned = cleaned
    .replace(
      /\(\s*(?:illustrated|unabridged|annotated|complete|html edition|large print)\s*\)/gi,
      "",
    )
    .replace(/\[\s*(?:illustrated|with illustrations|frontispiece|ebook[^[\]]*)\s*\]/gi, "")
    .replace(/\b(?:html|illustrated|unabridged|complete|annotated|revised)\s+edition\b/gi, "")
    .replace(
      /\.?\s*with\s+(?:a proem|an introduction|notes|illustrations|\d+\s+illustrations)[^:;]*/gi,
      "",
    )
    .replace(/\.?\s*illustrated\s+by\s+[^:;]*/gi, "")
    .trim();

  // Remove classic alternate-title clauses introduced by "; or," / ": or," / "; being" / ": being"
  const altSplit = cleaned.search(/\s*(?:;|:(?!\s*\d)|,|—)\s*(?:or\b|being\s+a\b|otherwise\b)/i);
  if (altSplit > 2) {
    cleaned = cleaned.slice(0, altSplit).trim();
  }

  // Strip trailing colon subtitle ONLY if it is a generic work/edition descriptor
  // (e.g. ": A Novel", ": A Tale", ": Illustrated") rather than a distinct series book title
  // (e.g. "The Wonder Island Boys: Exploring the Island" vs ": The Tribesmen").
  const colonIdx = cleaned.indexOf(":");
  if (colonIdx > 2) {
    const before = cleaned.slice(0, colonIdx).trim();
    const after = cleaned.slice(colonIdx + 1).trim();
    const isGenericDescriptor =
      /^(?:or\b|being\b|illustrated\b|html\b|large print\b|unabridged\b|complete\b|annotated\b|(?:a|an)\s+(?:novel|story|tale|romance|comedy|tragedy|drama|play|poem|poems|fable|fantasy|sketch|sketches|narrative|memoir|biography|roman|cuento|historia)\b)/i.test(
        after,
      ) || /^(?:peter and wendy|the modern prometheus)$/i.test(after);
    if (isGenericDescriptor) {
      cleaned = before;
    }
  }

  cleaned = cleaned.replace(/\s+in\s+prose$/i, "").trim();

  const canonical = foldCatalogText(cleaned);
  return {
    canonical: canonical || foldCatalogText(original),
    hasSubtitleOrEditionClutter:
      cleaned.length < original.length - 1 || /illustrated/i.test(original),
  };
}

export function isAmbiguousAuthorKey(key: string): boolean {
  return key === "unknown" || key === "anonymous" || key === "various";
}

export function canonicalAuthorKey(book: GBook): string {
  const normalized = normalizeBookContributors(book);
  const authors = normalized.authors ?? [];
  if (!authors.length) return "unknown";

  const keys = authors
    .map((a) => {
      const cleanName = a.name.replace(/\([^)]*\)/g, "").trim();
      const parts = cleanName.split(",").map((p) => foldCatalogText(p));
      const last = (parts[0] ?? "").trim();
      const firstToken = (parts[1] ?? "").split(" ").find((w) => w.length > 0) ?? "";
      if (!last || last === "unknown" || last === "anonymous" || last === "various") {
        return last === "various" ? "various" : last === "anonymous" ? "anonymous" : "";
      }
      const yr = a.birth_year ? `:${a.birth_year}` : "";
      return `${last}:${firstToken.slice(0, 4)}${yr}`;
    })
    .filter(Boolean)
    .sort();

  return keys.length > 0 ? keys.join("|") : "unknown";
}

/**
 * Checks whether two author keys match, tolerating missing birth years on one side
 * (e.g. "alcott:loui:1832" vs "alcott:loui") while rejecting differing authors or dates.
 */
export function authorsCompatible(keyA: string, keyB: string): boolean {
  if (isAmbiguousAuthorKey(keyA) || isAmbiguousAuthorKey(keyB)) return false;
  if (keyA === keyB) return true;
  const partsA = keyA.split("|");
  const partsB = keyB.split("|");
  if (partsA.length !== partsB.length) return false;
  for (let i = 0; i < partsA.length; i++) {
    const [lastA, firstA, yrA] = partsA[i]!.split(":");
    const [lastB, firstB, yrB] = partsB[i]!.split(":");
    if (lastA !== lastB) return false;
    if (firstA && firstB && firstA[0] !== firstB[0]) return false;
    if (firstA && firstB && firstA.length >= 3 && firstB.length >= 3 && firstA !== firstB) {
      return false;
    }
    if (yrA && yrB && Math.abs(Number(yrA) - Number(yrB)) > 2) return false;
  }
  return true;
}

export function canonicalWorkKey(book: GBook): string {
  const { canonical } = canonicalWorkTitle(book.title);
  const q = extractEditionQualifiers(book);
  const authorKey = canonicalAuthorKey(book);
  // Strip trailing birth years inside group key so records with/without dates group together
  const authorBase = authorKey
    .split("|")
    .map((part) => part.split(":").slice(0, 2).join(":"))
    .join("|");

  return [
    canonical,
    authorBase,
    q.language,
    q.volumeTag || "single",
    q.issueOrYearTag || "undated",
    q.isAbridged ? "abridged" : "full",
    q.isPlayOrDrama ? "drama" : "prose",
    q.isManuscript ? "ms" : "pub",
    q.translatorKey || "orig",
  ].join("::");
}

export function computeContentShingles(rawText: string, shingleSize = 4): Set<string> {
  const stripped = stripGutenbergBoilerplate(rawText);
  const norm = foldCatalogText(stripped);
  const words = norm.split(" ").filter(Boolean);
  const shingles = new Set<string>();
  if (words.length < shingleSize) {
    if (words.length > 0) shingles.add(words.join(" "));
    return shingles;
  }

  // Sample opening, middle, and ending sections evenly for O(1) bounded memory
  const sampleOffsets = [0];
  if (words.length > 1200) sampleOffsets.push(Math.floor(words.length / 2));
  if (words.length > 2400) sampleOffsets.push(Math.max(0, words.length - 600));

  for (const start of sampleOffsets) {
    const end = Math.min(words.length - shingleSize, start + 500);
    for (let i = start; i <= end; i++) {
      shingles.add(words.slice(i, i + shingleSize).join(" "));
    }
  }
  return shingles;
}

export function compareBookContent(textA: string, textB: string): number {
  const a = computeContentShingles(textA);
  const b = computeContentShingles(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const s of a) {
    if (b.has(s)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function hasUsableTextFormat(book: GBook): boolean {
  const entries = Object.entries(book.formats ?? {});
  if (entries.length === 0) return true; // Minimal metadata objects remain eligible
  return entries.some(
    ([mime, url]) =>
      !url.endsWith(".zip") && (mime.startsWith("text/html") || mime.startsWith("text/plain")),
  );
}

export function scorePrimaryEdition(book: GBook): number {
  let score = 0;
  if (hasUsableTextFormat(book)) score += 10_000;
  const formats = book.formats ?? {};
  if (Object.keys(formats).some((k) => k.startsWith("text/html"))) score += 300;
  if (Object.keys(formats).some((k) => k.startsWith("text/plain") && k.includes("utf-8"))) {
    score += 250;
  }

  const hasCatalogNoise =
    /\b(?:html edition|illustrated edition|large print|annotated edition|with (?:a proem|an introduction|notes)|\billustrated by)\b/i.test(
      book.title,
    ) || /\b(?:illustrated)\b/i.test(book.title);
  if (!hasCatalogNoise) score += 180;

  score += Math.log10(Math.max(0, book.download_count ?? 0) + 1) * 300;

  // Classic canonical PG numbers (#11, #16, #46, #55, #84, #120, #514, #1342) are earliest base texts
  if (book.id <= 2000) score += 280;
  else if (book.id <= 10000) score += 100;

  return score;
}

function hasSharedSubjects(a: GBook, b: GBook): boolean {
  const normSet = (book: GBook) =>
    new Set(
      [...(book.subjects ?? []), ...(book.bookshelves ?? [])]
        .map((s) => foldCatalogText(s))
        .filter((s) => s.length >= 4),
    );
  const sa = normSet(a);
  const sb = normSet(b);
  if (sa.size === 0 || sb.size === 0) return false;
  for (const s of sa) {
    if (sb.has(s)) return true;
  }
  return false;
}

const GENERIC_WORK_TITLES = new Set([
  "poems",
  "stories",
  "short stories",
  "fairy tales",
  "essays",
  "works",
  "letters",
  "songs",
  "ballads",
  "fables",
]);

/**
 * Deduplicates catalog records that represent the same underlying literary work,
 * checking normalized title, canonical authors, edition qualifiers, subjects, and optional book content.
 * Preserves translations, abridged versions, plays/adaptations, and distinct volumes.
 */
export function deduplicateCatalogBooks(
  books: GBook[],
  options?: { textById?: ReadonlyMap<number, string> | Record<number, string> },
): DedupReport {
  const buckets = new Map<string, GBook[]>();
  const normalizedBooks = books.map(normalizeBookContributors);

  for (const book of normalizedBooks) {
    if (!book || !book.title) {
      // Keep minimal/partial objects intact without title-key grouping
      const list = buckets.get(`__id:${book?.id ?? "unknown"}`) ?? [];
      list.push(book);
      buckets.set(`__id:${book?.id ?? "unknown"}`, list);
      continue;
    }
    const key = canonicalWorkKey(book);
    const list = buckets.get(key) ?? [];
    list.push(book);
    buckets.set(key, list);
  }

  const getText = (id: number): string | undefined => {
    const src = options?.textById;
    if (!src) return undefined;
    return src instanceof Map ? src.get(id) : src[id];
  };

  const primaryBooks: GBook[] = [];
  const duplicateToPrimary: Record<number, number> = {};
  const mergedGroups: MergeAuditGroup[] = [];

  for (const [key, candidates] of buckets.entries()) {
    if (candidates.length === 1) {
      primaryBooks.push(candidates[0]!);
      continue;
    }

    // Sub-cluster by compatible authors (strict birth-year check), subject/content confirmation
    const subClusters: GBook[][] = [];
    for (const book of candidates) {
      const bookAuthorKey = canonicalAuthorKey(book);
      const bookText = getText(book.id);

      let placed = false;
      for (const cluster of subClusters) {
        const rep = cluster[0]!;
        const repAuthorKey = canonicalAuthorKey(rep);
        const repText = getText(rep.id);

        if (isAmbiguousAuthorKey(bookAuthorKey) || isAmbiguousAuthorKey(repAuthorKey)) {
          // Never merge anonymous/unknown/various works purely on title similarity unless
          // book content is available and highly similar, or both share specific non-generic metadata.
          if (bookText && repText) {
            if (compareBookContent(bookText, repText) < 0.4) continue;
          } else {
            const { canonical } = canonicalWorkTitle(book.title);
            if (
              bookAuthorKey !== repAuthorKey ||
              GENERIC_WORK_TITLES.has(canonical) ||
              canonical.split(" ").length < 2 ||
              !hasSharedSubjects(book, rep)
            ) {
              continue;
            }
          }
        } else if (!authorsCompatible(bookAuthorKey, repAuthorKey)) {
          continue;
        }

        if (bookText && repText) {
          const sim = compareBookContent(bookText, repText);
          if (sim < 0.25) continue;
        }
        cluster.push(book);
        placed = true;
        break;
      }
      if (!placed) subClusters.push([book]);
    }

    for (const cluster of subClusters) {
      if (cluster.length === 1) {
        primaryBooks.push(cluster[0]!);
        continue;
      }

      const sorted = [...cluster].sort(
        (a, b) => scorePrimaryEdition(b) - scorePrimaryEdition(a) || a.id - b.id,
      );
      const best = sorted[0]!;
      const others = sorted.slice(1);
      const combinedDownloads = Math.max(
        best.download_count ?? 0,
        ...sorted.map((s) => s.download_count ?? 0),
      );

      const enrichedPrimary: GBook = {
        ...best,
        download_count: combinedDownloads,
        alternate_editions: others.map((o) => ({
          id: o.id,
          title: o.title,
          download_count: o.download_count ?? 0,
        })),
      };

      primaryBooks.push(enrichedPrimary);
      for (const o of others) {
        duplicateToPrimary[o.id] = best.id;
      }
      mergedGroups.push({
        canonicalKey: key,
        primaryId: best.id,
        primaryTitle: best.title,
        mergedIds: others.map((o) => o.id),
        mergedTitles: others.map((o) => o.title),
        reason: `Matched normalized title, canonical author (${best.authors[0]?.name ?? "Unknown"}), language, and edition type`,
      });
    }
  }

  return { primaryBooks, duplicateToPrimary, mergedGroups };
}
