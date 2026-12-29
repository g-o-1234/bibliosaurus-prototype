import { HEADING_MARK, plainText } from "./text-format";

export const CHARS_PER_PAGE = 1800;

export type Section = { title: string; page: number };
export type Paged = { pages: string[][]; sections: Section[] };

const HEADING = /^(chapter|book|part|story|canto|act|section|stave)\s+([0-9ivxlcdm]+|[a-z-]+)\b/i;

/** Splits Gutenberg plain text into paragraphs and fixed-size pages. */
export function paginate(text: string): Paged {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => {
      const cleaned = p.replace(/\s*\n\s*/g, " ").trim();
      return cleaned.startsWith(HEADING_MARK)
        ? HEADING_MARK + cleaned.slice(HEADING_MARK.length).trim()
        : cleaned;
    })
    .filter((p) => p.length > 0 && p !== HEADING_MARK);

  const rawHeading = paragraphs.map(
    (p) => p.startsWith(HEADING_MARK) || (p.length < 90 && HEADING.test(p)),
  );

  // Detect Table-of-Contents clusters (3+ headings in close succession with little/no body prose).
  const isToc = new Array<boolean>(paragraphs.length).fill(false);
  for (let i = 0; i < paragraphs.length; i++) {
    if (!rawHeading[i]) continue;
    const startsWithMark = paragraphs[i]!.startsWith(HEADING_MARK);
    const indices = [i];
    let j = i + 1;
    while (j < paragraphs.length) {
      if (rawHeading[j]) {
        // Real chapter headings use HEADING_MARK (<h1>-<h4>), whereas TOC entries do not.
        if (!startsWithMark && paragraphs[j]!.startsWith(HEADING_MARK)) break;
        indices.push(j);
        j++;
        continue;
      }
      // Allow at most 1 short synopsis line (< 120 chars) between TOC heading entries.
      if (
        paragraphs[j]!.length < 120 &&
        j + 1 < paragraphs.length &&
        rawHeading[j + 1] &&
        (startsWithMark || !paragraphs[j + 1]!.startsWith(HEADING_MARK))
      ) {
        j++;
        continue;
      }
      break;
    }
    if (indices.length >= 3) {
      // If the very last item resets to 1/I and is followed by long body prose (with at most 1 subtitle line), exclude it from TOC.
      const last = indices[indices.length - 1]!;
      const p1 = paragraphs[last + 1];
      const p2 = paragraphs[last + 2];
      const hasOpeningProse =
        (p1 && !rawHeading[last + 1] && p1.length > 150) ||
        (p1 && !rawHeading[last + 1] && p2 && !rawHeading[last + 2] && p2.length > 150);
      const tocIndices =
        hasOpeningProse &&
        /\b(1|I|ONE)\b/i.test(paragraphs[last]!) &&
        !/\b(1|I|ONE)\b/i.test(paragraphs[indices[indices.length - 2]!]!)
          ? indices.slice(0, -1)
          : indices;
      for (const idx of tocIndices) isToc[idx] = true;
      i = tocIndices[tocIndices.length - 1]!;
    }
  }

  const pages: string[][] = [];
  const sections: Section[] = [];
  let cur: string[] = [];
  let size = 0;
  let curHasBody = false;

  for (let i = 0; i < paragraphs.length; i++) {
    const raw = paragraphs[i]!;
    const isH = rawHeading[i]! && !isToc[i]!;
    const formatted = isH
      ? raw.startsWith(HEADING_MARK)
        ? raw
        : HEADING_MARK + raw
      : isToc[i]! && raw.startsWith(HEADING_MARK)
        ? raw.slice(HEADING_MARK.length).trim()
        : raw;

    // Only start a new page before a real chapter heading when the current page has body prose.
    if (isH && cur.length && curHasBody) {
      pages.push(cur);
      cur = [];
      size = 0;
      curHasBody = false;
    }

    if (size + formatted.length > CHARS_PER_PAGE && cur.length && curHasBody) {
      // Never leave trailing headings orphaned at the bottom of a flushed page.
      const trailing: string[] = [];
      while (cur.length && cur[cur.length - 1]!.startsWith(HEADING_MARK)) {
        trailing.unshift(cur.pop()!);
      }
      if (cur.length) {
        pages.push(cur);
        cur = trailing;
        size = trailing.reduce((sum, item) => sum + item.length, 0);
        curHasBody = false;
        // Re-point any moved section entries to the new page index.
        const newPageIdx = pages.length;
        for (let k = sections.length - 1; k >= 0; k--) {
          if (
            sections[k]!.page === newPageIdx - 1 &&
            trailing.some((t) => plainText(t) === sections[k]!.title)
          ) {
            sections[k]!.page = newPageIdx;
          } else {
            break;
          }
        }
      } else {
        cur = trailing;
      }
    }

    if (isH) {
      sections.push({ title: plainText(formatted), page: pages.length });
    } else {
      curHasBody = true;
    }

    cur.push(formatted);
    size += formatted.length;
  }

  if (cur.length) pages.push(cur);
  if (!pages.length) pages.push(["(This book appears to be empty.)"]);
  return { pages, sections };
}

const STOP = new Set(
  "about above after again against because before being below between could during every further having himself herself itself other should there these those through under until where which while would yourself their them they this that with from were have been said what when into upon your than then only very just also some such more most much many".split(
    " ",
  ),
);

/** Picks distinctive words that appear in the given text. */
export function pickWords(text: string, n: number, rand = Math.random): string[] {
  const words = Array.from(
    new Set((text.toLowerCase().match(/\b[a-z]{6,12}\b/g) ?? []).filter((w) => !STOP.has(w))),
  );
  const out: string[] = [];
  while (out.length < n && words.length) {
    const i = Math.floor(rand() * words.length);
    out.push(words.splice(i, 1)[0]!);
  }
  return out;
}

export const DECOYS = [
  "volcano",
  "spaceship",
  "skateboard",
  "pineapple",
  "telescope",
  "computer",
  "dinosaur",
  "rainbow",
  "submarine",
  "helicopter",
  "popcorn",
  "penguin",
  "robotic",
  "tornado",
  "cupcake",
  "astronaut",
  "jellyfish",
  "airplane",
  "hamburger",
  "trampoline",
  "keyboard",
  "backpack",
  "snowboard",
  "lollipop",
];
