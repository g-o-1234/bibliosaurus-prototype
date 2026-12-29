import { beforeEach, describe, expect, it } from "vitest";
import { buildAnnotatedRuns, getHighlightStyle, getParagraphHighlights } from "@/lib/annotations";
import { convertChineseText } from "@/lib/chinese-convert";
import {
  createBookAnnotation,
  deleteBookAnnotation,
  getAllAnnotations,
  getBookAnnotations,
  updateBookAnnotation,
} from "@/lib/guest-store";
import { plainText, toSegments } from "@/lib/text-format";

beforeEach(() => {
  localStorage.clear();
});

describe("Highlights & Annotations persistence", () => {
  it("creates, reads by exact location, edits notes/colors, and deletes annotations", () => {
    const first = createBookAnnotation({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      page: 2,
      startParagraph: 1,
      startOffset: 10,
      endParagraph: 1,
      endOffset: 34,
      quote: "down the rabbit-hole",
      chapterTitle: "Chapter I",
      color: "yellow",
      note: "Important opening moment",
    });
    expect(first.created.color).toBe("yellow");

    const second = createBookAnnotation({
      bookId: 11,
      bookTitle: "Alice's Adventures in Wonderland",
      page: 0,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 18,
      quote: "Alice was tired",
      chapterTitle: "Chapter I",
      color: "blue",
      note: "",
    });

    createBookAnnotation({
      bookId: 120,
      bookTitle: "Treasure Island",
      page: 1,
      startParagraph: 2,
      startOffset: 4,
      endParagraph: 2,
      endOffset: 20,
      quote: "Admiral Benbow",
      color: "pink",
      note: "Setting the scene",
    });

    // Sorted by page & offset for book 11
    const aliceList = getBookAnnotations(11);
    expect(aliceList).toHaveLength(2);
    expect(aliceList[0]?.id).toBe(second.created.id);
    expect(aliceList[1]?.id).toBe(first.created.id);
    expect(aliceList[1]?.startOffset).toBe(10);
    expect(aliceList[1]?.endOffset).toBe(34);

    // Edit note & color
    const edited = updateBookAnnotation(second.created.id, {
      color: "green",
      note: "She wanted pictures and conversations.",
    });
    expect(edited.updated?.color).toBe("green");
    expect(edited.updated?.note).toBe("She wanted pictures and conversations.");

    const reloaded = getBookAnnotations(11);
    expect(reloaded[0]?.color).toBe("green");
    expect(reloaded[0]?.note).toBe("She wanted pictures and conversations.");

    // Delete one annotation and verify the rest remain
    deleteBookAnnotation(first.created.id);
    expect(getBookAnnotations(11)).toHaveLength(1);
    expect(getAllAnnotations()).toHaveLength(2);
  });
});

describe("Paragraph highlight interval splitting & emphasis preservation", () => {
  it("preserves exact text and italics across single, overlapping, and multi-paragraph highlights", () => {
    const rawParagraph = "Alice thought it _very curious_ to see a White Rabbit with a watch.";
    const fullPlain = plainText(rawParagraph);
    const segments = toSegments(rawParagraph);

    const hl1 = createBookAnnotation({
      bookId: 11,
      page: 1,
      startParagraph: 0,
      startOffset: 6,
      endParagraph: 0,
      endOffset: 31, // "thought it very curious"
      quote: fullPlain.slice(6, 31),
      color: "yellow",
      note: "Key curiosity cue",
    }).created;

    const hl2 = createBookAnnotation({
      bookId: 11,
      page: 1,
      startParagraph: 0,
      startOffset: 17,
      endParagraph: 0,
      endOffset: 49, // spans inside italicized "very curious" through "White Rabbit"
      quote: fullPlain.slice(17, 49),
      color: "blue",
      note: "",
    }).created;

    const slices = getParagraphHighlights([hl1, hl2], 1, 0, fullPlain);
    expect(slices).toHaveLength(2);

    const runs = buildAnnotatedRuns(segments, slices);
    // Exact round-trip text with zero dropped or duplicated characters
    expect(runs.map((r) => r.text).join("")).toBe(fullPlain);

    // At least one italicized run inside the highlight must keep em=true
    const emHighlightedRuns = runs.filter((r) => r.em && r.highlight);
    expect(emHighlightedRuns.length).toBeGreaterThan(0);

    // Note indicator attaches cleanly at the end of hl1
    const noteEndingRun = runs.find((r) => r.endingNotes.some((n) => n.id === hl1.id));
    expect(noteEndingRun?.end).toBe(31);
  });

  it("handles multi-paragraph spans and Chinese script conversion fallback", () => {
    const p0 = "First paragraph sentence one. Sentence two continues.";
    const p1 = "Second paragraph closes the thought.";

    const multi = createBookAnnotation({
      bookId: 11,
      page: 3,
      startParagraph: 0,
      startOffset: 16,
      endParagraph: 1,
      endOffset: 16,
      quote: "sentence one. Sentence two continues. Second paragraph",
      color: "pink",
      note: "Cross-paragraph passage",
    }).created;

    const p0Slices = getParagraphHighlights([multi], 3, 0, p0);
    const p1Slices = getParagraphHighlights([multi], 3, 1, p1);
    expect(p0Slices[0]).toMatchObject({ start: 16, end: p0.length });
    expect(p1Slices[0]).toMatchObject({ start: 0, end: 16 });

    const zhSimplified = "图书馆里的故事非常精彩。";
    const zhTraditional = convertChineseText(zhSimplified, "traditional");
    const zhAnn = createBookAnnotation({
      bookId: 24264,
      page: 0,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 3,
      quote: "图书馆",
      color: "green",
      note: "",
    }).created;

    const zhSlices = getParagraphHighlights([zhAnn], 0, 0, zhTraditional, (s) =>
      convertChineseText(s, "traditional"),
    );
    expect(zhSlices).toHaveLength(1);
    expect(zhTraditional.slice(zhSlices[0]!.start, zhSlices[0]!.end)).toBe("圖書館");

    // Theme contrast helper checks
    expect(getHighlightStyle("yellow", "light")).toContain("bg-amber-200");
    expect(getHighlightStyle("blue", "dark")).toContain("bg-sky-400");
  });
});
