import { paginate } from "./paginate";
import { isHeading, plainText } from "./text-format";

export type BookPassageChunk = {
  id: string;
  index: number;
  pageNumber: number; // 1-based page number matching the reader
  chapterTitle: string;
  text: string;
  normalizedText: string;
  termFreq: Map<string, number>;
  length: number;
};

export type BookChapterOutline = {
  title: string;
  startPage: number; // 1-based
};

export type BookSearchIndex = {
  bookId: number;
  textLength: number;
  totalPages: number;
  chunks: BookPassageChunk[];
  chapters: BookChapterOutline[];
  docFreq: Map<string, number>;
  avgChunkLength: number;
};

export type PassageMatchSource = "retrieved" | "current_page";
export type PassageMatchKind =
  "exact_quote" | "chapter_ref" | "page_ref" | "lexical" | "current_page";

export type RetrievedPassage = {
  chunk: BookPassageChunk;
  score: number;
  source: PassageMatchSource;
  matchKind: PassageMatchKind;
};

export type RetrievalResult = {
  passages: RetrievedPassage[];
  totalChunksSearched: number;
  chapters: BookChapterOutline[];
  hasStrongTextMatch: boolean;
  requestedChapter?: string | undefined;
  requestedPage?: number | undefined;
  /** True if the student referenced a specific chapter/page number that could not be found. */
  missingReferenceNote?: string | undefined;
  /** True if answering requires text strictly past maxPageNumber (when spoiler protection is on). */
  futureMatchesDetected?: boolean | undefined;
  earliestFuturePage?: number | undefined;
  earliestFutureChapter?: string | undefined;
};

const MAX_INDEXED_BOOKS = 24;
const TARGET_CHUNK_CHARS = 780;
const MAX_CHUNK_CHARS = 1150;
const DEFAULT_MAX_PASSAGES = 5;
const DEFAULT_MAX_TOTAL_CHARS = 4500;

const indexCache = new Map<string, BookSearchIndex>();

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "done",
  "for",
  "from",
  "get",
  "got",
  "had",
  "has",
  "have",
  "he",
  "her",
  "here",
  "hers",
  "herself",
  "him",
  "himself",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "itself",
  "just",
  "like",
  "make",
  "me",
  "more",
  "most",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "out",
  "over",
  "say",
  "says",
  "said",
  "she",
  "should",
  "so",
  "some",
  "such",
  "tell",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "to",
  "too",
  "up",
  "us",
  "very",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "whom",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
  // Common conversational / reading-app filler terms
  "lex",
  "please",
  "explain",
  "mean",
  "means",
  "meaning",
  "book",
  "story",
  "novel",
  "chapter",
  "section",
  "page",
  "passage",
  "quote",
  "happen",
  "happens",
  "happened",
  "happening",
  "really",
  "think",
  "know",
  "about",
  "between",
  "describe",
  "summary",
  "summarize",
]);

const ROMAN_MAP: Record<string, number> = {
  i: 1,
  v: 5,
  x: 10,
  l: 50,
  c: 100,
  d: 500,
  m: 1000,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

export function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lightStem(token: string): string {
  if (token.length <= 4) return token;
  if (/[^a-z]/.test(token)) return token;
  if (token.endsWith("ies") && token.length > 5) return `${token.slice(0, -3)}y`;
  if (token.endsWith("ing") && token.length > 6) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 5) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 5 && /(?:s|sh|ch|x|z)es$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith("s") && !token.endsWith("ss") && token.length > 4) return token.slice(0, -1);
  return token;
}

export function tokenizeForSearch(text: string, keepStopWords = false): string[] {
  const tokens: string[] = [];

  // CJK characters (unigrams + bigrams) so Chinese books retrieve accurately
  const hanRuns = text.match(/\p{Script=Han}+/gu);
  if (hanRuns) {
    for (const run of hanRuns) {
      if (run.length === 1) {
        tokens.push(run);
      } else {
        for (let i = 0; i < run.length; i++) {
          tokens.push(run[i]!);
          if (i + 1 < run.length) {
            tokens.push(run.slice(i, i + 2));
          }
        }
      }
    }
  }

  const normalized = normalizeForSearch(text);
  const words = normalized.split(" ").filter(Boolean);
  for (const raw of words) {
    const word = raw.replace(/^'+|'+$/g, "").replace(/'s$/, "");
    if (word.length < 2) continue;
    if (!keepStopWords && STOP_WORDS.has(word)) continue;
    const stemmed = lightStem(word);
    if (!keepStopWords && STOP_WORDS.has(stemmed)) continue;
    tokens.push(stemmed);
  }

  return tokens;
}

function parseRomanNumeral(raw: string): number | null {
  const s = raw.toLowerCase();
  if (!/^[ivxlcdm]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const curr = ROMAN_MAP[s[i]!] ?? 0;
    const next = ROMAN_MAP[s[i + 1] ?? ""] ?? 0;
    if (curr < next) total -= curr;
    else total += curr;
  }
  return total > 0 && total <= 500 ? total : null;
}

function parseChapterNumber(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return n > 0 && n <= 500 ? n : null;
  }
  if (WORD_NUMBERS[cleaned] !== undefined) return WORD_NUMBERS[cleaned]!;
  return parseRomanNumeral(cleaned);
}

function extractChapterNumberFromTitle(title: string): number | null {
  const m =
    /^(?:chapter|book|part|stave|act|canto|section|letter|storia|chapitre|kapitel|capitolo|cap[ií]tulo|глава)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i.exec(
      title.trim(),
    );
  if (!m?.[1]) return null;
  return parseChapterNumber(m[1]);
}

export function buildBookIndex(bookId: number, text: string): BookSearchIndex {
  const paged = paginate(text);
  const chunks: BookPassageChunk[] = [];
  const chapters: BookChapterOutline[] = [];
  const sectionByPage = new Map<number, string>();

  for (const s of paged.sections) {
    const title = s.title.trim();
    if (!title) continue;
    if (!sectionByPage.has(s.page)) {
      sectionByPage.set(s.page, title);
    }
    chapters.push({ title: title.slice(0, 120), startPage: s.page + 1 });
  }

  let activeChapter = "";
  let pendingTexts: string[] = [];
  let pendingPage = 1;
  let pendingLen = 0;

  const flushPending = () => {
    if (pendingTexts.length === 0) return;
    const combined = pendingTexts.join("\n\n").trim();
    if (combined.length < 30) {
      pendingTexts = [];
      pendingLen = 0;
      return;
    }
    const tokens = tokenizeForSearch(combined);
    const termFreq = new Map<string, number>();
    for (const t of tokens) {
      termFreq.set(t, (termFreq.get(t) ?? 0) + 1);
    }
    const idx = chunks.length;
    chunks.push({
      id: `b${bookId}-c${idx}`,
      index: idx,
      pageNumber: pendingPage,
      chapterTitle: activeChapter,
      text: combined,
      normalizedText: normalizeForSearch(combined),
      termFreq,
      length: tokens.length,
    });
    pendingTexts = [];
    pendingLen = 0;
  };

  for (let pIdx = 0; pIdx < paged.pages.length; pIdx++) {
    const rawParas = paged.pages[pIdx] ?? [];
    for (const raw of rawParas) {
      const clean = plainText(raw).trim();
      if (!clean) continue;

      if (isHeading(raw)) {
        flushPending();
        activeChapter = clean.slice(0, 120);
        pendingPage = pIdx + 1;
        continue;
      }

      if (pendingTexts.length === 0) {
        pendingPage = pIdx + 1;
      }

      // If adding this paragraph would exceed MAX_CHUNK_CHARS, flush first
      if (pendingTexts.length > 0 && pendingLen + clean.length > MAX_CHUNK_CHARS) {
        flushPending();
        pendingPage = pIdx + 1;
      }

      // If a single paragraph is extraordinarily long, split into sentence-aware sub-chunks
      if (clean.length > MAX_CHUNK_CHARS) {
        flushPending();
        const sentences = clean.split(/(?<=[.!?。！？])\s+/);
        let bucket = "";
        for (const sent of sentences) {
          if (bucket && bucket.length + sent.length > TARGET_CHUNK_CHARS) {
            pendingTexts = [bucket];
            pendingPage = pIdx + 1;
            pendingLen = bucket.length;
            flushPending();
            bucket = sent;
          } else {
            bucket = bucket ? `${bucket} ${sent}` : sent;
          }
        }
        if (bucket) {
          pendingTexts = [bucket];
          pendingPage = pIdx + 1;
          pendingLen = bucket.length;
          flushPending();
        }
        continue;
      }

      pendingTexts.push(clean);
      pendingLen += clean.length;

      if (pendingLen >= TARGET_CHUNK_CHARS) {
        flushPending();
      }
    }
  }
  flushPending();

  const docFreq = new Map<string, number>();
  let totalLen = 0;
  for (const chunk of chunks) {
    totalLen += chunk.length;
    for (const term of chunk.termFreq.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }

  return {
    bookId,
    textLength: text.length,
    totalPages: paged.pages.length,
    chunks,
    chapters: chapters.slice(0, 60),
    docFreq,
    avgChunkLength: chunks.length > 0 ? totalLen / chunks.length : 1,
  };
}

export function getOrBuildBookIndex(bookId: number, text: string): BookSearchIndex {
  const cacheKey = `${bookId}:${text.length}`;
  const cached = indexCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    indexCache.delete(cacheKey);
    indexCache.set(cacheKey, cached);
    return cached;
  }
  const built = buildBookIndex(bookId, text);
  indexCache.set(cacheKey, built);
  if (indexCache.size > MAX_INDEXED_BOOKS) {
    const oldest = indexCache.keys().next().value;
    if (oldest !== undefined) indexCache.delete(oldest);
  }
  return built;
}

function extractQuotedPhrases(query: string): string[] {
  const phrases: string[] = [];
  const re = /["“]([^"”]{4,140})["”]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(query)) !== null) {
    const norm = normalizeForSearch(m[1] ?? "");
    if (norm.length >= 4) phrases.push(norm);
  }
  return phrases;
}

function extractRequestedChapterNumber(query: string): number | null {
  const m =
    /\b(?:chapter|chap\.?|part|book|stave|act|letter|canto)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i.exec(
      query,
    );
  if (!m?.[1]) return null;
  return parseChapterNumber(m[1]);
}

function extractRequestedPageNumber(query: string): number | null {
  const m = /\b(?:page|p\.)\s*(\d{1,4})\b/i.exec(query);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isPronounFollowUp(query: string): boolean {
  return (
    query.length <= 90 &&
    /\b(?:he|she|they|him|her|them|his|hers|their|it|its|that|those|there|this scene|that moment|what next|why did)\b/i.test(
      query,
    )
  );
}

export function retrieveBookPassages(
  index: BookSearchIndex,
  query: string,
  opts?: {
    currentPageNumber?: number | undefined;
    followUpContext?: string | undefined;
    maxPassages?: number | undefined;
    maxTotalChars?: number | undefined;
    /** When set (spoiler protection active), only chunks with pageNumber <= maxPageNumber are returned. */
    maxPageNumber?: number | undefined;
  },
): RetrievalResult {
  const maxPassages = opts?.maxPassages ?? DEFAULT_MAX_PASSAGES;
  const maxTotalChars = opts?.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;
  const maxPageNumber =
    typeof opts?.maxPageNumber === "number" && opts.maxPageNumber >= 1
      ? Math.floor(opts.maxPageNumber)
      : undefined;
  const totalChunks = index.chunks.length;

  if (totalChunks === 0) {
    return {
      passages: [],
      totalChunksSearched: 0,
      chapters: index.chapters,
      hasStrongTextMatch: false,
    };
  }

  const effectiveQuery =
    opts?.followUpContext && isPronounFollowUp(query) ? `${query} ${opts.followUpContext}` : query;

  const queryTokens = Array.from(new Set(tokenizeForSearch(effectiveQuery)));
  const primaryTokens = Array.from(new Set(tokenizeForSearch(query)));
  const quotedPhrases = extractQuotedPhrases(query);
  let requestedChapterNum = extractRequestedChapterNumber(query);
  if (requestedChapterNum === null) {
    const multiCh =
      /(?:第\s*(\d{1,3})\s*章|제?\s*(\d{1,3})\s*장|(?:chapitre|kapitel|capitolo|cap[ií]tulo|الفصل|अध्याय|глав[аеу])\s*(\d{1,3}))/i.exec(
        query,
      );
    if (multiCh) requestedChapterNum = Number(multiCh[1] ?? multiCh[2] ?? multiCh[3]);
  }
  let requestedPageNum = extractRequestedPageNumber(query);
  if (requestedPageNum === null) {
    const multiPg =
      /(?:第\s*(\d{1,5})\s*[页頁]|(\d{1,5})\s*ページ|(\d{1,5})\s*쪽|(?:p[aá]gina|seite|pagina|صفحة|पृष्ठ|страница)\s*(\d{1,5}))/i.exec(
        query,
      );
    if (multiPg) {
      requestedPageNum = Number(multiPg[1] ?? multiPg[2] ?? multiPg[3] ?? multiPg[4]);
    }
  }
  const asksBeginning =
    /\b(?:beginning|start of the book|opening|first chapter)\b|开头|開頭|第一章|principio|primer\s+cap[ií]tulo|d[eé]but\s+du\s+livre|premier\s+chapitre|anfang\s+des\s+buchs|erstes\s+kapitel|in[ií]cio\s+do\s+livro|primeiro\s+cap[ií]tulo|inizio\s+del\s+libro|primo\s+capitolo|最初|物語の始まり|처음|첫\s*장|بداية\s+الكتاب|الفصل\s+الأول|शुरुआत|पहला\s+अध्याय|начало\s+книги|перв(?:ая|ой)\s+глав/i.test(
      query,
    );
  const asksEnding =
    /\b(?:ending|end of the book|last chapter|final chapter|finale|how does (?:it|the (?:book|story|novel)) end|the (?:book|story|novel) ends)\b|结局|結局|结尾|結尾|最后|最後|怎么结束|怎麼結束|c[oó]mo\s+termina|al\s+final|[uú]ltimo\s+cap[ií]tulo|comment\s+(?:se\s+termine|finit)|la\s+fin\s+du\s+livre|dernier\s+chapitre|wie\s+endet|das\s+ende\s+des\s+buchs|letzte[sn]?\s+kapitel|como\s+termina|final\s+do\s+livro|come\s+finisce|fine\s+del\s+libro|ultimo\s+capitolo|結末|終わり|最後|どう終わ|결말|어떻게\s*끝나|마지막\s*장|نهاية\s+الكتاب|كيف\s+تنتهي|अंत|कैसे\s+ख़त्म|कैसे\s+खत्म|आखिरी\s+अध्याय|конец\s+книги|чем\s+заканчивается|последн(?:яя|ей)\s+глав/i.test(
      query,
    );
  const asksCurrentPage =
    /\b(?:this page|current page|right here|this paragraph|this line|this sentence|what am i reading|where am i)\b|这一页|這一頁|当前页|當前頁|esta\s+p[aá]gina|este\s+p[aá]rrafo|cette\s+page|ce\s+paragraphe|diese\s+seite|dieser\s+absatz|questa\s+pagina|questo\s+paragrafo|このページ|この段落|이\s*페이지|이\s*문단|هذه\s+الصفحة|هذا\s+المقطع|इस\s+पृष्ठ|यह\s+पेज|эта\s+страница|этот\s+абзац/i.test(
      query,
    );

  // Build normalized phrase n-grams (bigrams/trigrams) from content words for precision
  const normQueryWords = normalizeForSearch(query)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const queryBigrams: string[] = [];
  for (let i = 0; i + 1 < normQueryWords.length && queryBigrams.length < 10; i++) {
    queryBigrams.push(`${normQueryWords[i]} ${normQueryWords[i + 1]}`);
  }

  const requestedChapterChunks: BookPassageChunk[] = [];
  let requestedChapterLabel: string | undefined;
  let missingReferenceNote: string | undefined;

  if (requestedChapterNum !== null) {
    for (const c of index.chunks) {
      if (extractChapterNumberFromTitle(c.chapterTitle) === requestedChapterNum) {
        requestedChapterChunks.push(c);
        if (!requestedChapterLabel) requestedChapterLabel = c.chapterTitle;
      }
    }
    if (requestedChapterChunks.length === 0) {
      missingReferenceNote = `No chapter numbered ${requestedChapterNum} was found in this book's headings.`;
    }
  }

  if (requestedPageNum !== null && requestedPageNum > index.totalPages) {
    missingReferenceNote = `The book has ${index.totalPages} pages in the reader, so page ${requestedPageNum} does not exist.`;
  }

  // BM25 scoring across all chunks
  const k1 = 1.4;
  const b = 0.75;
  const scored: RetrievedPassage[] = [];
  let maxLexicalScore = 0;

  for (const chunk of index.chunks) {
    let bm25 = 0;
    let matchedPrimaryCount = 0;

    for (const term of queryTokens) {
      const tf = chunk.termFreq.get(term);
      if (!tf) continue;
      if (primaryTokens.includes(term)) matchedPrimaryCount++;
      const df = index.docFreq.get(term) ?? 1;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + (b * chunk.length) / index.avgChunkLength);
      bm25 += idf * ((tf * (k1 + 1)) / denom);
    }

    let exactQuoteHit = false;
    for (const phrase of quotedPhrases) {
      if (chunk.normalizedText.includes(phrase)) {
        bm25 += 25;
        exactQuoteHit = true;
      }
    }

    // Small boost for consecutive content-word matches
    for (const bg of queryBigrams) {
      if (chunk.normalizedText.includes(bg)) {
        bm25 += 2.2;
      }
    }

    let chapterHit = false;
    if (
      requestedChapterNum !== null &&
      extractChapterNumberFromTitle(chunk.chapterTitle) === requestedChapterNum
    ) {
      bm25 += 8;
      chapterHit = true;
    }

    let pageHit = false;
    if (requestedPageNum !== null && chunk.pageNumber === requestedPageNum) {
      bm25 += 12;
      pageHit = true;
    } else if (requestedPageNum !== null && Math.abs(chunk.pageNumber - requestedPageNum) === 1) {
      bm25 += 3;
    }

    if (asksBeginning && chunk.index <= 2) {
      bm25 += 12 - chunk.index * 2;
    }
    if (asksEnding && chunk.index >= totalChunks - 3) {
      bm25 += 12 - (totalChunks - 1 - chunk.index) * 2;
    }

    // Tiny proximity bonus for current page if the query has real lexical overlap
    if (
      opts?.currentPageNumber &&
      chunk.pageNumber === opts.currentPageNumber &&
      (bm25 > 0 || asksCurrentPage)
    ) {
      bm25 += asksCurrentPage ? 10 : 1.0;
    }

    // Ensure chapter title matches boost score slightly (e.g. asking about "Rabbit-Hole" or "Cyclone")
    if (queryTokens.length > 0 && chunk.chapterTitle) {
      const chTokens = new Set(tokenizeForSearch(chunk.chapterTitle));
      for (const term of primaryTokens) {
        if (chTokens.has(term)) bm25 += 1.5;
      }
    }

    if (bm25 > 0 || chapterHit || pageHit) {
      if (matchedPrimaryCount > 0 || exactQuoteHit) {
        maxLexicalScore = Math.max(maxLexicalScore, bm25);
      }
      const matchKind: PassageMatchKind = exactQuoteHit
        ? "exact_quote"
        : pageHit
          ? "page_ref"
          : chapterHit
            ? "chapter_ref"
            : "lexical";

      scored.push({
        chunk,
        score: bm25,
        source: "retrieved",
        matchKind,
      });
    }
  }

  scored.sort((a, b2) => b2.score - a.score || a.chunk.index - b2.chunk.index);

  // Partition scored chunks into allowed (<= maxPageNumber) vs future (> maxPageNumber)
  const isAllowedPage = (pageNum: number) =>
    maxPageNumber === undefined || pageNum <= maxPageNumber;

  const allowedScored = scored.filter((item) => isAllowedPage(item.chunk.pageNumber));
  const futureScored =
    maxPageNumber === undefined
      ? []
      : scored.filter((item) => !isAllowedPage(item.chunk.pageNumber));

  let futureMatchesDetected = false;
  let earliestFuturePage: number | undefined;
  let earliestFutureChapter: string | undefined;

  if (maxPageNumber !== undefined) {
    const requestedFutureChapter =
      requestedChapterChunks.length > 0 && requestedChapterChunks[0]!.pageNumber > maxPageNumber;
    const requestedFuturePage =
      requestedPageNum !== null &&
      requestedPageNum <= index.totalPages &&
      requestedPageNum > maxPageNumber;
    const requestedFutureEnding = asksEnding && maxPageNumber < index.totalPages;

    const topAllowedScore = allowedScored[0]?.score ?? 0;
    const topFuture = futureScored[0];
    const strongFutureOnly = Boolean(
      topFuture &&
      (topFuture.matchKind === "exact_quote" || topFuture.score >= 5.5) &&
      topAllowedScore < Math.min(2.2, topFuture.score * 0.55),
    );

    if (requestedFutureChapter) {
      futureMatchesDetected = true;
      earliestFuturePage = requestedChapterChunks[0]!.pageNumber;
      earliestFutureChapter = requestedChapterChunks[0]!.chapterTitle || undefined;
    } else if (requestedFuturePage) {
      futureMatchesDetected = true;
      earliestFuturePage = requestedPageNum ?? undefined;
      const targetChunk = index.chunks.find((c) => c.pageNumber >= requestedPageNum!);
      earliestFutureChapter = targetChunk?.chapterTitle || undefined;
    } else if (requestedFutureEnding) {
      futureMatchesDetected = true;
      const lastChapter = index.chapters.at(-1);
      earliestFutureChapter = lastChapter?.title;
      earliestFuturePage = lastChapter?.startPage ?? index.totalPages;
    } else if (strongFutureOnly && topFuture) {
      futureMatchesDetected = true;
      earliestFuturePage = topFuture.chunk.pageNumber;
      earliestFutureChapter = topFuture.chunk.chapterTitle || undefined;
    }
  }

  // Select diverse top passages strictly from allowed chunks under the character budget
  const selected: RetrievedPassage[] = [];
  const usedIds = new Set<string>();
  let totalChars = 0;

  // If the student asked about a specific allowed chapter, guarantee its opening chunk is included first
  if (requestedChapterChunks.length > 0 && isAllowedPage(requestedChapterChunks[0]!.pageNumber)) {
    const first = requestedChapterChunks[0]!;
    selected.push({
      chunk: first,
      score: 100,
      source: "retrieved",
      matchKind: "chapter_ref",
    });
    usedIds.add(first.id);
    totalChars += first.text.length;
  }

  // Reserve a slot for the student's current page when valid (never past maxPageNumber)
  const currentPageChunk =
    opts?.currentPageNumber && opts.currentPageNumber >= 1
      ? (index.chunks.find(
          (c) => c.pageNumber === opts.currentPageNumber && isAllowedPage(c.pageNumber),
        ) ??
        [...index.chunks]
          .reverse()
          .find((c) => c.pageNumber <= (maxPageNumber ?? opts.currentPageNumber!)))
      : undefined;

  const targetPassages = Math.max(1, maxPassages);
  const reserveCurrentSlot =
    currentPageChunk &&
    !usedIds.has(currentPageChunk.id) &&
    (asksCurrentPage || selected.length < targetPassages);

  for (const item of allowedScored) {
    if (selected.length >= (reserveCurrentSlot ? targetPassages - 1 : targetPassages)) break;
    if (usedIds.has(item.chunk.id)) continue;
    // Skip very weak accidental hits unless we have almost nothing
    if (selected.length >= 2 && item.score < 1.2) continue;
    if (totalChars + item.chunk.text.length > maxTotalChars && selected.length >= 2) continue;
    selected.push(item);
    usedIds.add(item.chunk.id);
    totalChars += item.chunk.text.length;
  }

  // Always include the student's current page as context if not already retrieved and space allows
  if (currentPageChunk && !usedIds.has(currentPageChunk.id)) {
    const remainingBudget = maxTotalChars + 900 - totalChars;
    if (remainingBudget >= 150 || selected.length === 0) {
      const clipped =
        currentPageChunk.text.length > Math.min(900, Math.max(300, remainingBudget))
          ? `${currentPageChunk.text.slice(0, Math.min(900, Math.max(300, remainingBudget))).trim()}…`
          : currentPageChunk.text;
      selected.push({
        chunk: { ...currentPageChunk, text: clipped },
        score: asksCurrentPage ? 10 : 0.1,
        source: "current_page",
        matchKind: "current_page",
      });
    }
  } else if (currentPageChunk && asksCurrentPage) {
    // Elevate already-selected current page chunk so its source accurately reflects current_page
    const existingIdx = selected.findIndex((p) => p.chunk.id === currentPageChunk.id);
    if (existingIdx >= 0) {
      const existing = selected[existingIdx]!;
      selected[existingIdx] = {
        ...existing,
        source: "current_page",
        matchKind: existing.matchKind === "lexical" ? "current_page" : existing.matchKind,
      };
    }
  }

  const hasStrongTextMatch =
    selected.some(
      (p) =>
        p.matchKind === "exact_quote" ||
        p.matchKind === "chapter_ref" ||
        p.matchKind === "page_ref",
    ) ||
    maxLexicalScore >= 2.2 ||
    asksCurrentPage ||
    asksBeginning ||
    asksEnding;

  return {
    passages: selected,
    totalChunksSearched: totalChunks,
    chapters:
      maxPageNumber === undefined
        ? index.chapters
        : index.chapters.filter((ch) => ch.startPage <= maxPageNumber),
    hasStrongTextMatch,
    requestedChapter: requestedChapterLabel,
    requestedPage: requestedPageNum ?? undefined,
    missingReferenceNote,
    futureMatchesDetected,
    earliestFuturePage,
    earliestFutureChapter,
  };
}

export function buildExcerpt(text: string, query: string, maxLen = 220): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLen) return flat;

  const quoted = extractQuotedPhrases(query);
  const tokens = tokenizeForSearch(query);
  const lower = normalizeForSearch(flat);

  let anchorIdx = 0;
  if (quoted[0]) {
    const qIdx = lower.indexOf(quoted[0]);
    if (qIdx >= 0) anchorIdx = qIdx;
  } else {
    for (const t of tokens) {
      const tIdx = lower.indexOf(t);
      if (tIdx >= 0) {
        anchorIdx = tIdx;
        break;
      }
    }
  }

  const start = Math.max(0, anchorIdx - 60);
  const slice = flat.slice(start, start + maxLen);
  const prefix = start > 0 ? "…" : "";
  const suffix = start + maxLen < flat.length ? "…" : "";
  return `${prefix}${slice.trim()}${suffix}`;
}
