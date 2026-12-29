import { plainText } from "./text-format";

export type SentenceSpan = {
  start: number;
  end: number;
  text: string;
};

export type PageSentence = {
  sentenceIndex: number;
  paragraphIndex: number;
  start: number;
  end: number;
  text: string;
};

export const TTS_SPEED_OPTIONS = [0.75, 0.9, 1, 1.25, 1.5, 1.75] as const;

const ABBREV_RE = /(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|No|Vol|Ch)\s*\.$/i;
const SENTENCE_TERMINATOR_RE = /[.!?。！？…]/;
const CLOSING_TRAIL_RE = /["'”’»」』)\]]/;

/**
 * Splits a plain-text paragraph into sentence spans with exact [start, end) offsets.
 * Supports Latin punctuation, abbreviations, closing quotes, and CJK terminators.
 */
export function splitParagraphSentences(text: string): SentenceSpan[] {
  const len = text.length;
  if (len === 0) return [];

  const spans: SentenceSpan[] = [];
  let cursor = 0;

  while (cursor < len && /\s/.test(text[cursor]!)) {
    cursor++;
  }
  let segStart = cursor;

  while (cursor < len) {
    const ch = text[cursor]!;
    if (SENTENCE_TERMINATOR_RE.test(ch)) {
      // Advance past repeated terminators (e.g. "?!", "...", "!!")
      let terminatorEnd = cursor + 1;
      while (terminatorEnd < len && SENTENCE_TERMINATOR_RE.test(text[terminatorEnd]!)) {
        terminatorEnd++;
      }
      const isEllipsis =
        terminatorEnd - cursor >= 2 && text.slice(cursor, terminatorEnd).includes("..");
      // Advance past closing quotes or parentheses belonging to the sentence
      let endIdx = terminatorEnd;
      while (endIdx < len && CLOSING_TRAIL_RE.test(text[endIdx]!)) {
        endIdx++;
      }
      const hadClosingTrail = endIdx > terminatorEnd;

      const slice = text.slice(segStart, endIdx);
      const isAbbrev =
        ch === "." &&
        ABBREV_RE.test(text.slice(Math.max(segStart, cursor - 10), cursor + 1)) &&
        endIdx < len &&
        /\s/.test(text[endIdx]!);

      let nextNonWs = endIdx;
      while (nextNonWs < len && /\s/.test(text[nextNonWs]!)) {
        nextNonWs++;
      }
      const nextChar = nextNonWs < len ? text[nextNonWs]! : "";
      const continuesDialogueOrClause =
        (hadClosingTrail || isEllipsis || ch === "…") &&
        nextChar.length > 0 &&
        /\p{Ll}/u.test(nextChar);

      if (!isAbbrev && !continuesDialogueOrClause) {
        const atWordBoundary = /[。！？]/.test(ch) || endIdx >= len || /\s/.test(text[endIdx]!);
        if (atWordBoundary && slice.trim().length > 0) {
          spans.push({ start: segStart, end: endIdx, text: slice });
          cursor = endIdx;
          while (cursor < len && /\s/.test(text[cursor]!)) {
            cursor++;
          }
          segStart = cursor;
          continue;
        }
      }
      cursor = endIdx;
      continue;
    }
    cursor++;
  }

  if (segStart < len) {
    let trailingEnd = len;
    while (trailingEnd > segStart && /\s/.test(text[trailingEnd - 1]!)) {
      trailingEnd--;
    }
    if (trailingEnd > segStart) {
      spans.push({
        start: segStart,
        end: trailingEnd,
        text: text.slice(segStart, trailingEnd),
      });
    }
  }

  return spans;
}

export function extractPageSentences(
  rawParagraphs: string[],
  convertText: (input: string) => string = (s) => s,
): PageSentence[] {
  const out: PageSentence[] = [];
  let sentenceIndex = 0;

  for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
    const paraText = convertText(plainText(rawParagraphs[pIdx]!));
    const spans = splitParagraphSentences(paraText);
    for (const span of spans) {
      out.push({
        sentenceIndex,
        paragraphIndex: pIdx,
        start: span.start,
        end: span.end,
        text: span.text,
      });
      sentenceIndex++;
    }
  }

  return out;
}

export function mapBookLanguageToBcp47(
  langs?: string[],
  zhScript: "original" | "simplified" | "traditional" = "original",
): string {
  const first = (langs?.[0] ?? "en").toLowerCase();
  if (first.startsWith("zh")) {
    return zhScript === "traditional" ? "zh-TW" : "zh-CN";
  }
  const map: Record<string, string> = {
    en: "en-US",
    es: "es-ES",
    fr: "fr-FR",
    de: "de-DE",
    it: "it-IT",
    pt: "pt-PT",
    ja: "ja-JP",
    ko: "ko-KR",
    nl: "nl-NL",
    ru: "ru-RU",
  };
  return map[first] ?? first;
}

export type VoiceLike = {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
};

export type FormattedVoiceOption<T extends VoiceLike = VoiceLike> = {
  voice: T;
  label: string;
};

const LANGUAGE_AUTONYM_FALLBACK: Record<string, string> = {
  en: "English",
  it: "italiano",
  es: "español",
  fr: "français",
  de: "Deutsch",
  pt: "português",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
  nl: "Nederlands",
  ru: "русский",
  la: "Latina",
};

function parseBcp47(tag: string): {
  normalized: string;
  primary: string;
  region?: string;
  script?: string;
} {
  const normalized = tag.replace(/_/g, "-").trim();
  const parts = normalized.split("-").filter(Boolean);
  const primary = (parts[0] ?? "en").toLowerCase();
  const script = parts.find((p, i) => i > 0 && /^[A-Za-z]{4}$/.test(p));
  const region = parts
    .find((p, i) => i > 0 && (/^[A-Za-z]{2}$/.test(p) || /^\d{3}$/.test(p)))
    ?.toUpperCase();
  return {
    normalized: normalized || primary,
    primary,
    script: script ? script[0]!.toUpperCase() + script.slice(1).toLowerCase() : undefined,
    region,
  };
}

export function getLanguageAutonym(langTag: string): string {
  const { normalized, primary } = parseBcp47(langTag);
  try {
    if (typeof Intl !== "undefined" && "DisplayNames" in Intl) {
      const display = new Intl.DisplayNames([normalized, primary], { type: "language" }).of(
        primary,
      );
      if (display && display.toLowerCase() !== primary) {
        return display;
      }
    }
  } catch {
    // ignore DisplayNames lookup errors on non-standard tags
  }
  return LANGUAGE_AUTONYM_FALLBACK[primary] ?? primary;
}

function getRegionOrScriptSpec(langTag: string): string | null {
  const { normalized, primary, region, script } = parseBcp47(langTag);
  try {
    if (typeof Intl !== "undefined" && "DisplayNames" in Intl) {
      if (region) {
        const regName = new Intl.DisplayNames([normalized, primary], { type: "region" }).of(region);
        if (regName && regName !== region) return regName;
        return region;
      }
      if (script) {
        const scriptName = new Intl.DisplayNames([normalized, primary], { type: "script" }).of(
          script,
        );
        if (scriptName && scriptName !== script) return scriptName;
        return script;
      }
    }
  } catch {
    // ignore DisplayNames lookup errors
  }
  return region ?? script ?? null;
}

function getQualitySpec(voiceName: string): string | null {
  const match = voiceName.match(/\b(Natural|Enhanced|Premium|Neural|Compact)\b/i);
  if (!match) return null;
  const word = match[1]!;
  return word[0]!.toUpperCase() + word.slice(1).toLowerCase();
}

export function filterVoicesForBook<T extends VoiceLike>(voices: T[], bookLangs?: string[]): T[] {
  const primary = parseBcp47(bookLangs?.[0] ?? "en").primary;
  return voices.filter((v) => parseBcp47(v.lang).primary === primary);
}

export function sortVoicesForBook<T extends VoiceLike>(voices: T[], bookLangs?: string[]): T[] {
  const preferredTag = parseBcp47(bookLangs?.[0] ?? "en").normalized.toLowerCase();
  const filtered = filterVoicesForBook(voices, bookLangs);
  return [...filtered].sort((a, b) => {
    const aNorm = parseBcp47(a.lang).normalized.toLowerCase();
    const bNorm = parseBcp47(b.lang).normalized.toLowerCase();
    const aExact = aNorm === preferredTag ? 0 : 1;
    const bExact = bNorm === preferredTag ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    const aDef = a.default ? 0 : 1;
    const bDef = b.default ? 0 : 1;
    if (aDef !== bDef) return aDef - bDef;
    const langCmp = aNorm.localeCompare(bNorm);
    if (langCmp !== 0) return langCmp;
    const aLocal = a.localService ? 0 : 1;
    const bLocal = b.localService ? 0 : 1;
    if (aLocal !== bLocal) return aLocal - bLocal;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Formats filtered voices for the book's language as the language name (e.g. "italiano"),
 * adding only minimal necessary specifications (region, quality, Local/Online, or Voice #)
 * to tell multiple voices apart cleanly.
 */
export function formatFilteredVoiceOptions<T extends VoiceLike>(
  voices: T[],
  bookLangs?: string[],
): FormattedVoiceOption<T>[] {
  const sorted = sortVoicesForBook(voices, bookLangs);
  if (sorted.length === 0) return [];

  const regionSpecs = sorted.map((v) => getRegionOrScriptSpec(v.lang));
  const distinctRegions = new Set(regionSpecs.filter((r): r is string => Boolean(r)));
  const includeRegion = distinctRegions.size > 1;

  // Pass 1: Language autonym (+ region only when multiple regions exist for this language)
  const baseLabels = sorted.map((v, idx) => {
    const langName = getLanguageAutonym(v.lang);
    const region = regionSpecs[idx];
    return includeRegion && region ? `${langName} (${region})` : langName;
  });

  // Group indices that share the same base label
  const baseGroups = new Map<string, number[]>();
  baseLabels.forEach((label, idx) => {
    const list = baseGroups.get(label) ?? [];
    list.push(idx);
    baseGroups.set(label, list);
  });

  // Pass 2: Add quality / Local-vs-Online specs only where multiple voices collide
  const specLabels = sorted.map((v, idx) => {
    const group = baseGroups.get(baseLabels[idx]!)!;
    if (group.length === 1) return baseLabels[idx]!;

    const groupHasLocal = group.some((gIdx) => sorted[gIdx]!.localService === true);
    const groupHasOnline = group.some((gIdx) => sorted[gIdx]!.localService === false);
    const showService = groupHasLocal && groupHasOnline;

    const langName = getLanguageAutonym(v.lang);
    const specs: string[] = [];
    if (includeRegion && regionSpecs[idx]) specs.push(regionSpecs[idx]!);
    const quality = getQualitySpec(v.name);
    if (quality) specs.push(quality);
    if (showService && typeof v.localService === "boolean") {
      specs.push(v.localService ? "Local" : "Online");
    }

    return specs.length > 0 ? `${langName} (${specs.join(" · ")})` : langName;
  });

  // Pass 3: If any voices still collide identically, append Voice N or numeric index
  const specCounts = new Map<string, number>();
  specLabels.forEach((l) => specCounts.set(l, (specCounts.get(l) ?? 0) + 1));

  const seenInGroup = new Map<string, number>();
  return sorted.map((voice, idx) => {
    const label = specLabels[idx]!;
    if ((specCounts.get(label) ?? 0) <= 1) {
      return { voice, label };
    }
    const count = (seenInGroup.get(label) ?? 0) + 1;
    seenInGroup.set(label, count);
    if (label.endsWith(")")) {
      return { voice, label: `${label.slice(0, -1)} · ${count})` };
    }
    return { voice, label: `${label} (Voice ${count})` };
  });
}

export function selectBestVoice<T extends VoiceLike>(
  voices: T[],
  preferredVoiceURI: string | null,
  bookLangs?: string[],
): T | null {
  const matching = sortVoicesForBook(voices, bookLangs);
  if (matching.length === 0) return null;
  if (preferredVoiceURI) {
    const exact = matching.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }
  return matching.find((v) => v.default) ?? matching.find((v) => v.localService) ?? matching[0]!;
}
