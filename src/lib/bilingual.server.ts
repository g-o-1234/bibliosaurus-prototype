import { convertChineseText } from "./chinese-convert";
import { plainDefinition } from "./lex";

export type BatchTranslationResult =
  | { ok: true; translations: string[]; source: string }
  | { ok: false; kind: "limit" | "unavailable"; message: string };

const CACHE_TTL_MS = 7 * 24 * 60 * 60_000;
const MAX_CACHE_ENTRIES = 2500;
const CONCURRENCY = 5;

const translationCache = new Map<string, { at: number; text: string; source: string }>();
const inFlight = new Map<string, Promise<SingleResult>>();

type SingleResult =
  { ok: true; text: string; source: string } | { ok: false; kind: "limit" | "unavailable" };

function setCached(key: string, text: string, source: string) {
  translationCache.set(key, { at: Date.now(), text, source });
  if (translationCache.size > MAX_CACHE_ENTRIES) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
}

async function translateViaGtx(text: string, from: string, to: string): Promise<SingleResult> {
  try {
    const u = new URL("https://translate.googleapis.com/translate_a/single");
    u.searchParams.set("client", "gtx");
    u.searchParams.set("sl", from || "auto");
    u.searchParams.set("tl", to);
    u.searchParams.set("dt", "t");
    u.searchParams.set("q", text);

    const res = await fetch(u.toString(), {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json" },
    });
    if (res.status === 429) {
      return { ok: false, kind: "limit" };
    }
    if (!res.ok) {
      return { ok: false, kind: "unavailable" };
    }
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body) || !Array.isArray(body[0])) {
      return { ok: false, kind: "unavailable" };
    }
    const combined = (body[0] as unknown[])
      .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
      .join("")
      .trim();
    if (!combined) {
      return { ok: false, kind: "unavailable" };
    }
    return { ok: true, text: combined, source: "Google Translate" };
  } catch {
    return { ok: false, kind: "unavailable" };
  }
}

async function translateViaMyMemory(text: string, from: string, to: string): Promise<SingleResult> {
  if (text.length > 480 || !from || from === "auto") {
    return { ok: false, kind: "unavailable" };
  }
  try {
    const u = new URL("https://api.mymemory.translated.net/get");
    u.searchParams.set("q", text);
    u.searchParams.set("langpair", `${from}|${to}`);

    const res = await fetch(u.toString(), {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    const body = (await res.json().catch(() => null)) as {
      responseStatus?: number | string;
      quotaFinished?: boolean;
      responseData?: { translatedText?: string };
    } | null;

    if (res.status === 429 || body?.quotaFinished || Number(body?.responseStatus) === 429) {
      return { ok: false, kind: "limit" };
    }
    const translated = body?.responseData?.translatedText;
    if (!res.ok || Number(body?.responseStatus) !== 200 || !translated) {
      return { ok: false, kind: "unavailable" };
    }
    return { ok: true, text: plainDefinition(translated), source: "MyMemory" };
  } catch {
    return { ok: false, kind: "unavailable" };
  }
}

function translateSegment(text: string, from: string, to: string): Promise<SingleResult> {
  const trimmed = text.trim();
  if (!trimmed) {
    return Promise.resolve({ ok: true, text: "", source: "original" });
  }
  if (from === to) {
    return Promise.resolve({ ok: true, text, source: "original" });
  }
  if (from === "zh-CN" && to === "zh-TW") {
    return Promise.resolve({
      ok: true,
      text: convertChineseText(text, "traditional"),
      source: "OpenCC",
    });
  }
  if (from === "zh-TW" && to === "zh-CN") {
    return Promise.resolve({
      ok: true,
      text: convertChineseText(text, "simplified"),
      source: "OpenCC",
    });
  }

  const key = `${from}|${to}|${trimmed}`;
  const cached = translationCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return Promise.resolve({ ok: true, text: cached.text, source: cached.source });
  }

  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = (async (): Promise<SingleResult> => {
    const primary = await translateViaGtx(trimmed, from, to);
    if (primary.ok) {
      setCached(key, primary.text, primary.source);
      return primary;
    }
    const fallback = await translateViaMyMemory(trimmed, from, to);
    if (fallback.ok) {
      setCached(key, fallback.text, fallback.source);
      return fallback;
    }
    return primary.kind === "limit" || fallback.kind === "limit"
      ? { ok: false, kind: "limit" }
      : { ok: false, kind: "unavailable" };
  })().finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, task);
  return task;
}

export async function translatePassageBatch(data: {
  segments: string[];
  from: string;
  to: string;
}): Promise<BatchTranslationResult> {
  const { segments, from, to } = data;
  if (segments.length === 0) {
    return { ok: true, translations: [], source: "original" };
  }

  const results = new Array<SingleResult>(segments.length);
  let cursor = 0;

  async function worker() {
    while (cursor < segments.length) {
      const idx = cursor++;
      results[idx] = await translateSegment(segments[idx]!, from, to);
    }
  }

  const workerCount = Math.min(CONCURRENCY, segments.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const failed = results.filter((r) => !r.ok) as Extract<SingleResult, { ok: false }>[];
  if (failed.length === results.length) {
    const isLimit = failed.some((f) => f.kind === "limit");
    return {
      ok: false,
      kind: isLimit ? "limit" : "unavailable",
      message: isLimit
        ? "The translation service is busy right now. Please try again in a moment."
        : "Couldn’t reach the translation service right now. Please try again.",
    };
  }

  const translations = results.map((r, i) => (r.ok ? r.text : segments[i]!));
  const source =
    (results.find((r) => r.ok) as Extract<SingleResult, { ok: true }> | undefined)?.source ??
    "Translation";

  return { ok: true, translations, source };
}
