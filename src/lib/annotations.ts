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
    darkClass: "bg-amber-400/25 text-amber-50 border-b border-amber-400/70 rounded-[3px]",
  },
  {
    id: "green",
    label: "Fern Green",
    swatchClass: "bg-emerald-300 border-emerald-500",
    lightClass: "bg-emerald-200/75 text-emerald-950 rounded-[3px]",
    darkClass: "bg-emerald-400/25 text-emerald-50 border-b border-emerald-400/70 rounded-[3px]",
  },
  {
    id: "blue",
    label: "Lagoon Blue",
    swatchClass: "bg-sky-300 border-sky-500",
    lightClass: "bg-sky-200/80 text-sky-950 rounded-[3px]",
    darkClass: "bg-sky-400/25 text-sky-50 border-b border-sky-400/70 rounded-[3px]",
  },
  {
    id: "pink",
    label: "Berry Pink",
    swatchClass: "bg-rose-300 border-rose-500",
    lightClass: "bg-rose-200/80 text-rose-950 rounded-[3px]",
    darkClass: "bg-rose-400/25 text-rose-50 border-b border-rose-400/70 rounded-[3px]",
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
};

export type ParagraphHighlightSlice = {
  annotation: BookAnnotation;
  start: number;
  end: number;
};

export function getParagraphHighlights(
  annotations: BookAnnotation[],
  page: number,
  paragraphIndex: number,
  paragraphText: string,
  convertText: (input: string) => string = (s) => s,
): ParagraphHighlightSlice[] {
  const len = paragraphText.length;
  if (len === 0) return [];
  const slices: ParagraphHighlightSlice[] = [];

  for (const ann of annotations) {
    if (ann.page !== page) continue;
    if (paragraphIndex < ann.startParagraph || paragraphIndex > ann.endParagraph) continue;

    let start = paragraphIndex === ann.startParagraph ? ann.startOffset : 0;
    let end = paragraphIndex === ann.endParagraph ? ann.endOffset : len;

    start = Math.max(0, Math.min(start, len));
    end = Math.max(start, Math.min(end, len));

    // Verify exact anchor when within a single paragraph, falling back to quote search if needed.
    if (ann.startParagraph === ann.endParagraph && ann.quote) {
      const expectedQuote = convertText(ann.quote);
      if (paragraphText.slice(start, end) !== expectedQuote) {
        const foundIdx = paragraphText.indexOf(expectedQuote);
        if (foundIdx >= 0) {
          start = foundIdx;
          end = foundIdx + expectedQuote.length;
        }
      }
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
