import {
  chooseTranslation,
  plainDefinition,
  wordForms,
  type TranslationMatch,
  type WordDefinition,
  type WordResult,
} from "./lex";

type DictionaryEntry = {
  word: string;
  phonetic?: string;
  phonetics?: { text?: string }[];
  sourceUrls?: string[];
  license?: { url?: string };
  meanings?: { partOfSpeech?: string; definitions?: { definition?: string; example?: string }[] }[];
};
type WikiEntry = {
  partOfSpeech?: string;
  definitions?: { definition?: string; examples?: string[] }[];
};
const cache = new Map<string, { at: number; value: WordResult }>();
const pending = new Map<string, Promise<WordResult>>();
const suitable = (s: string) => !/\b(prostitut|sexual|vulgar|offensive|obscene|genital)/i.test(s);
async function json(url: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { Accept: "application/json" },
  });
  return { status: response.status, body: response.ok ? await response.json() : null };
}

export async function defineWord(word: string): Promise<WordResult> {
  let failed = false;
  // Try the exact word in both dictionaries before considering grammatical forms.
  for (const form of wordForms(word).slice(0, 4)) {
    try {
      const { status, body } = await json(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(form)}`,
      );
      if (status !== 200 && status !== 404) failed = true;
      if (Array.isArray(body)) {
        for (const entry of body as DictionaryEntry[]) {
          for (const meaning of entry.meanings ?? []) {
            const d = meaning.definitions?.find(
              (d) =>
                d.definition &&
                suitable(d.definition) &&
                !/^(plural|past|present|alternative|comparative|superlative).*\bof\b/i.test(
                  d.definition,
                ),
            );
            if (d?.definition)
              return {
                ok: true,
                source: "Free Dictionary API",
                definition: {
                  word: entry.word,
                  definition: plainDefinition(d.definition),
                  example:
                    d.example && suitable(d.example) ? plainDefinition(d.example) : undefined,
                  pos: meaning.partOfSpeech,
                  pronunciation: entry.phonetic ?? entry.phonetics?.find((p) => p.text)?.text,
                  source: "Free Dictionary API",
                  sourceUrl:
                    entry.sourceUrls?.[0] ??
                    `https://en.wiktionary.org/wiki/${encodeURIComponent(form)}`,
                  licenseUrl: entry.license?.url,
                },
              };
          }
        }
      }
    } catch {
      failed = true;
    }
    try {
      const { status, body } = await json(
        `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(form)}`,
      );
      if (status !== 200 && status !== 404) failed = true;
      const entries = (body as { en?: WikiEntry[] } | null)?.en ?? [];
      for (const entry of entries) {
        const d = entry.definitions?.find(
          (d) =>
            d.definition &&
            suitable(d.definition) &&
            !/^(plural|past|present|alternative).*\bof\b/i.test(plainDefinition(d.definition)),
        );
        if (d?.definition)
          return {
            ok: true,
            source: "Wiktionary",
            definition: {
              word: form,
              definition: plainDefinition(d.definition),
              example: d.examples?.find(suitable)
                ? plainDefinition(d.examples.find(suitable) ?? "")
                : undefined,
              pos: entry.partOfSpeech,
              source: "Wiktionary",
              sourceUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(form)}`,
              licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
            },
          };
      }
    } catch {
      failed = true;
    }
  }
  return failed
    ? {
        ok: false,
        kind: "unavailable",
        message:
          "Lex's dictionaries aren't responding right now. Please try again; this doesn't mean your word is wrong.",
      }
    : {
        ok: false,
        kind: "missing",
        message: `Neither dictionary has a suitable definition for “${word}”, including its word forms. Check the spelling or try another word.`,
      };
}

async function translate(word: string, from: string, to: string): Promise<WordResult> {
  try {
    const u = new URL("https://api.mymemory.translated.net/get");
    u.searchParams.set("q", word);
    u.searchParams.set("langpair", `${from}|${to}`);
    const { status, body } = await json(u.toString());
    const response = body as {
      responseStatus?: number | string;
      quotaFinished?: boolean;
      responseData?: { translatedText?: string };
      matches?: TranslationMatch[];
    } | null;
    if (status === 429 || response?.quotaFinished || Number(response?.responseStatus) === 429)
      return {
        ok: false,
        kind: "limit",
        message:
          "The free translation service has reached its daily limit. Please try again later.",
      };
    if (
      status !== 200 ||
      Number(response?.responseStatus) !== 200 ||
      !response?.responseData?.translatedText
    )
      return {
        ok: false,
        kind: "unavailable",
        message: "The translation service is unavailable right now. Please try again later.",
      };
    const translation = chooseTranslation(
      word,
      response.responseData.translatedText,
      response.matches,
    );
    return { ok: true, translation, source: "MyMemory" };
  } catch {
    return {
      ok: false,
      kind: "unavailable",
      message: "The translation service took too long to respond. Please try again.",
    };
  }
}

export function lookupPublicWord(data: {
  word: string;
  mode: "define" | "translate";
  from: string;
  to: string;
}): Promise<WordResult> {
  const key = JSON.stringify(data);
  const old = cache.get(key);
  if (old && Date.now() - old.at < 7 * 24 * 60 * 60_000) return Promise.resolve(old.value);
  const running = pending.get(key);
  if (running) return running;
  const task = (
    data.mode === "define" ? defineWord(data.word) : translate(data.word, data.from, data.to)
  )
    .then((value) => {
      if (value.ok) cache.set(key, { at: Date.now(), value });
      if (cache.size > 300) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      return value;
    })
    .finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
