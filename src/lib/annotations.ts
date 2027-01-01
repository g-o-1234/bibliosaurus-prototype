import type { Segment } from "./text-format";

export type HighlightColor = "yellow" | "green" | "blue" | "pink";

export const HIGHLIGHT_COLOR_OPTIONS: {
  id: HighlightColor;
  label: string;
  swatchClass: string;
  lightClass: string;
  darkClass: string;
}[] = [
  {
    id: "yellow",
    label: "Sunlit Yellow",
    swatchClass: "bg-amber-300 border-amber-500",
    lightClass: "bg-amber-200/80 text-stone-950 rounded-[3px]",
    darkClass: "bg-amber-400/20 text-amber-50 border-b border-amber-300/80 rounded-[3px]",
  },
  {
    id: "green",
    label: "Fern Green",
    swatchClass: "bg-emerald-300 border-emerald-500",
    lightClass: "bg-emerald-200/75 text-emerald-950 rounded-[3px]",
    darkClass: "bg-emerald-400/22 text-emerald-50 border-b border-emerald-300/80 rounded-[3px]",
  },
  {
    id: "blue",
    label: "Lagoon Blue",
    swatchClass: "bg-sky-300 border-sky-500",
    lightClass: "bg-sky-200/80 text-sky-950 rounded-[3px]",
    darkClass: "bg-sky-400/22 text-sky-50 border-b border-sky-300/80 rounded-[3px]",
  },
  {
    id: "pink",
    label: "Berry Pink",
    swatchClass: "bg-rose-300 border-rose-500",
    lightClass: "bg-rose-200/80 text-rose-950 rounded-[3px]",
    darkClass: "bg-rose-400/22 text-rose-50 border-b border-rose-300/80 rounded-[3px]",
  },
];

export function getHighlightStyle(
  color: HighlightColor,
  theme: "light" | "sepia" | "dark",
): string {
  const opt = HIGHLIGHT_COLOR_OPTIONS.find((c) => c.id === color) ?? HIGHLIGHT_COLOR_OPTIONS[0]!;
  return theme === "dark" ? opt.darkClass : opt.lightClass;
}

export type BookAnnotation = {
  id: string;
  bookId: number;
  bookTitle?: string;
  page: number;
  startParagraph: number;
  startOffset: number;
  endParagraph: number;
  endOffset: number;
  quote: string;
  chapterTitle?: string;
  color: HighlightColor;
  note: string;
  createdAt: string;
  updatedAt: string;
  /** Canonical BCP-47 language code of the highlighted text (e.g. "en", "es", "zh-CN"). */
  language?: string | undefined;
  /** True when the highlight was made on translated text rather than the original book text. */
  isTranslation?: boolean | undefined;
  /** Sentence index on the page when highlighted inside a sentence-level translated segment. */
  sentenceIndex?: number | undefined;
};

export type HighlightTextTarget = {
  language?: string | undefined;
  isTranslation?: boolean | undefined;
  sentenceIndex?: number | undefined;
  /** When true (default for non-translation targets), legacy highlights without `language` match. */
  isOriginalBookText?: boolean | undefined;
};

export type ParagraphHighlightSlice = {
  annotation: BookAnnotation;
  start: number;
  end: number;
};

/**
 * Canonicalizes a BCP-47 language tag for language-independent highlight scoping
 * (e.g. "es-ES" -> "es", "zh_Hans" -> "zh-cn", "zh-TW" -> "zh-tw", "en-US" -> "en").
 * Works for all current and future languages without language-specific branches.
 */
export function normalizeHighlightLanguage(lang?: string | null): string {
  const raw = (lang ?? "").trim().replace(/_/g, "-").toLowerCase();
  if (!raw) return "";
  if (raw === "zh" || raw === "zh-hans" || raw === "zh-cn" || raw === "zh-sg") return "zh-cn";
  if (raw === "zh-hant" || raw === "zh-tw" || raw === "zh-hk") return "zh-tw";
  const parts = raw.split("-").filter(Boolean);
  return parts[0] ?? raw;
}

function getPrimarySubtag(normLang: string): string {
  return normLang.split("-")[0] ?? normLang;
}

/**
 * Returns true if an annotation belongs to the currently rendered text target.
 * Keeps legacy highlights (without `language` / `isTranslation`) attached strictly
 * to the original book text so they never leak onto translations.
 */
export function annotationMatchesTarget(
  ann: BookAnnotation,
  target?: HighlightTextTarget,
): boolean {
  if (!target) return !ann.isTranslation;

  const targetIsTranslation = Boolean(target.isTranslation);
  const annIsTranslation = Boolean(ann.isTranslation);
  if (annIsTranslation !== targetIsTranslation) return false;

  const targetLang = normalizeHighlightLanguage(target.language);
  const annLang = normalizeHighlightLanguage(ann.language);

  if (annIsTranslation) {
    if (!annLang || !targetLang || annLang !== targetLang) return false;
    if (
      target.sentenceIndex !== undefined &&
      ann.sentenceIndex !== undefined &&
      ann.sentenceIndex !== target.sentenceIndex
    ) {
      return false;
    }
    return true;
  }

  // Original book text: legacy highlights without a saved language stay visible on original text.
  if (!annLang) {
    return target.isOriginalBookText !== false;
  }
  if (!targetLang) return true;
  if (annLang === targetLang) return true;

  // Allow Simplified/Traditional script switching on the same original Chinese book.
  if (getPrimarySubtag(annLang) === "zh" && getPrimarySubtag(targetLang) === "zh") {
    return true;
  }

  return false;
}

/**
 * Builds a whitespace-collapsed, NFC-normalized string plus a map back to
 * original UTF-16 code-unit start/end indices so accented characters, combining
 * marks, CJK text without spaces, and surrogate pairs highlight accurately.
 */
function buildNormalizedIndexMap(input: string): {
  norm: string;
  starts: number[];
  ends: number[];
} {
  let norm = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let inSpace = false;
  let idx = 0;

  while (idx < input.length) {
    const startIdx = idx;
    let codePoint = input.codePointAt(idx)!;
    idx += codePoint > 0xffff ? 2 : 1;
    let cluster = String.fromCodePoint(codePoint);

    // Group combining marks (e.g. NFD accented characters like e + \u0301) with their base.
    while (idx < input.length) {
      codePoint = input.codePointAt(idx)!;
      const charStr = String.fromCodePoint(codePoint);
      if (!/^\p{M}$/u.test(charStr)) break;
      cluster += charStr;
      idx += codePoint > 0xffff ? 2 : 1;
    }

    if (/^\s+$/u.test(cluster)) {
      if (norm.length === 0 || inSpace) continue;
      norm += " ";
      starts.push(startIdx);
      ends.push(idx);
      inSpace = true;
      continue;
    }

    inSpace = false;
    const nfc = cluster.normalize("NFC");
    for (let j = 0; j < nfc.length; j++) {
      norm += nfc[j]!;
      starts.push(startIdx);
      ends.push(idx);
    }
  }

  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    starts.pop();
    ends.pop();
  }

  return { norm, starts, ends };
}

function findClosestOccurrence(haystack: string, needle: string, preferredStart: number): number {
  let bestIdx = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  let from = 0;
  while (from <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    const dist = Math.abs(idx - preferredStart);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
    from = idx + Math.max(1, needle.length);
  }
  return bestIdx;
}

/**
 * Resolves the exact UTF-16 [start, end) range of `quote` inside `paragraphText`,
 * tolerant of NFC/NFD accented characters and collapsed whitespace. Returns null
 * when the quote does not exist in `paragraphText`.
 */
export function findQuoteRangeInText(
  paragraphText: string,
  quote: string,
  preferredStart = 0,
  preferredEnd = 0,
): { start: number; end: number } | null {
  const len = paragraphText.length;
  if (len === 0 || !quote) return null;

  const clampedStart = Math.max(0, Math.min(preferredStart, len));
  const clampedEnd = Math.max(clampedStart, Math.min(preferredEnd, len));
  const sliced = paragraphText.slice(clampedStart, clampedEnd);

  if (
    sliced === quote ||
    (sliced.length > 0 && sliced.normalize("NFC") === quote.normalize("NFC"))
  ) {
    return { start: clampedStart, end: clampedEnd };
  }

  const exactIdx = findClosestOccurrence(paragraphText, quote, clampedStart);
  if (exactIdx >= 0) {
    return { start: exactIdx, end: exactIdx + quote.length };
  }

  const normQuote = quote.replace(/\s+/gu, " ").trim().normalize("NFC");
  if (!normQuote) return null;

  const { norm, starts, ends } = buildNormalizedIndexMap(paragraphText);
  if (!norm) return null;

  // Map preferredStart into normalized space so repeated words pick the nearest match.
  let approxNormStart = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i]! >= clampedStart) {
      approxNormStart = i;
      break;
    }
    approxNormStart = i;
  }

  const normIdx = findClosestOccurrence(norm, normQuote, approxNormStart);
  if (normIdx < 0) return null;

  const origStart = starts[normIdx];
  const origEnd = ends[normIdx + normQuote.length - 1];
  if (origStart === undefined || origEnd === undefined || origEnd <= origStart) return null;
  return { start: origStart, end: origEnd };
}

export function getParagraphHighlights(
  annotations: BookAnnotation[],
  page: number,
  paragraphIndex: number,
  paragraphText: string,
  convertText: (input: string) => string = (s) => s,
  target?: HighlightTextTarget,
): ParagraphHighlightSlice[] {
  const len = paragraphText.length;
  if (len === 0) return [];
  const slices: ParagraphHighlightSlice[] = [];

  for (const ann of annotations) {
    if (ann.page !== page) continue;
    if (paragraphIndex < ann.startParagraph || paragraphIndex > ann.endParagraph) continue;
    if (!annotationMatchesTarget(ann, target)) continue;

    // Cross-layout translation lookup: a highlight saved on a side-by-side translated
    // paragraph can match a sentence-level translated segment (and vice versa) strictly
    // by verified Unicode quote match inside the same language.
    const isCrossSentenceTranslation = Boolean(
      target?.isTranslation &&
      target.sentenceIndex !== undefined &&
      ann.sentenceIndex !== target.sentenceIndex,
    );

    if (isCrossSentenceTranslation) {
      if (!ann.quote) continue;
      const match = findQuoteRangeInText(paragraphText, convertText(ann.quote), 0, 0);
      if (match && match.end > match.start) {
        slices.push({ annotation: ann, start: match.start, end: match.end });
      }
      continue;
    }

    let start = paragraphIndex === ann.startParagraph ? ann.startOffset : 0;
    let end = paragraphIndex === ann.endParagraph ? ann.endOffset : len;

    start = Math.max(0, Math.min(start, len));
    end = Math.max(start, Math.min(end, len));

    // Verify exact Unicode/NFC anchor when within a single paragraph.
    // Skip rather than highlighting unrelated characters if the quote cannot be found.
    if (ann.startParagraph === ann.endParagraph && ann.quote) {
      const expectedQuote = convertText(ann.quote);
      const matched = findQuoteRangeInText(paragraphText, expectedQuote, start, end);
      if (!matched) continue;
      start = matched.start;
      end = matched.end;
    }

    if (end > start) {
      slices.push({ annotation: ann, start, end });
    }
  }

  return slices.sort((a, b) => a.start - b.start || a.end - b.end);
}

export type AnnotatedRun = {
  text: string;
  em: boolean;
  start: number;
  end: number;
  highlight?: BookAnnotation;
  isSpeaking: boolean;
  endingNotes: BookAnnotation[];
};

export function buildAnnotatedRuns(
  segments: Segment[],
  paragraphHighlights: ParagraphHighlightSlice[],
  convertText: (input: string) => string = (s) => s,
  activeSpeechRange: { start: number; end: number } | null = null,
): AnnotatedRun[] {
  const convertedSegs = segments.map((s) => ({
    text: convertText(s.text),
    em: s.em,
  }));
  const fullText = convertedSegs.map((s) => s.text).join("");
  const totalLen = fullText.length;
  if (totalLen === 0) return [];

  const boundaries = new Set<number>([0, totalLen]);
  const segRanges: { start: number; end: number; em: boolean }[] = [];
  let cursor = 0;
  for (const seg of convertedSegs) {
    const start = cursor;
    const end = start + seg.text.length;
    segRanges.push({ start, end, em: seg.em });
    boundaries.add(start);
    boundaries.add(end);
    cursor = end;
  }

  for (const hl of paragraphHighlights) {
    boundaries.add(Math.max(0, Math.min(hl.start, totalLen)));
    boundaries.add(Math.max(0, Math.min(hl.end, totalLen)));
  }

  if (activeSpeechRange && activeSpeechRange.end > activeSpeechRange.start) {
    boundaries.add(Math.max(0, Math.min(activeSpeechRange.start, totalLen)));
    boundaries.add(Math.max(0, Math.min(activeSpeechRange.end, totalLen)));
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const runs: AnnotatedRun[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i]!;
    const end = sorted[i + 1]!;
    if (end <= start) continue;

    const seg = segRanges.find((r) => r.start <= start && r.end >= end);
    const active = paragraphHighlights
      .filter((h) => h.start <= start && h.end >= end)
      .sort((a, b) => b.annotation.updatedAt.localeCompare(a.annotation.updatedAt));

    const endingNotes = paragraphHighlights
      .filter((h) => h.end === end && h.annotation.note.trim().length > 0)
      .map((h) => h.annotation);

    const isSpeaking = Boolean(
      activeSpeechRange && activeSpeechRange.start <= start && activeSpeechRange.end >= end,
    );

    runs.push({
      text: fullText.slice(start, end),
      em: seg?.em ?? false,
      start,
      end,
      highlight: active[0]?.annotation,
      isSpeaking,
      endingNotes,
    });
  }

  return runs;
}

export function sortAnnotationsByLocation(annotations: BookAnnotation[]): BookAnnotation[] {
  return [...annotations].sort(
    (a, b) =>
      a.page - b.page ||
      a.startParagraph - b.startParagraph ||
      a.startOffset - b.startOffset ||
      a.createdAt.localeCompare(b.createdAt),
  );
}
