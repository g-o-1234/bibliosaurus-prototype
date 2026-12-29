import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildBookIndex,
  buildExcerpt,
  getOrBuildBookIndex,
  retrieveBookPassages,
  tokenizeForSearch,
} from "@/lib/book-retrieval";
import { extractAndCleanGutenbergText } from "@/lib/book-text-loader";

function loadDemoBook(bookId: number): string {
  const filePath = resolve(process.cwd(), "src/assets/demo-books", `${bookId}.txt`);
  const raw = readFileSync(filePath, "utf8").replace(/\r\n?/g, "\n");
  return extractAndCleanGutenbergText(raw, { format: "text", bookId }).text;
}

describe("book-retrieval", () => {
  it("indexes and retrieves relevant passages across multiple bundled books within budget", () => {
    const cases = [
      {
        id: 11,
        query: "Why does Alice follow the White Rabbit wearing a waistcoat?",
        expectedTerms: /rabbit|waistcoat/i,
      },
      {
        id: 16,
        query: "What happens when Peter Pan loses his shadow in the nursery?",
        expectedTerms: /shadow|peter|wendy/i,
      },
      {
        id: 55,
        query: "How does Dorothy get swept away by the cyclone with Toto?",
        expectedTerms: /cyclone|dorothy|toto/i,
      },
      {
        id: 113,
        query: "Who shows Mary Lennox the hidden key to the secret garden?",
        expectedTerms: /robin|key|garden|mary/i,
      },
      {
        id: 120,
        query: "Who is Long John Silver and what kind of pet does he have?",
        expectedTerms: /silver|parrot|flint|captain/i,
      },
      {
        id: 236,
        query: "How do the wolves in the Seeonee pack take in Mowgli?",
        expectedTerms: /mowgli|wolv|pack|shere/i,
      },
    ];

    for (const c of cases) {
      const text = loadDemoBook(c.id);
      const index = getOrBuildBookIndex(c.id, text);
      expect(index.chunks.length).toBeGreaterThan(20);
      if (c.id !== 236) {
        expect(index.chapters.length).toBeGreaterThan(0);
      }

      const res = retrieveBookPassages(index, c.query, { maxTotalChars: 4500 });
      expect(res.passages.length).toBeGreaterThan(0);
      expect(res.passages.length).toBeLessThanOrEqual(5);
      expect(res.hasStrongTextMatch).toBe(true);

      const combined = res.passages.map((p) => p.chunk.text).join("\n");
      expect(combined).toMatch(c.expectedTerms);

      // Strictly bounded: never sends the whole book
      expect(combined.length).toBeLessThan(text.length * 0.25);
      expect(combined.length).toBeLessThanOrEqual(5400);
    }
  });

  it("matches exact quoted phrases and builds targeted verbatim excerpts", () => {
    const aliceText = loadDemoBook(11);
    const index = buildBookIndex(11, aliceText);
    const res = retrieveBookPassages(index, 'What does "curiouser and curiouser" mean here?');

    expect(res.passages.length).toBeGreaterThan(0);
    expect(res.passages[0]?.matchKind).toBe("exact_quote");
    expect(res.passages[0]?.chunk.text.toLowerCase()).toContain("curiouser and curiouser");

    const excerpt = buildExcerpt(
      res.passages[0]!.chunk.text,
      'What does "curiouser and curiouser" mean here?',
      180,
    );
    expect(excerpt.length).toBeLessThanOrEqual(185);
    expect(excerpt.toLowerCase()).toContain("curiouser");
  });

  it("targets explicit chapter and page numbers and flags missing references honestly", () => {
    const ozText = loadDemoBook(55);
    const index = buildBookIndex(55, ozText);

    const chRes = retrieveBookPassages(index, "What happens in Chapter 1?");
    expect(chRes.missingReferenceNote).toBeUndefined();
    expect(chRes.passages.some((p) => p.matchKind === "chapter_ref")).toBe(true);

    const missingCh = retrieveBookPassages(index, "Explain what happens in Chapter 99.");
    expect(missingCh.missingReferenceNote).toMatch(/99/);

    const pageRes = retrieveBookPassages(index, "Summarize page 5.", { maxTotalChars: 4500 });
    expect(pageRes.missingReferenceNote).toBeUndefined();
    expect(pageRes.passages.some((p) => p.chunk.pageNumber === 5)).toBe(true);

    const missingPage = retrieveBookPassages(index, "What happens on page 9999?");
    expect(missingPage.missingReferenceNote).toMatch(/9999/);
  });

  it("anchors current reading page and supports pronoun follow-ups", () => {
    const peterText = loadDemoBook(16);
    const index = buildBookIndex(16, peterText);

    const currentRes = retrieveBookPassages(index, "What is happening on this page?", {
      currentPageNumber: 4,
    });
    expect(currentRes.passages.some((p) => p.source === "current_page")).toBe(true);

    const followUp = retrieveBookPassages(index, "Why did he fly back there?", {
      followUpContext: "Tell me about Peter Pan losing his shadow at the nursery window.",
    });
    expect(followUp.passages.length).toBeGreaterThan(0);
    expect(followUp.passages.map((p) => p.chunk.text).join(" ")).toMatch(/shadow|window|nursery/i);
  });

  it("tokenizes CJK queries with unigrams and bigrams", () => {
    const tokens = tokenizeForSearch("小红帽和大灰狼");
    expect(tokens.length).toBeGreaterThan(3);
    expect(tokens).toContain("小红");
    expect(tokens).toContain("大灰");
  });
});
