import { DEMO_MODE } from "./demo-mode";
import { demoBookTexts } from "./demo-books";
import { fetchBookText } from "./book-text.functions";
import { extractAndCleanGutenbergText, type BookSourceInfo } from "./book-text-loader";
import { getOfflineBook } from "./offline-books";

export const BOOK_TEXT_CACHE_PREFIX = "bibliosaurus:book-text:v4:";

export type LoadedBookText =
  | {
      ok: true;
      text: string;
      format: "html" | "text";
      source?: string;
      info: BookSourceInfo;
    }
  | { ok: false; kind: "missing" | "unsupported" | "file"; error: string };

export function clearCachedBookText(bookId: number) {
  try {
    localStorage.removeItem(`${BOOK_TEXT_CACHE_PREFIX}${bookId}`);
  } catch {
    // ignore storage errors
  }
}

export async function loadClientBookText(bookId: number): Promise<LoadedBookText> {
  const local = DEMO_MODE ? demoBookTexts[bookId] : undefined;
  if (local) {
    const cleaned = extractAndCleanGutenbergText(local, { format: "text", bookId });
    return {
      ok: true,
      text: cleaned.text,
      format: "text",
      source: `https://www.gutenberg.org/ebooks/${bookId}`,
      info: cleaned.info,
    };
  }

  const cacheKey = `${BOOK_TEXT_CACHE_PREFIX}${bookId}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as {
        text?: unknown;
        format?: unknown;
        source?: unknown;
        info?: BookSourceInfo;
      };
      if (
        typeof parsed?.text === "string" &&
        parsed.text.length > 200 &&
        parsed.info &&
        typeof parsed.info === "object"
      ) {
        return {
          ok: true,
          text: parsed.text,
          format: parsed.format === "html" ? "html" : "text",
          ...(typeof parsed.source === "string" ? { source: parsed.source } : {}),
          info: parsed.info,
        };
      }
    }
  } catch {
    // ignore localStorage read error
  }

  // Check dedicated IndexedDB offline copy before making a network request
  const offlineCopy = await getOfflineBook(bookId).catch(() => null);
  if (offlineCopy && offlineCopy.text) {
    return {
      ok: true,
      text: offlineCopy.text,
      format: offlineCopy.format,
      ...(offlineCopy.source ? { source: offlineCopy.source } : {}),
      info: offlineCopy.info ?? extractAndCleanGutenbergText("", { bookId }).info,
    };
  }

  let res: LoadedBookText;
  try {
    const httpRes = await fetch(`/api/book-text?id=${bookId}`);
    if (httpRes.ok) {
      res = (await httpRes.json()) as LoadedBookText;
    } else {
      res = (await fetchBookText({ data: { bookId } })) as LoadedBookText;
    }
  } catch {
    try {
      res = (await fetchBookText({ data: { bookId } })) as LoadedBookText;
    } catch {
      return {
        ok: false,
        kind: "missing",
        error: "You appear to be offline and this book has not been saved for offline reading yet.",
      };
    }
  }

  if (res.ok && res.text) {
    const info = res.info ?? extractAndCleanGutenbergText("", { bookId }).info;
    const normalized: LoadedBookText = {
      ok: true,
      text: res.text,
      format: res.format,
      ...(res.source ? { source: res.source } : {}),
      info,
    };
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({
          text: normalized.text,
          format: normalized.format,
          source: normalized.source,
          info: normalized.info,
        }),
      );
    } catch {
      // ignore localStorage quota/write error
    }
    return normalized;
  }

  return res;
}
