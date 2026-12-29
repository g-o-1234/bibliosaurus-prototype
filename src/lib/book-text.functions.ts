import { createServerFn } from "@tanstack/react-start";
import { loadBookText, loadGutenbergMeta } from "./book-text-loader";

export {
  extractAndCleanGutenbergText,
  extractHtmlBoilerplateAndClean,
  htmlToText,
  parseGutenbergRdf,
  readableCandidates,
  stripGutenbergBoilerplate,
  type BookSourceInfo,
  type CleanedBookResult,
  type GutenbergMeta,
} from "./book-text-loader";

/** Book metadata straight from Project Gutenberg, for when Gutendex is unreachable. */
export const fetchGutenbergMeta = createServerFn({ method: "POST" })
  .inputValidator((d: { bookId: number }) => {
    const id = Number(d?.bookId);
    if (!Number.isInteger(id) || id <= 0 || id > 10_000_000) throw new Error("Invalid book id");
    return { bookId: id };
  })
  .handler(async ({ data }) => loadGutenbergMeta(data.bookId));

/**
 * Fetches the real ebook text for a book id. Format URLs are tried directly from
 * Project Gutenberg first, then RDF / Gutendex format URLs as fallbacks.
 */
export const fetchBookText = createServerFn({ method: "POST" })
  .inputValidator((d: { bookId: number }) => {
    const id = Number(d?.bookId);
    if (!Number.isInteger(id) || id <= 0 || id > 10_000_000) throw new Error("Invalid book id");
    return { bookId: id };
  })
  .handler(async ({ data }) => loadBookText(data.bookId));
