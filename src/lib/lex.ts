export const WORD_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "zh-CN", label: "中文" },
  { code: "ja", label: "日本語" },
];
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
