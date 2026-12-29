/** Inline markers produced by the book-text pipeline (never present in real ebook text). */
export const EM_OPEN = "\u0001";
export const EM_CLOSE = "\u0002";
export const HEADING_MARK = "\u0003";

// Gutenberg plain text marks italics as _word_. Only convert underscores that
// wrap a phrase at word boundaries, so identifiers like snake_case stay intact.
const UNDERSCORE_EMPHASIS =
  /(^|[\s([{"'“‘«—–-])_([^_\s](?:[^_\n]{0,200}?[^_\s])?)_(?=$|[\s.,;:!?)\]}"'”’»—–-])/g;

export function markUnderscoreEmphasis(s: string) {
  return s.replace(
    UNDERSCORE_EMPHASIS,
    (_m, pre: string, inner: string) => `${pre}${EM_OPEN}${inner}${EM_CLOSE}`,
  );
}

export type Segment = { text: string; em: boolean };

/** Splits a paragraph into plain and emphasized runs. */
export function toSegments(paragraph: string): Segment[] {
  const s = markUnderscoreEmphasis(paragraph.replace(HEADING_MARK, ""));
  const out: Segment[] = [];
  let em = false;
  let buf = "";
  for (const ch of s) {
    if (ch === EM_OPEN || ch === EM_CLOSE) {
      if (buf) out.push({ text: buf, em });
      buf = "";
      em = ch === EM_OPEN;
    } else buf += ch;
  }
  if (buf) out.push({ text: buf, em });
  return out;
}

export function isHeading(paragraph: string) {
  return paragraph.startsWith(HEADING_MARK);
}

export function plainText(paragraph: string) {
  return toSegments(paragraph)
    .map((s) => s.text)
    .join("");
}
