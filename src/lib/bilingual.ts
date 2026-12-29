import type { AnnotatedRun } from "./annotations";
import type { ChineseScript } from "./chinese-convert";

export type BilingualLayoutMode = "side-by-side" | "sentence-level";

export const BILINGUAL_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "zh-CN", label: "中文 (简体)" },
  { code: "zh-TW", label: "中文 (繁體)" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "nl", label: "Nederlands" },
  { code: "ru", label: "Русский" },
] as const;

export function normalizeTranslateLang(
  lang?: string | null,
  zhScript: ChineseScript = "original",
): string {
  const raw = (lang ?? "en").trim().replace(/_/g, "-");
  const lower = raw.toLowerCase();
  if (lower === "zh" || lower === "zh-hans") {
    return zhScript === "traditional" ? "zh-TW" : "zh-CN";
  }
  if (lower === "zh-cn" || lower === "zh-sg") return "zh-CN";
  if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-hant") return "zh-TW";
  const primary = lower.split("-")[0] ?? "en";
  return primary || "en";
}

export function isSupportedBilingualTarget(code: string): boolean {
  return BILINGUAL_LANGUAGES.some((l) => l.code === code);
}

export function getBilingualLanguageLabel(code: string): string {
  const norm = normalizeTranslateLang(code);
  const found = BILINGUAL_LANGUAGES.find((l) => l.code.toLowerCase() === norm.toLowerCase());
  if (found) return found.label;
  try {
    if (typeof Intl !== "undefined" && "DisplayNames" in Intl) {
      const display = new Intl.DisplayNames(["en"], { type: "language" }).of(norm);
      if (display) return display;
    }
  } catch {
    // ignore Intl DisplayNames fallback errors
  }
  return norm.toUpperCase();
}

export function pickDefaultTargetLang(
  sourceLangs?: string[],
  preferredUserLang?: string | null,
  savedTargetLang?: string | null,
): string {
  const src = normalizeTranslateLang(sourceLangs?.[0] ?? "en");
  const srcBase = src.split("-")[0]!.toLowerCase();

  if (savedTargetLang && isSupportedBilingualTarget(savedTargetLang)) {
    const savedBase = savedTargetLang.split("-")[0]!.toLowerCase();
    if (savedBase !== srcBase || (srcBase === "zh" && savedTargetLang !== src)) {
      return savedTargetLang;
    }
  }

  if (preferredUserLang) {
    const prefNorm = normalizeTranslateLang(preferredUserLang);
    if (isSupportedBilingualTarget(prefNorm)) {
      const prefBase = prefNorm.split("-")[0]!.toLowerCase();
      if (prefBase !== srcBase) {
        return prefNorm;
      }
    }
  }

  if (srcBase !== "en") return "en";
  return "es";
}

/**
 * Slices paragraph-level AnnotatedRuns strictly to a [rangeStart, rangeEnd) sentence span
 * while preserving italics, user highlight marks, sticky notes, and active TTS flags.
 */
export function sliceAnnotatedRunsForRange(
  runs: AnnotatedRun[],
  rangeStart: number,
  rangeEnd: number,
): AnnotatedRun[] {
  if (rangeEnd <= rangeStart) return [];
  const sliced: AnnotatedRun[] = [];

  for (const run of runs) {
    const overlapStart = Math.max(run.start, rangeStart);
    const overlapEnd = Math.min(run.end, rangeEnd);
    if (overlapEnd <= overlapStart) continue;

    sliced.push({
      text: run.text.slice(overlapStart - run.start, overlapEnd - run.start),
      em: run.em,
      start: overlapStart,
      end: overlapEnd,
      highlight: run.highlight,
      isSpeaking: run.isSpeaking,
      endingNotes: overlapEnd === run.end ? run.endingNotes : [],
    });
  }

  return sliced;
}
