export type WordLanguageOption = {
  code: string;
  label: string;
  speechLang: string;
  dir?: "ltr" | "rtl";
};

export const WORD_LANGUAGES: WordLanguageOption[] = [
  { code: "en", label: "English", speechLang: "en-US" },
  { code: "zh-CN", label: "简体中文", speechLang: "zh-CN" },
  { code: "zh-TW", label: "繁體中文", speechLang: "zh-TW" },
  { code: "es", label: "Español", speechLang: "es-ES" },
  { code: "fr", label: "Français", speechLang: "fr-FR" },
  { code: "de", label: "Deutsch", speechLang: "de-DE" },
  { code: "pt", label: "Português", speechLang: "pt-BR" },
  { code: "it", label: "Italiano", speechLang: "it-IT" },
  { code: "ja", label: "日本語", speechLang: "ja-JP" },
  { code: "ko", label: "한국어", speechLang: "ko-KR" },
  { code: "ar", label: "العربية", speechLang: "ar-SA", dir: "rtl" },
  { code: "hi", label: "हिन्दी", speechLang: "hi-IN" },
  { code: "ru", label: "Русский", speechLang: "ru-RU" },
];

export function getWordLanguageOption(code?: string): WordLanguageOption | undefined {
  if (!code) return undefined;
  return WORD_LANGUAGES.find((l) => l.code === code);
}

export function getWordSpeechLang(code?: string): string {
  return getWordLanguageOption(code)?.speechLang ?? "en-US";
}
export type WordDefinition = {
  word: string;
  definition: string;
  example?: string | undefined;
  pos?: string | undefined;
  pronunciation?: string | undefined;
  source: string;
  sourceUrl: string;
  licenseUrl?: string | undefined;
};
export type WordResult =
  | { ok: true; definition?: WordDefinition; translation?: string; source: string }
  | { ok: false; kind: "missing" | "unavailable" | "limit"; message: string };

export function wordForms(word: string) {
  const forms = [word];
  if (word.endsWith("ies") && word.length > 4) forms.push(word.slice(0, -3) + "y");
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) forms.push(word.slice(0, -1));
  if (word.endsWith("es") && word.length > 4) forms.push(word.slice(0, -2));
  if (word.endsWith("ing") && word.length > 5) {
    const stem = word.slice(0, -3);
    forms.push(stem, stem + "e", stem.replace(/(.)\1$/, "$1"));
  }
  if (word.endsWith("ed") && word.length > 4) {
    const stem = word.slice(0, -2);
    forms.push(stem, word.slice(0, -1), stem.replace(/(.)\1$/, "$1"));
  }
  if (word.endsWith("ly") && word.length > 4) {
    const stem = word.slice(0, -2);
    forms.push(stem);
    if (stem.endsWith("i")) forms.push(stem.slice(0, -1) + "y");
  }
  return [...new Set(forms)];
}

export function plainDefinition(text: string) {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .trim();
}

export type TranslationMatch = {
  segment?: string;
  translation?: string;
  quality?: string | number;
  match?: number;
};
export function chooseTranslation(
  word: string,
  translated: string,
  matches: TranslationMatch[] = [],
) {
  const exact = matches
    .filter((m) => m.segment?.toLocaleLowerCase() === word.toLocaleLowerCase() && m.translation)
    .sort(
      (a, b) =>
        Number(b.quality ?? 0) - Number(a.quality ?? 0) ||
        Number(b.match ?? 0) - Number(a.match ?? 0),
    );
  return plainDefinition(exact[0]?.translation ?? translated);
}
