import { beforeEach, describe, expect, it } from "vitest";
import { buildAnnotatedRuns, type BookAnnotation } from "@/lib/annotations";
import {
  getSavedTtsSettings,
  getTtsResumePosition,
  saveTtsResumePosition,
  saveTtsSettings,
} from "@/lib/guest-store";
import { plainText, toSegments } from "@/lib/text-format";
import {
  extractPageSentences,
  filterVoicesForBook,
  formatFilteredVoiceOptions,
  getLanguageAutonym,
  mapBookLanguageToBcp47,
  selectBestVoice,
  sortVoicesForBook,
  splitParagraphSentences,
  TTS_SPEED_OPTIONS,
  type VoiceLike,
} from "@/lib/tts";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("TTS sentence segmentation & offsets", () => {
  it("splits English prose into exact sentence spans while respecting abbreviations and quotes", () => {
    const para = 'Mr. Toad knocked twice! "Is Dr. Jekyll home?" asked Alice. Yes... he was.';
    const spans = splitParagraphSentences(para);

    expect(spans.map((s) => s.text)).toEqual([
      "Mr. Toad knocked twice!",
      '"Is Dr. Jekyll home?" asked Alice.',
      "Yes... he was.",
    ]);

    for (const s of spans) {
      expect(para.slice(s.start, s.end)).toBe(s.text);
    }
  });

  it("splits CJK sentences cleanly across full-width terminators", () => {
    const para = "小恐龍走進了森林。「你在找什麼？」牠問道！原來是一本古老的書。";
    const spans = splitParagraphSentences(para);

    expect(spans.map((s) => s.text)).toEqual([
      "小恐龍走進了森林。",
      "「你在找什麼？」",
      "牠問道！",
      "原來是一本古老的書。",
    ]);

    for (const s of spans) {
      expect(para.slice(s.start, s.end)).toBe(s.text);
    }
  });

  it("returns empty spans for blank or whitespace paragraphs", () => {
    expect(splitParagraphSentences("")).toEqual([]);
    expect(splitParagraphSentences("   \n\t  ")).toEqual([]);
  });

  it("extracts ordered page sentences aligned cleanly with annotated & italic runs", () => {
    const rawParagraphs = [
      "Chapter I",
      "Alice saw the _White Rabbit_ hurry by. She followed him down the hole!",
    ];

    const sentences = extractPageSentences(rawParagraphs);
    expect(sentences).toHaveLength(3);
    expect(sentences[0]).toMatchObject({
      sentenceIndex: 0,
      paragraphIndex: 0,
      text: "Chapter I",
    });
    expect(sentences[1]).toMatchObject({
      sentenceIndex: 1,
      paragraphIndex: 1,
      text: "Alice saw the White Rabbit hurry by.",
    });
    expect(sentences[2]).toMatchObject({
      sentenceIndex: 2,
      paragraphIndex: 1,
      text: "She followed him down the hole!",
    });

    const p1 = plainText(rawParagraphs[1]!);
    const active = sentences[1]!;
    const highlight: BookAnnotation = {
      id: "ann-1",
      bookId: 11,
      page: 0,
      startParagraph: 1,
      startOffset: 10,
      endParagraph: 1,
      endOffset: 26,
      quote: p1.slice(10, 26),
      color: "yellow",
      note: "Important character",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const runs = buildAnnotatedRuns(
      toSegments(rawParagraphs[1]!),
      [{ annotation: highlight, start: 10, end: 26 }],
      (s) => s,
      { start: active.start, end: active.end },
    );

    expect(runs.map((r) => r.text).join("")).toBe(p1);
    const spokenText = runs
      .filter((r) => r.isSpeaking)
      .map((r) => r.text)
      .join("");
    expect(spokenText).toBe("Alice saw the White Rabbit hurry by.");
    expect(runs.some((r) => r.isSpeaking && r.highlight?.id === "ann-1" && r.em)).toBe(true);
    expect(runs.some((r) => !r.isSpeaking && r.text.includes("hole!"))).toBe(true);
  });
});

describe("TTS multilingual voice selection & persistence", () => {
  const sampleVoices: VoiceLike[] = [
    { name: "Amelie", lang: "fr-FR", voiceURI: "fr-amelie", default: false },
    { name: "Lucia", lang: "es-ES", voiceURI: "es-lucia", default: false },
    {
      name: "Samantha",
      lang: "en-US",
      voiceURI: "en-samantha",
      localService: true,
      default: true,
    },
    { name: "Daniel", lang: "en-GB", voiceURI: "en-daniel", localService: true },
    { name: "Tingting", lang: "zh-CN", voiceURI: "zh-tingting", localService: true },
    { name: "Meijia", lang: "zh-TW", voiceURI: "zh-meijia", default: false },
    { name: "Alice", lang: "it-IT", voiceURI: "it-alice", localService: true },
    { name: "Google italiano", lang: "it-IT", voiceURI: "it-google", localService: false },
  ];

  it("maps book language codes and Chinese script choices to BCP-47 tags", () => {
    expect(mapBookLanguageToBcp47(["en"])).toBe("en-US");
    expect(mapBookLanguageToBcp47(["it"])).toBe("it-IT");
    expect(mapBookLanguageToBcp47(["es"])).toBe("es-ES");
    expect(mapBookLanguageToBcp47(["fr"])).toBe("fr-FR");
    expect(mapBookLanguageToBcp47(["zh"], "simplified")).toBe("zh-CN");
    expect(mapBookLanguageToBcp47(["zh"], "traditional")).toBe("zh-TW");
    expect(getLanguageAutonym("it-IT")).toBe("italiano");
  });

  it("filters voices strictly to the book language and renames them to language + minimal specs", () => {
    const itFiltered = filterVoicesForBook(sampleVoices, ["it"]);
    expect(itFiltered.every((v) => v.lang.startsWith("it"))).toBe(true);
    expect(itFiltered).toHaveLength(2);

    const singleItalian = formatFilteredVoiceOptions(
      [
        { name: "Microsoft Elsa - Italian (Italy)", lang: "it-IT", voiceURI: "it-elsa" },
        { name: "Tingting", lang: "zh-CN", voiceURI: "zh-tingting" },
      ],
      ["it"],
    );
    expect(singleItalian).toHaveLength(1);
    expect(singleItalian[0]?.label).toBe("italiano");

    const multiItalian = formatFilteredVoiceOptions(sampleVoices, ["it"]);
    expect(multiItalian.map((o) => o.label)).toEqual(["italiano (Local)", "italiano (Online)"]);

    const englishOpts = formatFilteredVoiceOptions(sampleVoices, ["en"]);
    expect(englishOpts.every((o) => o.voice.lang.startsWith("en"))).toBe(true);
    expect(englishOpts.map((o) => o.label)).toEqual([
      "English (United States)",
      "English (United Kingdom)",
    ]);

    const zhOpts = formatFilteredVoiceOptions(sampleVoices, ["zh-TW", "zh"]);
    expect(zhOpts.every((o) => o.voice.lang.startsWith("zh"))).toBe(true);
    expect(zhOpts[0]?.voice.voiceURI).toBe("zh-meijia");
    expect(zhOpts.map((o) => o.label)).toEqual(["中文 (台灣)", "中文 (中国)"]);
  });

  it("selects voices strictly within the book language and ignores foreign saved URIs", () => {
    const sortedForSpanish = sortVoicesForBook(sampleVoices, ["es"]);
    expect(sortedForSpanish).toHaveLength(1);
    expect(sortedForSpanish[0]?.lang).toBe("es-ES");

    expect(selectBestVoice(sampleVoices, null, ["fr"])?.voiceURI).toBe("fr-amelie");
    // Ignores saved Chinese URI when reading an Italian book
    expect(selectBestVoice(sampleVoices, "zh-meijia", ["it"])?.voiceURI).toBe("it-alice");
    // Returns null if no voices exist for that language
    expect(selectBestVoice(sampleVoices, "en-samantha", ["ja"])).toBeNull();
    // Respects matching preferred URI for the current language
    expect(selectBestVoice(sampleVoices, "it-google", ["it"])?.voiceURI).toBe("it-google");
  });

  it("persists TTS speed/voice preferences and per-book resume position cleanly", () => {
    expect(TTS_SPEED_OPTIONS).toContain(1);
    expect(getSavedTtsSettings()).toEqual({
      rate: 1,
      voiceURI: null,
      autoTurnPage: true,
    });

    saveTtsSettings({ rate: 1.25, voiceURI: "es-lucia", autoTurnPage: false });
    expect(getSavedTtsSettings()).toEqual({
      rate: 1.25,
      voiceURI: "es-lucia",
      autoTurnPage: false,
    });

    expect(getTtsResumePosition(11)).toBeNull();
    saveTtsResumePosition(11, 4, 3);
    saveTtsResumePosition(16, 2, 1);

    expect(getTtsResumePosition(11)).toMatchObject({
      bookId: 11,
      page: 4,
      sentenceIndex: 3,
    });
    expect(getTtsResumePosition(16)).toMatchObject({
      bookId: 16,
      page: 2,
      sentenceIndex: 1,
    });
  });
});
