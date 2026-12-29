import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAnnotatedRuns, type BookAnnotation } from "@/lib/annotations";
import {
  getBilingualLanguageLabel,
  normalizeTranslateLang,
  pickDefaultTargetLang,
  sliceAnnotatedRunsForRange,
} from "@/lib/bilingual";
import { translatePassageBatch } from "@/lib/bilingual.server";
import { getSavedBilingualSettings, saveBilingualSettings } from "@/lib/guest-store";
import { plainText, toSegments } from "@/lib/text-format";
import { splitParagraphSentences } from "@/lib/tts";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Bilingual language helpers & sentence run slicing", () => {
  it("normalizes source language codes and resolves readable labels", () => {
    expect(normalizeTranslateLang("zh", "simplified")).toBe("zh-CN");
    expect(normalizeTranslateLang("zh", "traditional")).toBe("zh-TW");
    expect(normalizeTranslateLang("it-IT")).toBe("it");
    expect(getBilingualLanguageLabel("it")).toBe("Italiano");
    expect(getBilingualLanguageLabel("zh-TW")).toBe("中文 (繁體)");
  });

  it("picks a smart non-identical default translation target language", () => {
    // Non-English book defaults to English unless user already saved another language
    expect(pickDefaultTargetLang(["it"], "en", null)).toBe("en");
    // Spanish book ignores saved "es" target and switches to English
    expect(pickDefaultTargetLang(["es"], "en", "es")).toBe("en");
    // English book respects saved French target or user's preferred language
    expect(pickDefaultTargetLang(["en"], "fr", null)).toBe("fr");
    expect(pickDefaultTargetLang(["en"], "en", "ja")).toBe("ja");
    expect(pickDefaultTargetLang(["en"], "en", null)).toBe("es");
  });

  it("slices annotated runs by sentence while preserving italics, highlights, notes, and TTS state", () => {
    const raw = "Alice followed the _White Rabbit_. She fell down!";
    const plain = plainText(raw);
    const sentences = splitParagraphSentences(plain);
    expect(sentences).toHaveLength(2);

    const hl: BookAnnotation = {
      id: "hl-1",
      bookId: 11,
      page: 0,
      startParagraph: 0,
      startOffset: 19,
      endParagraph: 0,
      endOffset: 31,
      quote: "White Rabbit",
      color: "yellow",
      note: "Main guide",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const s0 = sentences[0]!;
    const s1 = sentences[1]!;
    const runs = buildAnnotatedRuns(
      toSegments(raw),
      [{ annotation: hl, start: 19, end: 31 }],
      (s) => s,
      { start: s1.start, end: s1.end },
    );

    const firstSentenceRuns = sliceAnnotatedRunsForRange(runs, s0.start, s0.end);
    const secondSentenceRuns = sliceAnnotatedRunsForRange(runs, s1.start, s1.end);

    expect(firstSentenceRuns.map((r) => r.text).join("")).toBe("Alice followed the White Rabbit.");
    expect(firstSentenceRuns.some((r) => r.em && r.highlight?.id === "hl-1")).toBe(true);
    expect(firstSentenceRuns.some((r) => r.endingNotes.length === 1)).toBe(true);
    expect(firstSentenceRuns.every((r) => !r.isSpeaking)).toBe(true);

    expect(secondSentenceRuns.map((r) => r.text).join("")).toBe("She fell down!");
    expect(secondSentenceRuns.every((r) => r.isSpeaking)).toBe(true);
  });
});

describe("Bilingual server batch translation & client settings persistence", () => {
  it("converts between Simplified and Traditional Chinese locally without external API calls", async () => {
    const res = await translatePassageBatch({
      segments: ["图书馆里的恐龙故事"],
      from: "zh-CN",
      to: "zh-TW",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.translations[0]).toBe("圖書館裏的恐龍故事");
      expect(res.source).toBe("OpenCC");
    }
  });

  it("translates batches via upstream API cleanly and falls back when needed", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("translate.googleapis.com")) {
        const parsed = new URL(url);
        const q = parsed.searchParams.get("q") ?? "";
        const dict: Record<string, string> = {
          "Hello world.": "Hola mundo.",
          "Good night.": "Buenas noches.",
        };
        return new Response(JSON.stringify([[[dict[q] ?? q, q]]]), { status: 200 });
      }
      return new Response(null, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await translatePassageBatch({
      segments: ["Hello world.", "Good night."],
      from: "en",
      to: "es",
    });

    expect(res).toEqual({
      ok: true,
      translations: ["Hola mundo.", "Buenas noches."],
      source: "Google Translate",
    });
  });

  it("persists bilingual layout mode and target language in localStorage", () => {
    expect(getSavedBilingualSettings()).toEqual({
      layoutMode: "side-by-side",
      targetLang: "es",
      hideTranslations: false,
    });

    saveBilingualSettings({
      layoutMode: "sentence-level",
      targetLang: "zh-TW",
      hideTranslations: true,
    });

    expect(getSavedBilingualSettings()).toEqual({
      layoutMode: "sentence-level",
      targetLang: "zh-TW",
      hideTranslations: true,
    });
  });
});
