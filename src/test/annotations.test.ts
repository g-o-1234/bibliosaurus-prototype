import { beforeEach, describe, expect, it } from "vitest";
import {
  annotationMatchesTarget,
  buildAnnotatedRuns,
  findQuoteRangeInText,
  getHighlightStyle,
  getParagraphHighlights,
  normalizeHighlightLanguage,
} from "@/lib/annotations";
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

describe("Multilingual highlighting & language isolation", () => {
  it("highlights Spanish sentences with accented characters across NFC and NFD forms", () => {
    const spanishNFC =
      "¡Qué día tan maravilloso! Alicia corrió rápido junto al árbol pequeño hacia la mañana soleada.";
    const spanishNFD = spanishNFC.normalize("NFD");
    const quoteNFC = "Alicia corrió rápido junto al árbol pequeño";
    const startNFC = spanishNFC.indexOf(quoteNFC);

    const esAnn = createBookAnnotation({
      bookId: 11,
      page: 0,
      startParagraph: 0,
      startOffset: startNFC,
      endParagraph: 0,
      endOffset: startNFC + quoteNFC.length,
      quote: quoteNFC,
      chapterTitle: "Chapter I",
      color: "green",
      note: "Accented Spanish sentence",
      language: "es",
      isTranslation: true,
    }).created;

    // Exact match in NFC Spanish translation
    const nfcSlices = getParagraphHighlights([esAnn], 0, 0, spanishNFC, (s) => s, {
      language: "es",
      isTranslation: true,
    });
    expect(nfcSlices).toHaveLength(1);
    expect(spanishNFC.slice(nfcSlices[0]!.start, nfcSlices[0]!.end)).toBe(quoteNFC);

    // Tolerates decomposed NFD accents (e.g. e + \u0301) and preserves exact UTF-16 slice
    const nfdSlices = getParagraphHighlights([esAnn], 0, 0, spanishNFD, (s) => s, {
      language: "es",
      isTranslation: true,
    });
    expect(nfdSlices).toHaveLength(1);
    expect(spanishNFD.slice(nfdSlices[0]!.start, nfdSlices[0]!.end).normalize("NFC")).toBe(
      quoteNFC,
    );

    const runs = buildAnnotatedRuns([{ text: spanishNFC, em: false }], nfcSlices);
    expect(runs.map((r) => r.text).join("")).toBe(spanishNFC);
    expect(
      runs
        .filter((r) => r.highlight?.id === esAnn.id)
        .map((r) => r.text)
        .join(""),
    ).toBe(quoteNFC);
  });

  it("highlights Simplified Chinese phrases without spaces and round-trips accurately", () => {
    const zhParagraph = "阳光洒在古老的图书馆屋顶上，孩子们安静地翻开书页。";
    const zhPhrase = "古老的图书馆屋顶";
    const start = zhParagraph.indexOf(zhPhrase);

    const zhAnn = createBookAnnotation({
      bookId: 11,
      page: 1,
      startParagraph: 0,
      startOffset: start,
      endParagraph: 0,
      endOffset: start + zhPhrase.length,
      quote: zhPhrase,
      chapterTitle: "Chapter II",
      color: "blue",
      note: "Chinese phrase",
      language: "zh-CN",
      isTranslation: true,
    }).created;

    const slices = getParagraphHighlights([zhAnn], 1, 0, zhParagraph, (s) => s, {
      language: "zh-CN",
      isTranslation: true,
    });
    expect(slices).toHaveLength(1);
    expect(zhParagraph.slice(slices[0]!.start, slices[0]!.end)).toBe(zhPhrase);

    // Must NOT appear on English original text or Spanish translation
    expect(
      getParagraphHighlights(
        [zhAnn],
        1,
        0,
        "Sunlight fell across the ancient library roof.",
        (s) => s,
        { language: "en", isTranslation: false, isOriginalBookText: true },
      ),
    ).toHaveLength(0);
    expect(
      getParagraphHighlights(
        [zhAnn],
        1,
        0,
        "La luz del sol cayó sobre el antiguo tejado.",
        (s) => s,
        { language: "es", isTranslation: true },
      ),
    ).toHaveLength(0);
  });

  it("isolates highlights across reading languages, chapters/pages, and restores them when switching back", () => {
    const enText = "Alice was beginning to get very tired of sitting by her sister.";
    const esText = "Alicia empezaba a cansarse mucho de estar sentada junto a su hermana.";
    const frText = "Alice commençait à se sentir très lasse de rester assise.";

    const enAnn = createBookAnnotation({
      bookId: 11,
      page: 0,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 25,
      quote: enText.slice(0, 25),
      chapterTitle: "Chapter I",
      color: "yellow",
      note: "",
      language: "en",
      isTranslation: false,
    }).created;

    const esAnn = createBookAnnotation({
      bookId: 11,
      page: 0,
      startParagraph: 0,
      startOffset: 7,
      endParagraph: 0,
      endOffset: 30,
      quote: esText.slice(7, 30),
      chapterTitle: "Chapter I",
      color: "pink",
      note: "",
      language: "es",
      isTranslation: true,
    }).created;

    const otherChapterAnn = createBookAnnotation({
      bookId: 11,
      page: 5,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 10,
      quote: "Chapter II",
      chapterTitle: "Chapter II",
      color: "green",
      note: "",
      language: "es",
      isTranslation: true,
    }).created;

    // Reload from localStorage (simulates closing and reopening the book)
    const reloaded = getBookAnnotations(11);
    expect(reloaded).toHaveLength(3);

    // Viewing English original on page 0 -> ONLY English highlight
    const enSlices = getParagraphHighlights(reloaded, 0, 0, enText, (s) => s, {
      language: "en",
      isTranslation: false,
      isOriginalBookText: true,
    });
    expect(enSlices.map((s) => s.annotation.id)).toEqual([enAnn.id]);

    // Viewing Spanish translation on page 0 -> ONLY Spanish highlight
    const esSlices = getParagraphHighlights(reloaded, 0, 0, esText, (s) => s, {
      language: "es",
      isTranslation: true,
    });
    expect(esSlices.map((s) => s.annotation.id)).toEqual([esAnn.id]);

    // Viewing French translation on page 0 -> NO highlight leaks
    const frSlices = getParagraphHighlights(reloaded, 0, 0, frText, (s) => s, {
      language: "fr",
      isTranslation: true,
    });
    expect(frSlices).toHaveLength(0);

    // Viewing Spanish on chapter II / page 5 -> ONLY page 5 highlight
    const p5Slices = getParagraphHighlights(reloaded, 5, 0, "Chapter II begins here", (s) => s, {
      language: "es",
      isTranslation: true,
    });
    expect(p5Slices.map((s) => s.annotation.id)).toEqual([otherChapterAnn.id]);

    // Deleting Spanish page 0 highlight preserves English and Chapter II highlights
    deleteBookAnnotation(esAnn.id);
    const afterDelete = getBookAnnotations(11);
    expect(afterDelete.map((a) => a.id).sort()).toEqual([enAnn.id, otherChapterAnn.id].sort());
  });

  it("supports cross-layout matching within the same translation language without leaking to sibling sentences", () => {
    const sent0 = "La tarde era tranquila.";
    const sent1 = "El conejo blanco miró su reloj.";
    const fullPara = `${sent0} ${sent1}`;

    // Saved from side-by-side paragraph mode (no sentenceIndex)
    const sideBySideAnn = createBookAnnotation({
      bookId: 11,
      page: 2,
      startParagraph: 0,
      startOffset: fullPara.indexOf("conejo blanco"),
      endParagraph: 0,
      endOffset: fullPara.indexOf("conejo blanco") + "conejo blanco".length,
      quote: "conejo blanco",
      color: "yellow",
      note: "",
      language: "es",
      isTranslation: true,
    }).created;

    // Sentence 0 must NOT match
    expect(
      getParagraphHighlights([sideBySideAnn], 2, 0, sent0, (s) => s, {
        language: "es",
        isTranslation: true,
        sentenceIndex: 0,
      }),
    ).toHaveLength(0);

    // Sentence 1 MUST match the exact phrase
    const sent1Slices = getParagraphHighlights([sideBySideAnn], 2, 0, sent1, (s) => s, {
      language: "es",
      isTranslation: true,
      sentenceIndex: 1,
    });
    expect(sent1Slices).toHaveLength(1);
    expect(sent1.slice(sent1Slices[0]!.start, sent1Slices[0]!.end)).toBe("conejo blanco");

    // Saved from sentence-level mode (sentenceIndex: 1) -> restores inside side-by-side paragraph
    const sentenceAnn = createBookAnnotation({
      bookId: 11,
      page: 2,
      startParagraph: 0,
      startOffset: sent1.indexOf("miró su reloj"),
      endParagraph: 0,
      endOffset: sent1.indexOf("miró su reloj") + "miró su reloj".length,
      quote: "miró su reloj",
      color: "blue",
      note: "",
      language: "es",
      isTranslation: true,
      sentenceIndex: 1,
    }).created;

    const paraSlices = getParagraphHighlights([sentenceAnn], 2, 0, fullPara, (s) => s, {
      language: "es",
      isTranslation: true,
    });
    expect(paraSlices).toHaveLength(1);
    expect(fullPara.slice(paraSlices[0]!.start, paraSlices[0]!.end)).toBe("miró su reloj");
  });

  it("preserves legacy highlights on original text, skips unmatched quotes, and generalizes to future languages", () => {
    const legacy = createBookAnnotation({
      bookId: 11,
      page: 0,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 5,
      quote: "Alice",
      color: "yellow",
      note: "Saved before language metadata",
    }).created;

    // Legacy highlight still appears on original book text
    expect(
      annotationMatchesTarget(legacy, {
        language: "en",
        isTranslation: false,
        isOriginalBookText: true,
      }),
    ).toBe(true);
    // Legacy highlight NEVER leaks onto translated text
    expect(annotationMatchesTarget(legacy, { language: "es", isTranslation: true })).toBe(false);

    // Unmatched quote in same language is skipped rather than highlighting wrong characters
    expect(
      getParagraphHighlights(
        [legacy],
        0,
        0,
        "Completely unrelated text without that name.",
        (s) => s,
        { language: "en", isTranslation: false, isOriginalBookText: true },
      ),
    ).toHaveLength(0);

    // Repeated phrase picks the occurrence nearest preferredStart
    const repeated = "muy rápido y luego muy rápido otra vez";
    const secondMatch = findQuoteRangeInText(repeated, "muy rápido", 18, 28);
    expect(secondMatch).toEqual({ start: 19, end: 29 });

    // Future BCP-47 languages work with zero language-specific branches
    expect(normalizeHighlightLanguage("pt_BR")).toBe("pt");
    expect(normalizeHighlightLanguage("fr-CA")).toBe("fr");
    expect(normalizeHighlightLanguage("ja-JP")).toBe("ja");
    expect(normalizeHighlightLanguage("ko")).toBe("ko");
    expect(normalizeHighlightLanguage("zh_Hans")).toBe("zh-cn");
    expect(normalizeHighlightLanguage("zh-Hant")).toBe("zh-tw");
  });
});
