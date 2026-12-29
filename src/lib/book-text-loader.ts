import { EM_CLOSE, EM_OPEN, HEADING_MARK } from "./text-format";

const MAX_CHARS = 2_500_000;
const UA = { "User-Agent": "Bibliosaurus/1.0 (children's reading app)" };

export type Formats = Record<string, string>;
export type GutenbergMeta = {
  id: number;
  title: string;
  authors: { name: string; birth_year: number | null; death_year: number | null }[];
  contributors?: {
    name: string;
    birth_year: number | null;
    death_year: number | null;
    role: "author" | "illustrator" | "translator" | "editor" | "adapter" | "contributor";
  }[];
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  copyright: boolean | null;
  media_type: string;
  formats: Formats;
  download_count: number;
};

export type BookSourceInfo = {
  ebookId?: number;
  title?: string;
  author?: string;
  translator?: string;
  releaseDate?: string;
  updatedDate?: string;
  language?: string;
  isbn?: string;
  sourceUrl?: string;
  otherFormatsUrl?: string;
  credits: string[];
  transcriberNotes: string[];
  editionNotes: string[];
  removedSnippetsCount: number;
  licenseNotice: string;
  licenseSummary: string;
  licenseUrl: string;
};

export type CleanedBookResult = {
  text: string;
  info: BookSourceInfo;
};

const DEFAULT_LICENSE_SUMMARY =
  "This eBook is provided by Project Gutenberg. Works not protected by U.S. copyright law may be freely copied, redistributed, and re-used in the United States under the terms of the Project Gutenberg License. Copyright rules may vary outside the United States; check the laws of your country before using or redistributing this eBook.";

const DEFAULT_LICENSE_URL = "https://www.gutenberg.org/policy/license.html";

function createEmptySourceInfo(bookId?: number): BookSourceInfo {
  const info: BookSourceInfo = {
    credits: [],
    transcriberNotes: [],
    editionNotes: [],
    removedSnippetsCount: 0,
    licenseNotice: "",
    licenseSummary: DEFAULT_LICENSE_SUMMARY,
    licenseUrl: DEFAULT_LICENSE_URL,
  };
  if (bookId && bookId > 0) {
    info.ebookId = bookId;
    info.sourceUrl = `https://www.gutenberg.org/ebooks/${bookId}`;
    info.otherFormatsUrl = `https://www.gutenberg.org/ebooks/${bookId}`;
  }
  return info;
}

function pushUnique(target: string[], raw: string) {
  const normalized = raw
    .replace(new RegExp(`[${EM_OPEN}${EM_CLOSE}${HEADING_MARK}]`, "g"), "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) return;
  const key = normalized.toLowerCase().replace(/\s+/g, " ");
  if (target.some((item) => item.toLowerCase().replace(/\s+/g, " ") === key)) return;
  target.push(normalized);
}

function stripInlineMarks(s: string) {
  return s.replace(new RegExp(`[${EM_OPEN}${EM_CLOSE}${HEADING_MARK}]`, "g"), "").trim();
}

function parseGutenbergHeaderMetadata(rawHeader: string, info: BookSourceInfo) {
  const cleaned = rawHeader.replace(/\r\n?/g, "\n").trim();
  if (!cleaned) return;

  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const full = lines.join("\n");

  const matchField = (re: RegExp) => re.exec(full)?.[1]?.replace(/\s+/g, " ").trim();

  const title = matchField(/^Title\s*:\s*(.+)$/im);
  if (title && !info.title) info.title = title;

  const author = matchField(/^Author\s*:\s*(.+)$/im);
  if (author && !info.author) info.author = author;

  const translator = matchField(/^Translator\s*:\s*(.+)$/im);
  if (translator && !info.translator) info.translator = translator;

  const releaseMatch = /^(?:Release [Dd]ate|Posting [Dd]ate)\s*:\s*(.+)$/im.exec(full);
  if (releaseMatch?.[1]) {
    const rawRel = releaseMatch[1].replace(/\s+/g, " ").trim();
    const idInRel = /\[(?:eBook|EBook|EText)\s*#(\d+)\]/i.exec(rawRel);
    if (idInRel?.[1] && !info.ebookId) {
      info.ebookId = Number(idInRel[1]);
      info.sourceUrl = `https://www.gutenberg.org/ebooks/${info.ebookId}`;
    }
    const dateOnly = rawRel.replace(/\s*\[[^\]]*\]\s*/g, "").trim();
    if (dateOnly && !info.releaseDate) info.releaseDate = dateOnly;
  }

  const updated = matchField(/^(?:Most recently updated|Last updated|Updated)\s*:\s*(.+)$/im);
  if (updated && !info.updatedDate) info.updatedDate = updated;

  const lang = matchField(/^Language\s*:\s*(.+)$/im);
  if (lang && !info.language) info.language = lang;

  const isbn = matchField(/^Isbn(?:\s*\([^)]*\))?\s*:\s*(.+)$/im);
  if (isbn && !info.isbn) info.isbn = isbn;

  const otherFormats = matchField(/^Other information and formats\s*:\s*(.+)$/im);
  if (otherFormats && !info.otherFormatsUrl) {
    info.otherFormatsUrl = otherFormats.startsWith("http")
      ? otherFormats
      : `https://${otherFormats.replace(/^\/+/, "")}`;
  }

  const ebookIdMatch = /\[(?:eBook|EBook|eText|EText)\s*#(\d+)\]/i.exec(full);
  if (ebookIdMatch?.[1] && !info.ebookId) {
    info.ebookId = Number(ebookIdMatch[1]);
    info.sourceUrl = `https://www.gutenberg.org/ebooks/${info.ebookId}`;
  }

  // Extract multi-line Credits / Produced by block inside header
  const creditsMatch =
    /^(?:Credits|Produced by)\s*:\s*([\s\S]*?)(?=\n(?:Title|Author|Translator|Release [Dd]ate|Most recently updated|Last updated|Language|Character set|Encoding|Isbn|Other information|\*\*\*\s*START OF)|$)/im.exec(
      full,
    );
  if (creditsMatch?.[1]) {
    const val = creditsMatch[1]
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !/^\*{3}/.test(l))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (val) pushUnique(info.credits, val);
  } else {
    const producedLine = /^(Produced by\s+.+)$/im.exec(full);
    if (producedLine?.[1]) pushUnique(info.credits, producedLine[1]);
  }

  // Capture header legal/use notice lines
  const useNotice = full.match(
    /This eBook is for the use of anyone anywhere[\s\S]*?(?=\n(?:Title|Author|Translator|Release [Dd]ate|Posting [Dd]ate|Language|Credits|Character set|Other information|Isbn|\*\*\*\s*START OF)|$)/i,
  )?.[0];
  if (useNotice) {
    const cleanUse = useNotice.replace(/\s+/g, " ").trim();
    if (cleanUse && !info.licenseNotice) {
      info.licenseNotice = cleanUse;
    }
  }
}

function parseGutenbergFooterMetadata(rawFooter: string, info: BookSourceInfo) {
  const cleaned = rawFooter
    .replace(/\r\n?/g, "\n")
    .replace(/^\*{3}\s*END OF[^\n]*\*{3}\s*/i, "")
    .trim();
  if (!cleaned) return;

  // Keep a concise, legally accurate summary while preserving the extracted full notice text.
  const fullNormalized = cleaned.replace(/\n{3,}/g, "\n\n").trim();
  if (fullNormalized) {
    info.licenseNotice = info.licenseNotice
      ? `${info.licenseNotice}\n\n${fullNormalized}`
      : fullNormalized;
  }

  const updatedMatch = /Updated editions will replace the previous one[^\n]*(?:\n[^\n]*)?/i.exec(
    cleaned,
  );
  const publicDomainMatch =
    /Creating the works from print editions not protected by U\.S\. copyright law[\s\S]*?trademark license[^.]*\./i.exec(
      cleaned,
    );
  const summaryParts = [
    publicDomainMatch?.[0]?.replace(/\s+/g, " ").trim(),
    updatedMatch?.[0]?.replace(/\s+/g, " ").trim(),
  ].filter((x): x is string => Boolean(x));

  if (summaryParts.length > 0) {
    info.licenseSummary = summaryParts.join(" ");
  }
}

function isDigitizationCreditParagraph(rawParagraph: string, nearStartOrEnd: boolean): boolean {
  const plain = stripInlineMarks(rawParagraph).replace(/\s+/g, " ").trim();
  if (!plain || plain.length > 900) return false;

  // Never drop narrative dialogue paragraphs.
  const hasDialogueQuotes = /[“"”].+[“"”]/.test(plain) && plain.length > 160;
  if (hasDialogueQuotes) return false;

  // Strong unmistakable digitization / PG / DP / archive cues
  const hasStrongCreditMarker =
    /\b(?:project gutenberg|online distributed proofreading|distributed proofreaders|pgdp\.net|www\.gutenberg\.org|gutenberg\.org|archive\.org|internet archive|google books|hathitrust|university of adelaide|eris project|duncan research|millennium fulcrum|e-?text\s*(?:prepared|produced|transcribed|created|converted)|etext\s*(?:prepared|produced|transcribed|created)|ebook\s*#?\d+|e-?book\s*#?\d+|html version by|html edition by|further corrections by|this file was produced from images|updated editions will replace)\b/i.test(
      plain,
    );

  // Explicit "Produced by ..." line in header/footer area (avoid prose like "produced by the entrance of servants")
  if (/^produced by\b/i.test(plain)) {
    if (hasStrongCreditMarker) return true;
    if (nearStartOrEnd && plain.length <= 280) {
      // Distinguish "Produced by the storm..." from "Produced by A. Light, Linda Bowser, and David Widger."
      const after = plain.replace(/^produced by\s+/i, "");
      if (
        !/^(?:the|a|an|this|that|his|her|their|its|our|my|some|such|any|every|each)\s+[a-z]+\s+(?:of|in|on|at|to|from|which|that|when|was|were|is|are|had|have)\b/i.test(
          after,
        ) &&
        (/^[A-Z][\w.'’-]+(?:\s+[A-Z][\w.'’-]+)*(?:\s*,\s*|\s+and\s+|\s*$)/.test(after) ||
          /@|https?:\/\/|www\./i.test(after))
      ) {
        return true;
      }
    }
    return false;
  }

  // Explicit e-text / proofreading / transcription credit starters (and continuation lines)
  if (
    /^(?:e-?text(?:\s+was)?\s+(?:prepared|produced|transcribed|created|converted|formatted|proofread)|this e-?text|this e-?book (?:was|is) (?:produced|prepared|created|converted|formatted|for the use)|this file was produced|html (?:version|edition) by|prepared by|transcribed by|scanned by|proofread(?:ing)? by|formatted by|converted by|further corrections by|digitized by|encoded by|credits\s*:|end of (?:the )?project gutenberg|end of project gutenberg|(?:and|&)\s+(?:the\s+)?project gutenberg\b|(?:the\s+)?project gutenberg\s+(?:online\s+)?distributed\s+proofreading|\(?(?:https?:\/\/)?(?:www\.)?pgdp\.net\)?$)/i.test(
      plain,
    )
  ) {
    return hasStrongCreditMarker || nearStartOrEnd;
  }

  // Millennium Fulcrum Edition notice (Alice #11, Peter Pan #16)
  if (/^(?:a\s+|the\s+)?millennium fulcrum edition\b/i.test(plain)) {
    return true;
  }

  // Illustrated edition cross-link ad (e.g. Sherlock Holmes #1661)
  if (
    /^there is an illustrated edition of this title\b[\s\S]{0,200}(?:ebook|gutenberg|#\d+)/i.test(
      plain,
    )
  ) {
    return true;
  }

  // Bracketed digitization note (e.g. Black Beauty #271)
  if (
    /^\[(?:transcriber(?:'|’)?s?\s*notes?|note:|e-?text note:|editor(?:'|’)?s?\s*digitization note:|encoding note:)[^\]]*\]$/i.test(
      plain,
    ) &&
    /\b(?:etext|e-?text|ebook|e-?book|transcrib|proofread|digitiz|scanned|project gutenberg|html|gutenberg|pgdp|source|typos?|corrections|american edition)\b/i.test(
      plain,
    )
  ) {
    return true;
  }

  // Standalone download/website promo lines
  if (
    /^(?:download|read online|other formats|most people start at our website|for more free e-?books|donate to project gutenberg|if you are not located in the united states|you may copy it, give it away or re-?use it)\b/i.test(
      plain,
    ) &&
    (hasStrongCreditMarker || /free e-?books|copyright|license|trademark|newsletter/i.test(plain))
  ) {
    return true;
  }

  return false;
}

const TRANSCRIBER_HEADING_RE =
  /^(?:original\s+)?(?:transcriber(?:'|’)?s?\s+(?:notes?|corrections?)|proofreader(?:'|’)?s?\s+notes?|e-?text\s+notes?|digital\s+edition\s+notes?|transcription\s+notes?|production\s+notes?|errata\s+corrected\s+by\s+transcriber)\s*:?$/i;

const TRANSCRIBER_INLINE_RE =
  /^\[?(?:original\s+)?(?:transcriber(?:'|’)?s?\s+notes?|proofreader(?:'|’)?s?\s+notes?|e-?text\s+notes?|digital\s+edition\s+notes?|transcription\s+notes?)\s*[:.—-]/i;

const LITERARY_SECTION_HEADING_RE =
  /^(?:preface|author(?:'|’)?s?\s+(?:preface|note|introduction|foreword)|translator(?:'|’)?s?\s+(?:preface|note|introduction)|editor(?:'|’)?s?\s+(?:preface|note|introduction)|introduction|foreword|prologue|dedication|contents|table of contents|list of illustrations|chapter\s+|book\s+|part\s+|letter\s+|stave\s+|act\s+|canto\s+|etymology\b|extracts\b|appendix|appendices|glossary|epilogue|afterword|footnotes?|notes\b|historical notes?|index\b|fin\.?$|finis\.?$|the end\.?$|livre\s+|chapitre\s+|prólogo|prélude|préface|vorwort|prefazione|序|敘)/i;

const NON_BOOK_DIV_CLASS_RE =
  /\b(?:tnote|tnotes|transnote|transnotes|transcribernote|transcribersnote|mynote)\b/i;

const DIGITIZATION_NOTE_CUE_RE =
  /\b(?:transcrib|proofread|etext|e-?text|ebook|e-?book|project gutenberg|gutenberg|pgdp|internet archive|archive\.org|google books|hathitrust|typographical|typos?\b|hyphenation|archaic spelling|cover art|public domain|emendations|reformatted|scanned|silently corrected|html document|inconsistent|corrections|university of adelaide|eris project|virginia tech)\b/i;

function isBareIllustrationPlaceholder(rawParagraph: string): boolean {
  const plain = stripInlineMarks(rawParagraph).trim();
  return /^\[Illustration\]$/i.test(plain);
}

function isEndOfGutenbergLine(rawParagraph: string): boolean {
  const plain = stripInlineMarks(rawParagraph).replace(/\s+/g, " ").trim();
  return /^(?:\*{3}\s*)?end of (?:the |this )?project gutenberg(?:'|’|s|™)?\b/i.test(plain);
}

function isLicenseStartLine(rawParagraph: string): boolean {
  const plain = stripInlineMarks(rawParagraph).replace(/\s+/g, " ").trim();
  return /^(?:start:\s*full license|the full project gutenberg(?:™)?\s+license|updated editions will replace the previous one|creating the works from print editions not protected by u\.s\. copyright law)/i.test(
    plain,
  );
}

function isShortTitleOrContentsLine(rawParagraph: string): boolean {
  const plain = stripInlineMarks(rawParagraph).trim();
  if (!plain) return true;
  if (plain.length < 100 && !/[.!?]\s+[A-Z]/.test(plain)) return true;
  if (/^(?:contents|table of contents|list of illustrations)\b/i.test(plain)) return true;
  if (/^\[Illustration:/i.test(plain)) return true;
  return false;
}

/**
 * Cleans Project Gutenberg non-book boilerplate (headers, footers, digitization credits,
 * proofreading acknowledgments, transcriber notes, download instructions, and license blocks)
 * from reading text while preserving all original literary content (prefaces, introductions,
 * dedications, letters, footnotes, historical notes, appendices, glossaries, epilogues) and
 * moving legally required notices and credits into `info`.
 */
export function extractAndCleanGutenbergText(
  raw: string,
  opts?: { format?: "html" | "text"; bookId?: number },
): CleanedBookResult {
  const info = createEmptySourceInfo(opts?.bookId);
  let body = raw.replace(/\r\n?/g, "\n");
  const originalTrimmed = body.trim();

  // 1. Capture & remove header before *** START OF ... ***
  const startMatch = body.match(
    /\*{3}\s*START OF (?:THE|THIS)?\s*(?:PROJECT GUTENBERG|EBOOK)?[^\n*]*\*{3}/i,
  );
  if (startMatch && startMatch.index !== undefined) {
    const headerPart = body.slice(0, startMatch.index);
    parseGutenbergHeaderMetadata(headerPart, info);
    const afterMarker = startMatch.index + startMatch[0].length;
    const nl = body.indexOf("\n", afterMarker);
    const candidateBody = body.slice(nl >= 0 ? nl + 1 : afterMarker).trim();
    if (candidateBody.length >= 200) {
      body = candidateBody;
    }
  }

  // 2. Capture & remove footer from *** END OF ... *** onward.
  // Search past the first 200 chars rather than strictly 70%, because short classic
  // stories have a ~19KB Gutenberg license footer that can exceed 30% of the total file.
  const endRe = /\*{3}\s*END OF (?:THE|THIS)?\s*(?:PROJECT GUTENBERG|EBOOK)[^\n*]*\*{3}/gi;
  let lastEndMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = endRe.exec(body)) !== null) {
    if (m.index >= 200) lastEndMatch = m;
  }
  if (lastEndMatch && lastEndMatch.index !== undefined) {
    const afterEnd = body.slice(lastEndMatch.index);
    // Safety: ensure no actual chapter follows the marker before cutting
    if (!/\n\s*chapter\s+(?:1|i|one|2|ii|two)\b/i.test(stripInlineMarks(afterEnd.slice(0, 800)))) {
      parseGutenbergFooterMetadata(afterEnd, info);
      const candidateBody = body.slice(0, lastEndMatch.index).trim();
      if (candidateBody.length >= 200) {
        body = candidateBody;
      }
    }
  }

  // 3. Split into paragraphs for high-precision front/back metadata extraction
  const rawParagraphs = body.split(/\n{2,}/);
  const removed = new Set<number>();

  // 3a. Front-matter scan: scan opening window (up to first 220 paragraphs or 12000 chars).
  // Skip over title/author/long contents tables (e.g. Moby-Dick's 135-chapter TOC) cleanly
  // so we catch Transcriber's Notes right after Contents and Duncan Research / PGDP lines.
  let frontChars = 0;
  let literaryProseStreak = 0;
  for (let i = 0; i < rawParagraphs.length && i < 220 && frontChars < 12000; i++) {
    const para = rawParagraphs[i] ?? "";
    const trimmed = para.trim();
    const plain = stripInlineMarks(trimmed).replace(/\s+/g, " ").trim();
    frontChars += trimmed.length;
    if (!plain) continue;

    if (isBareIllustrationPlaceholder(trimmed)) {
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }

    // Explicit "Transcriber's Notes" heading followed by contiguous note paragraphs
    if (TRANSCRIBER_HEADING_RE.test(plain)) {
      removed.add(i);
      const noteParts: string[] = [];
      let j = i + 1;
      while (j < rawParagraphs.length) {
        const nextRaw = (rawParagraphs[j] ?? "").trim();
        const nextPlain = stripInlineMarks(nextRaw).replace(/\s+/g, " ").trim();
        if (!nextPlain) {
          j++;
          continue;
        }
        if (
          LITERARY_SECTION_HEADING_RE.test(nextPlain) &&
          !TRANSCRIBER_HEADING_RE.test(nextPlain)
        ) {
          break;
        }
        if (
          noteParts.length > 0 &&
          !DIGITIZATION_NOTE_CUE_RE.test(nextPlain) &&
          !TRANSCRIBER_INLINE_RE.test(nextPlain) &&
          nextPlain.length > 260
        ) {
          break;
        }
        noteParts.push(nextPlain);
        removed.add(j);
        info.removedSnippetsCount++;
        j++;
        if (noteParts.length >= 120) break;
      }
      if (noteParts.length > 0) {
        pushUnique(info.transcriberNotes, noteParts.join("\n\n"));
      }
      i = j - 1;
      continue;
    }

    // Single-paragraph inline Transcriber's Note
    if (TRANSCRIBER_INLINE_RE.test(plain) && DIGITIZATION_NOTE_CUE_RE.test(plain)) {
      pushUnique(info.transcriberNotes, plain);
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }

    // Digitization credits / Millennium Fulcrum Edition / Illustrated edition banners
    if (isDigitizationCreditParagraph(trimmed, true)) {
      if (
        /\b(?:millennium fulcrum|illustrated edition|ebook\s*#?\d+|e-?book\s*#?\d+)\b/i.test(plain)
      ) {
        pushUnique(info.editionNotes, plain);
        if (/\bduncan research\b/i.test(plain)) pushUnique(info.credits, "Duncan Research");
      } else if (/^\[?(?:transcriber|note:|e-?text note)/i.test(plain)) {
        pushUnique(info.transcriberNotes, plain);
      } else {
        pushUnique(info.credits, plain);
      }
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }

    // Stop front-matter scan once we hit actual literary prose (2 substantial prose paragraphs).
    // Do not stop solely on a bare heading word like "Epilogue" or "Chapter", which commonly
    // appears inside a Table of Contents right before a Transcriber's Note.
    if (!isShortTitleOrContentsLine(trimmed) && plain.length >= 160) {
      literaryProseStreak++;
      if (literaryProseStreak >= 2) break;
    }
  }

  // 3b. Back-matter scan: inspect the tail (last ~32 paragraphs or 18000 chars) for
  // trailing Transcriber's Notes, PG license blocks, "End of Project Gutenberg", and credits.
  const startTailIdx = Math.max(0, rawParagraphs.length - 40);
  let licenseCutIdx = -1;
  for (let i = rawParagraphs.length - 1; i >= startTailIdx; i--) {
    const trimmed = (rawParagraphs[i] ?? "").trim();
    const plain = stripInlineMarks(trimmed).replace(/\s+/g, " ").trim();
    if (!plain) continue;

    if (isLicenseStartLine(trimmed) || isEndOfGutenbergLine(trimmed)) {
      licenseCutIdx = i;
    }
  }
  if (licenseCutIdx >= 0) {
    const tailBlock = rawParagraphs
      .slice(licenseCutIdx)
      .map((p) => stripInlineMarks(p))
      .filter(Boolean)
      .join("\n\n");
    parseGutenbergFooterMetadata(tailBlock, info);
    for (let i = licenseCutIdx; i < rawParagraphs.length; i++) {
      if (rawParagraphs[i]?.trim()) {
        removed.add(i);
        info.removedSnippetsCount++;
      }
    }
  }

  // Now check immediately before the cut (or end of document) for Transcriber's Notes headings/blocks
  const effectiveEnd = licenseCutIdx >= 0 ? licenseCutIdx : rawParagraphs.length;
  const searchBackStart = Math.max(0, effectiveEnd - 150);
  let foundBackTranscriberIdx = -1;
  for (let i = effectiveEnd - 1; i >= searchBackStart; i--) {
    if (removed.has(i)) continue;
    const plain = stripInlineMarks((rawParagraphs[i] ?? "").trim())
      .replace(/\s+/g, " ")
      .trim();
    if (!plain) continue;
    if (TRANSCRIBER_HEADING_RE.test(plain)) {
      foundBackTranscriberIdx = i;
      break;
    }
    // Don't cross past a literary ending heading when searching backward for a transcriber heading
    if (/^(?:chapter\s+|appendix\b|glossary\b|epilogue\b|afterword\b|footnotes?\b)/i.test(plain)) {
      break;
    }
  }
  if (foundBackTranscriberIdx >= 0) {
    const noteText = rawParagraphs
      .slice(foundBackTranscriberIdx, effectiveEnd)
      .filter((_, offset) => !removed.has(foundBackTranscriberIdx + offset))
      .map((p) => stripInlineMarks(p).replace(/\s+/g, " ").trim())
      .filter(Boolean);
    // Double check the section actually looks like transcriber/digitization notes
    if (noteText.length > 0 && DIGITIZATION_NOTE_CUE_RE.test(noteText.join(" "))) {
      // Remove the redundant heading line from the body of the note if duplicated
      const bodyNote =
        noteText.length > 1 && TRANSCRIBER_HEADING_RE.test(noteText[0]!)
          ? noteText.slice(1).join("\n\n")
          : noteText.join("\n\n");
      pushUnique(info.transcriberNotes, bodyNote);
      for (let i = foundBackTranscriberIdx; i < effectiveEnd; i++) {
        if (rawParagraphs[i]?.trim() && !removed.has(i)) {
          removed.add(i);
          info.removedSnippetsCount++;
        }
      }
    }
  }

  // Strip any remaining trailing inline Transcriber's Note / Produced by / PG credit paragraphs
  for (let i = effectiveEnd - 1; i >= Math.max(0, effectiveEnd - 6); i--) {
    if (removed.has(i)) continue;
    const trimmed = (rawParagraphs[i] ?? "").trim();
    const plain = stripInlineMarks(trimmed).replace(/\s+/g, " ").trim();
    if (!plain) continue;

    if (TRANSCRIBER_INLINE_RE.test(plain) && DIGITIZATION_NOTE_CUE_RE.test(plain)) {
      pushUnique(info.transcriberNotes, plain);
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }
    if (isDigitizationCreditParagraph(trimmed, true)) {
      pushUnique(info.credits, plain);
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }
    if (isBareIllustrationPlaceholder(trimmed)) {
      removed.add(i);
      info.removedSnippetsCount++;
      continue;
    }
    break;
  }

  // Also strip bare [Illustration] placeholders anywhere in the document
  // while preserving captioned illustrations like [Illustration: The “Cold Lairs”].
  for (let i = 0; i < rawParagraphs.length; i++) {
    if (!removed.has(i) && isBareIllustrationPlaceholder((rawParagraphs[i] ?? "").trim())) {
      removed.add(i);
      info.removedSnippetsCount++;
    }
  }

  // Reassemble preserved paragraphs in exact original order
  const kept = rawParagraphs.filter((_, idx) => !removed.has(idx));
  const cleaned = kept
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (cleaned.length >= 200 || (originalTrimmed.length < 200 && cleaned.length > 0)) {
    return { text: cleaned, info };
  }
  return { text: originalTrimmed, info };
}

export function stripGutenbergBoilerplate(text: string): string {
  return extractAndCleanGutenbergText(text).text;
}

const NAMED: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  iexcl: "¡",
  iquest: "¿",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  ntilde: "ñ",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ntilde: "Ñ",
  agrave: "à",
  egrave: "è",
  ugrave: "ù",
  acirc: "â",
  ecirc: "ê",
  icirc: "î",
  ocirc: "ô",
  ucirc: "û",
  ccedil: "ç",
  Ccedil: "Ç",
  euml: "ë",
  iuml: "ï",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  szlig: "ß",
  Agrave: "À",
  Egrave: "È",
  oelig: "œ",
  OElig: "Œ",
  aelig: "æ",
  AElig: "Æ",
  middot: "·",
  deg: "°",
  copy: "©",
};

function findBalancedElementEnd(html: string, openTagEnd: number, tagName: string): number {
  const re = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, "gi");
  re.lastIndex = openTagEnd;
  let depth = 1;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    if (match[1] === "/") {
      depth--;
      if (depth === 0) {
        return match.index + match[0].length;
      }
    } else if (!match[0].endsWith("/>")) {
      depth++;
    }
  }
  return -1;
}

function stripBalancedTranscriberBlocks(html: string, info: BookSourceInfo): string {
  const openRe =
    /<(div|section)\b[^>]*class=["'][^"']*\b(?:tnote|tnotes|transnote|transnotes|transcribernote|transcribersnote|mynote)\b[^"']*["'][^>]*>/gi;
  let result = html;
  let match: RegExpExecArray | null;
  const removals: { start: number; end: number; text: string }[] = [];

  while ((match = openRe.exec(result)) !== null) {
    const tag = match[1]!;
    const openStart = match.index;
    const openEnd = openRe.lastIndex;
    const closeEnd = findBalancedElementEnd(result, openEnd, tag);
    if (closeEnd < 0) continue;
    const closeTagLen = tag.length + 3; // </div|section>
    const inner = result.slice(openEnd, closeEnd - closeTagLen);
    const noteText = stripInlineMarks(htmlToText(inner))
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (
      noteText &&
      (DIGITIZATION_NOTE_CUE_RE.test(noteText) ||
        /^(?:original\s+)?transcriber(?:'|’)?s?\s+notes?/i.test(noteText))
    ) {
      // Also swallow an immediately preceding Transcriber's Notes heading if present.
      const before = result.slice(Math.max(0, openStart - 220), openStart);
      const headingMatch =
        /<h[1-6][^>]*>\s*(?:original\s+)?transcriber(?:'|’|&#39;|&#8217;)?s?\s+notes?\s*:?\s*<\/h[1-6]>\s*$/i.exec(
          before,
        );
      const start = headingMatch ? openStart - headingMatch[0].length : openStart;
      removals.push({ start, end: closeEnd, text: noteText });
      openRe.lastIndex = closeEnd;
    }
  }

  // Apply removals from back to front so indices stay valid
  for (let i = removals.length - 1; i >= 0; i--) {
    const r = removals[i]!;
    pushUnique(info.transcriberNotes, r.text);
    info.removedSnippetsCount++;
    result = result.slice(0, r.start) + result.slice(r.end);
  }
  return result;
}

export function extractHtmlBoilerplateAndClean(
  rawHtml: string,
  bookId?: number,
): CleanedBookResult {
  const info = createEmptySourceInfo(bookId);
  let html = rawHtml.replace(/\r\n?/g, "\n");

  // 1. Extract & remove <header id="pg-header"> / <section class="...pg-boilerplate...">
  html = html.replace(
    /<header[^>]*(?:id=["']pg-header["']|class=["'][^"']*pg-boilerplate[^"']*["'])[^>]*>([\s\S]*?)<\/header>/gi,
    (_m, inner: string) => {
      parseGutenbergHeaderMetadata(htmlToText(inner), info);
      info.removedSnippetsCount++;
      return "";
    },
  );
  html = html.replace(
    /<section[^>]*class=["'][^"']*pg-boilerplate[^"']*["'][^>]*>([\s\S]*?)<\/section>/gi,
    (_m, inner: string) => {
      const plain = htmlToText(inner);
      if (/END OF|FULL LICENSE|Updated editions/i.test(plain)) {
        parseGutenbergFooterMetadata(plain, info);
      } else {
        parseGutenbergHeaderMetadata(plain, info);
      }
      info.removedSnippetsCount++;
      return "";
    },
  );

  // 2. Extract & remove <footer id="pg-footer"> (and Gutenberg's occasional typo class="pg-boilerplate pgheader" id="pg-footer")
  html = html.replace(
    /<footer[^>]*(?:id=["']pg-footer["']|class=["'][^"']*pg-boilerplate[^"']*["'])[^>]*>([\s\S]*?)<\/footer>/gi,
    (_m, inner: string) => {
      parseGutenbergFooterMetadata(htmlToText(inner), info);
      info.removedSnippetsCount++;
      return "";
    },
  );

  // 3. Extract & remove explicit Transcriber's Notes HTML containers using balanced tags.
  // Never target class="tn" or class="fn" — Gutenberg uses those for real literary footnotes.
  html = stripBalancedTranscriberBlocks(html, info);

  // 4. Remove inline-styled Transcriber's Notes boxes (e.g. The Prince #1232)
  html = html.replace(
    /<div[^>]*>\s*<div[^>]*>\s*<(?:b|strong)>\s*(?:original\s+)?transcriber(?:'|’|&#39;|&#8217;)?s?\s+notes?\s*:?\s*<\/(?:b|strong)>\s*<\/div>([\s\S]{0,1800}?)<\/div>/gi,
    (fullMatch, inner: string) => {
      const noteText = stripInlineMarks(htmlToText(inner))
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (noteText && DIGITIZATION_NOTE_CUE_RE.test(noteText)) {
        pushUnique(info.transcriberNotes, noteText);
        info.removedSnippetsCount++;
        return "";
      }
      return fullMatch;
    },
  );

  // 5. Remove PG "illustrated edition may be viewed at ebook #..." promo tables
  html = html.replace(/<table[^>]*>([\s\S]{0,900}?)<\/table>/gi, (fullMatch, inner: string) => {
    const plain = htmlToText(inner).replace(/\s+/g, " ").trim();
    if (
      /^there is an illustrated edition of this title[\s\S]{0,200}(?:ebook|gutenberg|#\d+)/i.test(
        plain,
      )
    ) {
      pushUnique(info.editionNotes, plain);
      info.removedSnippetsCount++;
      return "";
    }
    return fullMatch;
  });

  // 5b. Remove explicit <p class="pg"> Project Gutenberg / PGDP credit blocks
  html = html.replace(
    /<p[^>]*class=["'][^"']*\bpg\b[^"']*["'][^>]*>([\s\S]{0,900}?)<\/p>/gi,
    (fullMatch, inner: string) => {
      const plain = htmlToText(inner).replace(/\s+/g, " ").trim();
      if (
        plain &&
        /\b(?:project gutenberg|distributed proofreading|pgdp\.net|e-?text\s+(?:prepared|produced|transcribed)|produced by|credits\s*:)\b/i.test(
          plain,
        )
      ) {
        pushUnique(info.credits, plain);
        info.removedSnippetsCount++;
        return "";
      }
      return fullMatch;
    },
  );

  // 6. Convert remaining literary HTML to text and run the unified text cleaner
  const converted = htmlToText(html);
  const cleaned = extractAndCleanGutenbergText(converted, { format: "text", bookId });

  // Merge HTML-extracted info with any text-level extracted info
  if (cleaned.info.ebookId && !info.ebookId) info.ebookId = cleaned.info.ebookId;
  if (cleaned.info.title && !info.title) info.title = cleaned.info.title;
  if (cleaned.info.author && !info.author) info.author = cleaned.info.author;
  if (cleaned.info.translator && !info.translator) info.translator = cleaned.info.translator;
  if (cleaned.info.releaseDate && !info.releaseDate) info.releaseDate = cleaned.info.releaseDate;
  if (cleaned.info.updatedDate && !info.updatedDate) info.updatedDate = cleaned.info.updatedDate;
  if (cleaned.info.language && !info.language) info.language = cleaned.info.language;
  if (cleaned.info.isbn && !info.isbn) info.isbn = cleaned.info.isbn;
  if (cleaned.info.sourceUrl && !info.sourceUrl) info.sourceUrl = cleaned.info.sourceUrl;
  if (cleaned.info.otherFormatsUrl && !info.otherFormatsUrl)
    info.otherFormatsUrl = cleaned.info.otherFormatsUrl;
  for (const c of cleaned.info.credits) pushUnique(info.credits, c);
  for (const n of cleaned.info.transcriberNotes) pushUnique(info.transcriberNotes, n);
  for (const e of cleaned.info.editionNotes) pushUnique(info.editionNotes, e);
  info.removedSnippetsCount += cleaned.info.removedSnippetsCount;
  if (!info.licenseNotice && cleaned.info.licenseNotice) {
    info.licenseNotice = cleaned.info.licenseNotice;
  }
  if (info.licenseSummary === DEFAULT_LICENSE_SUMMARY && cleaned.info.licenseSummary) {
    info.licenseSummary = cleaned.info.licenseSummary;
  }

  return { text: cleaned.text, info };
}

export function htmlToText(html: string) {
  return html
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, "")
    .replace(
      /<(?:section|header|footer)[^>]*class="[^"]*pg-boilerplate[^"]*"[^>]*>[\s\S]*?<\/(?:section|header|footer)>/gi,
      "",
    )
    .replace(/<span[^>]*class="[^"]*pagenum[^"]*"[^>]*>[\s\S]*?<\/span>/gi, "")
    .replace(/<(i|em|cite)(\s[^>]*)?>/gi, EM_OPEN)
    .replace(/<\/(i|em|cite)>/gi, EM_CLOSE)
    .replace(/<h[1-4][^>]*>/gi, `\n\n${HEADING_MARK}`)
    .replace(/<\/t[dh]>/gi, " ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|table)>/gi, "\n\n")
    .replace(/<br\s*\/?>[ \t]*\n?/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const cp = parseInt(h, 16);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, n) => {
      const cp = Number(n);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n] ?? m)
    .replace(new RegExp(`${HEADING_MARK}([^\\n]*)\\n(?!\\n)`, "g"), `${HEADING_MARK}$1 `)
    .replace(new RegExp(`${HEADING_MARK}[ \\t]+`, "g"), HEADING_MARK)
    .replace(new RegExp(`${HEADING_MARK}\\s*\\n\\n`, "g"), "\n\n")
    .replace(/\n(?:[ \t\u00a0]*\n)+/g, "\n\n");
}

const pick = (re: RegExp, s: string) => re.exec(s)?.[1]?.trim();

export function parseGutenbergRdf(id: number, rdf: string): GutenbergMeta {
  const formats: Formats = {};
  for (const block of rdf.split("<pgterms:file ").slice(1)) {
    const url = pick(/rdf:about="([^"]+)"/, block);
    const type = pick(/<rdf:value[^>]*>([^<]+)<\/rdf:value>/, block);
    if (url && type && !formats[type]) formats[type] = url;
  }

  const extractAgentsInTag = (
    tagName: string,
    role: "author" | "illustrator" | "translator" | "editor" | "adapter" | "contributor",
  ) => {
    const escapedTag = tagName.replace(":", "\\:");
    const blocks = [...rdf.matchAll(new RegExp(`<${escapedTag}[\\s\\S]*?</${escapedTag}>`, "g"))];
    return blocks
      .map((b) => {
        const agent = b[0].match(/<pgterms:agent[\s\S]*?<\/pgterms:agent>/)?.[0];
        if (!agent) return null;
        return {
          name: pick(/<pgterms:name>([^<]+)</, agent) ?? "Unknown",
          birth_year: Number(pick(/<pgterms:birthdate[^>]*>(-?\d+)</, agent)) || null,
          death_year: Number(pick(/<pgterms:deathdate[^>]*>(-?\d+)</, agent)) || null,
          role,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  };

  const creators = extractAgentsInTag("dcterms:creator", "author");
  const illustrators = extractAgentsInTag("marcrel:ill", "illustrator");
  const translators = extractAgentsInTag("marcrel:trl", "translator");
  const editors = extractAgentsInTag("marcrel:edt", "editor");
  const adapters = extractAgentsInTag("marcrel:adp", "adapter");
  const others = extractAgentsInTag("marcrel:ctb", "contributor");
  const structured = [
    ...creators,
    ...illustrators,
    ...translators,
    ...editors,
    ...adapters,
    ...others,
  ];

  // Fallback for RDF snippets lacking explicit creator/marcrel wrappers
  const fallbackAgents =
    structured.length > 0
      ? structured
      : [...rdf.matchAll(/<pgterms:agent[\s\S]*?<\/pgterms:agent>/g)].map((m) => ({
          name: pick(/<pgterms:name>([^<]+)</, m[0]) ?? "Unknown",
          birth_year: Number(pick(/<pgterms:birthdate[^>]*>(-?\d+)</, m[0])) || null,
          death_year: Number(pick(/<pgterms:deathdate[^>]*>(-?\d+)</, m[0])) || null,
          role: "author" as const,
        }));

  const primaryAuthors = fallbackAuthorsOnly(fallbackAgents);
  const values = (tag: string) =>
    [...rdf.matchAll(new RegExp(`<${tag}>[\\s\\S]*?<rdf:value[^>]*>([^<]+)</rdf:value>`, "g"))].map(
      (m) => m[1]!.trim(),
    );
  return {
    id,
    title: (pick(/<dcterms:title>([\s\S]*?)<\/dcterms:title>/, rdf) ?? "Untitled").replace(
      /\s+/g,
      " ",
    ),
    authors: primaryAuthors.map(({ name, birth_year, death_year }) => ({
      name,
      birth_year,
      death_year,
    })),
    contributors: fallbackAgents,
    subjects: values("dcterms:subject").filter((s) => !/^[A-Z]{1,3}$/.test(s)),
    bookshelves: values("pgterms:bookshelf"),
    languages: values("dcterms:language"),
    copyright: /<dcterms:rights>Public domain/i.test(rdf) ? false : null,
    media_type: "Text",
    formats,
    download_count: Number(pick(/<pgterms:downloads[^>]*>(\d+)</, rdf)) || 0,
  };
}

function fallbackAuthorsOnly<
  T extends {
    role: "author" | "illustrator" | "translator" | "editor" | "adapter" | "contributor";
  },
>(agents: T[]): T[] {
  const primary = agents.filter((a) => a.role === "author");
  if (primary.length > 0) return primary;
  const nonIll = agents.filter((a) => a.role !== "illustrator");
  return nonIll.length > 0 ? nonIll : agents;
}

async function fetchRdf(id: number): Promise<GutenbergMeta | null> {
  const res = await fetch(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.rdf`, {
    headers: UA,
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const meta = parseGutenbergRdf(id, await res.text());
  return Object.keys(meta.formats).length ? meta : null;
}

const bookTextCache = new Map<
  number,
  { text: string; format: "html" | "text"; source: string; info: BookSourceInfo }
>();

async function fallbackFormatsFor(id: number): Promise<Formats> {
  const directCanon: Formats = {
    "text/html": `https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.html`,
    "text/plain; charset=utf-8": `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
  };

  try {
    const rdfMeta = await fetchRdf(id);
    if (rdfMeta?.formats && Object.keys(rdfMeta.formats).length) {
      return { ...directCanon, ...rdfMeta.formats };
    }
  } catch {
    /* RDF fetch optional */
  }

  try {
    const res = await fetch(`https://gutendex.com/books/${id}/`, {
      signal: AbortSignal.timeout(2500),
      headers: UA,
    });
    if (res.ok) {
      const meta = (await res.json()) as { formats?: Formats };
      if (meta.formats && Object.keys(meta.formats).length) {
        return { ...directCanon, ...meta.formats };
      }
    }
  } catch {
    /* Gutendex slow or down */
  }

  return directCanon;
}

export function readableCandidates(formats: Formats): { kind: "html" | "text"; url: string }[] {
  const entries = Object.entries(formats).filter(([, u]) => {
    try {
      return !u.endsWith(".zip") && new URL(u).hostname.endsWith("gutenberg.org");
    } catch {
      return false;
    }
  });
  const html = entries
    .filter(([k]) => k.startsWith("text/html"))
    .map(([, url]) => ({ kind: "html" as const, url }));
  const text = entries
    .filter(([k]) => k.startsWith("text/plain"))
    .sort(([a], [b]) => Number(b.includes("utf-8")) - Number(a.includes("utf-8")))
    .map(([, url]) => ({ kind: "text" as const, url }));
  return [...html, ...text];
}

export async function loadGutenbergMeta(bookId: number): Promise<GutenbergMeta | null> {
  try {
    return await fetchRdf(bookId);
  } catch {
    return null;
  }
}

export async function loadBookText(bookId: number) {
  const cached = bookTextCache.get(bookId);
  if (cached) {
    return {
      ok: true as const,
      text: cached.text,
      format: cached.format,
      source: cached.source,
      info: cached.info,
    };
  }

  const candidates: { kind: "html" | "text"; url: string }[] = [
    { kind: "html", url: `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}-images.html` },
    { kind: "html", url: `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.html` },
    { kind: "text", url: `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.txt` },
  ];

  const tried = new Set<string>();
  const failures: string[] = [];

  const tryCandidate = async (c: { kind: "html" | "text"; url: string }) => {
    if (tried.has(c.url)) return null;
    tried.add(c.url);
    try {
      const res = await fetch(c.url, { headers: UA, signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        failures.push(`${c.kind} ${res.status}`);
        return null;
      }
      let raw = await res.text();
      raw = raw.replace(/\r\n?/g, "\n");
      if (raw.length > MAX_CHARS * 1.5) raw = raw.slice(0, MAX_CHARS * 1.5);
      const cleaned =
        c.kind === "html"
          ? extractHtmlBoilerplateAndClean(raw, bookId)
          : extractAndCleanGutenbergText(raw, { format: "text", bookId });
      let text = cleaned.text;
      if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS);
      if (text.length < 200) {
        failures.push(`${c.kind} empty`);
        return null;
      }
      bookTextCache.set(bookId, {
        text,
        format: c.kind,
        source: c.url,
        info: cleaned.info,
      });
      if (bookTextCache.size > 120) {
        const oldest = bookTextCache.keys().next().value;
        if (oldest !== undefined) bookTextCache.delete(oldest);
      }
      return {
        ok: true as const,
        text,
        format: c.kind,
        source: c.url,
        info: cleaned.info,
      };
    } catch (e) {
      failures.push(`${c.kind} ${(e as Error).name}`);
      return null;
    }
  };

  for (const c of candidates) {
    const result = await tryCandidate(c);
    if (result) return result;
  }

  const formats = await fallbackFormatsFor(bookId);
  for (const c of readableCandidates(formats)) {
    const result = await tryCandidate(c);
    if (result) return result;
  }

  console.error("book text unavailable", bookId, failures);
  return {
    ok: false as const,
    kind: "file" as const,
    error:
      "The ebook file is unavailable right now. We tried every format the library lists — please try again later.",
  };
}
