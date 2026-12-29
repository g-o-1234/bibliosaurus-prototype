import { describe, expect, it } from "vitest";
import {
  extractAndCleanGutenbergText,
  extractHtmlBoilerplateAndClean,
  stripGutenbergBoilerplate,
} from "../lib/book-text-loader";
import { demoBookTexts } from "../lib/demo-books";

describe("Project Gutenberg text cleaning and attribution extraction", () => {
  it("extracts HTML pg-header, pg-footer, credits, dates, ISBN, and full legal notice", () => {
    const html = `
      <!doctype html>
      <html>
      <head><title>Sample Book</title></head>
      <body>
        <header class="pg-boilerplate pgheader" id="pg-header">
          <div class="pg-header-text">
            This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.
          </div>
          <p>Title: Sample Classic</p>
          <p>Author: Jane Example</p>
          <p>Translator: John Translator</p>
          <p>Release date: June 1, 1998 [eBook #99999]</p>
          <p>Most recently updated: September 29, 2026</p>
          <p>Language: English</p>
          <p>ISBN: 978-0-123456-78-9</p>
          <p>Credits: Alice Proofreader, Bob Scanner, and the Online Distributed Proofreading Team at https://www.pgdp.net</p>
        </header>
        <h1>PREFACE</h1>
        <p>This preface is original literary commentary written by the author and must remain completely intact for students reading the book.</p>
        <h2>CHAPTER I</h2>
        <p>The curious silence was produced by the entrance of servants carrying lanterns through the hallway toward the library door.</p>
        <footer class="pg-boilerplate pgheader" id="pg-footer">
          <p>*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE CLASSIC ***</p>
          <p>Updated editions will replace the previous one—the old editions will be renamed.</p>
          <p>Creating the works from print editions not protected by U.S. copyright law means that no one owns a United States copyright in these works, so the Foundation may distribute copies under a trademark license.</p>
          <p>START: FULL LICENSE</p>
          <p>THE FULL PROJECT GUTENBERG LICENSE</p>
        </footer>
      </body>
      </html>
    `;

    const result = extractHtmlBoilerplateAndClean(html, 99999);

    expect(result.text).toContain("PREFACE");
    expect(result.text).toContain("original literary commentary written by the author");
    expect(result.text).toContain("produced by the entrance of servants");
    expect(result.text).not.toMatch(/pg-header|pg-footer|pg-boilerplate/i);
    expect(result.text).not.toMatch(/Distributed Proofreading Team/i);
    expect(result.text).not.toMatch(/END OF THE PROJECT GUTENBERG/i);
    expect(result.text).not.toMatch(/START: FULL LICENSE/i);

    expect(result.info.ebookId).toBe(99999);
    expect(result.info.title).toBe("Sample Classic");
    expect(result.info.author).toBe("Jane Example");
    expect(result.info.translator).toBe("John Translator");
    expect(result.info.releaseDate).toBe("June 1, 1998");
    expect(result.info.updatedDate).toBe("September 29, 2026");
    expect(result.info.isbn).toBe("978-0-123456-78-9");
    expect(result.info.credits[0]).toContain("Alice Proofreader");
    expect(result.info.licenseNotice).toContain("anyone anywhere");
    expect(result.info.licenseNotice).toContain("THE FULL PROJECT GUTENBERG LICENSE");
    expect(result.info.licenseSummary).toContain("not protected by U.S. copyright law");
  });

  it("removes nested Transcriber's Notes HTML blocks while keeping ETYMOLOGY and EXTRACTS", () => {
    const html = `
      <div class="mynote">
        <div><b>Original Transcriber’s Notes:</b></div>
        <p>This text is a combination of etexts, one from the ERIS project at Virginia Tech and one from Project Gutenberg’s archives.</p>
      </div>
      <h2>ETYMOLOGY.</h2>
      <p>(Supplied by a Late Consumptive Usher to a Grammar School.)</p>
      <h2>EXTRACTS.</h2>
      <p>And God created great whales, and every living creature that moveth in the waters, preserved verbatim from the original edition.</p>
    `;

    const result = extractHtmlBoilerplateAndClean(html, 2701);

    expect(result.text).not.toMatch(/Original Transcriber/i);
    expect(result.text).not.toMatch(/ERIS project/i);
    expect(result.text).toContain("ETYMOLOGY.");
    expect(result.text).toContain("EXTRACTS.");
    expect(result.text).toContain("And God created great whales");
    expect(result.info.transcriberNotes.length).toBe(1);
    expect(result.info.transcriberNotes[0]).toContain("Virginia Tech");
  });

  it("removes trailing div.tnote and inline-styled Transcriber's Notes boxes", () => {
    const htmlWithTnote = `
      <h2>CHAPTER I</h2>
      <p>The novel ends here with a warm hearth, bright laughter, and every promise kept between sisters across the passing seasons.</p>
      <h2>Transcriber's Notes</h2>
      <div class="tnote">
        <p>Project Gutenberg has two versions of this title. Typographical errors were silently corrected against the archive.org scan.</p>
      </div>
    `;
    const r1 = extractHtmlBoilerplateAndClean(htmlWithTnote, 37106);
    expect(r1.text).toContain("The novel ends here");
    expect(r1.text).not.toMatch(/Transcriber's Notes/i);
    expect(r1.text).not.toMatch(/archive\.org/i);
    expect(r1.info.transcriberNotes[0]).toContain("Typographical errors");

    const htmlInlineBox = `
      <h2>CHAPTER I</h2>
      <p>A prince ought to have no other aim or thought, nor select anything else for his study, than war and its rules and discipline.</p>
      <div style="border:1px solid #000">
        <div><b>Transcriber’s Notes</b></div>
        <p>New original cover art included with this eBook is granted to the public domain.</p>
      </div>
    `;
    const r2 = extractHtmlBoilerplateAndClean(htmlInlineBox, 1232);
    expect(r2.text).toContain("A prince ought to have no other aim");
    expect(r2.text).not.toMatch(/cover art/i);
    expect(r2.info.transcriberNotes[0]).toContain("public domain");
  });

  it("preserves literary footnotes inside class='tn' and class='fn' containers", () => {
    const html = `
      <p class="pg">E-text prepared by Juliet Sutherland, Turgut Dincer,<br>
      and the Project Gutenberg Online Distributed Proofreading Team<br>
      (http://www.pgdp.net)</p>
      <h1>LA CHANSON DE ROLAND</h1>
      <p>Charles the King, our great Emperor, full seven years hath tarried in Spain, conquering the highlands down to the sea.</p>
      <div class="tn"><p>1 Molted: Having cast the old feathers; applied here to falcons of great age and strength.</p></div>
      <div class="fn"><p>2 Pallies: Silk robes of rich embroidery worn by noblemen at the royal court.</p></div>
    `;

    const result = extractHtmlBoilerplateAndClean(html, 23819);

    expect(result.text).not.toMatch(/E-text prepared by/i);
    expect(result.text).not.toMatch(/Distributed Proofreading Team/i);
    expect(result.text).not.toMatch(/pgdp\.net/i);
    expect(result.text).toContain("LA CHANSON DE ROLAND");
    expect(result.text).toContain("1 Molted: Having cast the old feathers");
    expect(result.text).toContain("2 Pallies: Silk robes");
    expect(result.info.credits.length).toBe(1);
    expect(result.info.credits[0]).toContain("Juliet Sutherland");
  });

  it("removes PG illustrated-edition promo tables and bracketed etext notes", () => {
    const html = `
      <table><tr><td>THERE IS AN ILLUSTRATED EDITION OF THIS TITLE WHICH MAY VIEWED AT EBOOK [ #48320 ]</td></tr></table>
      <p>[Note: 'Black Beauty' was originally published in 1877. This etext was transcribed from an American edition of 1911 with minor typo fixes.]</p>
      <h2>CHAPTER I. My Early Home</h2>
      <p>The first place that I can well remember was a large pleasant meadow with a pond of clear water in it and shady trees overhanging the bank. At the top of the meadow was a grove of fir trees, and at the bottom a running brook overhung by a steep bank.</p>
    `;

    const result = extractHtmlBoilerplateAndClean(html, 1661);
    expect(result.text).not.toMatch(/EBOOK \[ #48320 \]/i);
    expect(result.text).not.toMatch(/etext was transcribed/i);
    expect(result.text).toContain("My Early Home");
    expect(result.text).toContain("large pleasant meadow");
    expect(result.info.editionNotes.some((n) => n.includes("#48320"))).toBe(true);
    expect(result.info.transcriberNotes.some((n) => n.includes("American edition"))).toBe(true);
  });

  it("handles short books whose ~19KB Gutenberg license footer exceeds 30% of the file", () => {
    const shortStory =
      "CHAPTER I\n\nOnce upon a time a tiny sparrow discovered a warm chimney on a snowy morning and sang so brightly that every child in the village opened a window to listen. ".repeat(
        8,
      );
    const hugeLicense =
      "*** END OF THE PROJECT GUTENBERG EBOOK TINY SPARROW ***\n\n" +
      "START: FULL LICENSE\n" +
      "THE FULL PROJECT GUTENBERG LICENSE. ".repeat(550);
    const raw =
      "Title: Tiny Sparrow\nCredits: Test Volunteer\n*** START OF THE PROJECT GUTENBERG EBOOK TINY SPARROW ***\n\n" +
      shortStory +
      "\n\n" +
      hugeLicense;

    const result = extractAndCleanGutenbergText(raw, { format: "text", bookId: 55555 });

    expect(result.text).toContain("Once upon a time a tiny sparrow");
    expect(result.text).not.toMatch(/END OF THE PROJECT GUTENBERG/i);
    expect(result.text).not.toMatch(/FULL PROJECT GUTENBERG LICENSE/i);
    expect(result.info.licenseNotice).toContain("FULL PROJECT GUTENBERG LICENSE");
    expect(result.info.credits).toContain("Test Volunteer");
  });

  it("strips transcriber notes appearing after a long Table of Contents and preserves historical front matter, appendices, and long trailing notes", () => {
    const longToc = Array.from({ length: 120 }, (_, i) => `Chapter ${i + 1}. Section`).join("\n\n");
    const trailingNotes = [
      "Transcriber's Notes:",
      "Typographical errors corrected during proofreading against the Internet Archive scan.",
      ...Array.from(
        { length: 45 },
        (_, i) => `- Page ${i + 10}: minor typo corrected in digital edition.`,
      ),
    ].join("\n\n");

    const raw = `
Title: Epic Classic
*** START OF THE PROJECT GUTENBERG EBOOK EPIC CLASSIC ***

CONTENTS

${longToc}

Original Transcriber’s Notes:

This text is a combination of etexts from Project Gutenberg and the ERIS project at Virginia Tech.

PRÓLOGO

Desocupado lector: sin juramento me podrás creer que quisiera que este libro fuera el más hermoso.

Testimonio de las erratas

Este libro corresponde con su original en la edición histórica de Madrid, preservada íntegramente para el lector.

CHAPTER I

Our journey begins in the quiet harbor as morning mist rises above the masts and lanterns flicker along the stone quay.

APPENDIX A

Historical chronology of voyages and maps referenced throughout the narrative chapters.

${trailingNotes}

*** END OF THE PROJECT GUTENBERG EBOOK EPIC CLASSIC ***
Updated editions will replace the previous one.
`;

    const result = extractAndCleanGutenbergText(raw, { format: "text", bookId: 12345 });

    expect(result.text).not.toMatch(/Original Transcriber/i);
    expect(result.text).not.toMatch(/Internet Archive scan/i);
    expect(result.text).not.toMatch(/minor typo corrected in digital edition/i);
    expect(result.text).toContain("PRÓLOGO");
    expect(result.text).toContain("Testimonio de las erratas");
    expect(result.text).toContain("APPENDIX A");
    expect(result.info.transcriberNotes.length).toBe(2);
    expect(stripGutenbergBoilerplate(raw)).toBe(result.text);
  });

  it("cleans bundled demo books while preserving dedications, introductions, poems, and captioned illustrations", () => {
    const alice = extractAndCleanGutenbergText(demoBookTexts[11]!, { format: "text", bookId: 11 });
    expect(alice.text).not.toMatch(/MILLENNIUM FULCRUM/i);
    expect(alice.text).not.toMatch(/^\s*\[Illustration\]\s*$/im);
    expect(alice.text).toContain("Down the Rabbit-Hole");
    expect(alice.info.editionNotes.some((n) => /MILLENNIUM FULCRUM/i.test(n))).toBe(true);

    const peter = extractAndCleanGutenbergText(demoBookTexts[16]!, { format: "text", bookId: 16 });
    expect(peter.text).not.toMatch(/Duncan Research/i);
    expect(peter.text).not.toMatch(/Millennium Fulcrum/i);
    expect(peter.text).toContain("PETER BREAKS THROUGH");
    expect(peter.info.credits).toContain("Duncan Research");

    const oz = extractAndCleanGutenbergText(demoBookTexts[55]!, { format: "text", bookId: 55 });
    expect(oz.text).not.toMatch(/^\s*\[Illustration\]\s*$/im);
    expect(oz.text).toContain("Introduction");
    expect(oz.text).toContain("The Cyclone");

    const treasure = extractAndCleanGutenbergText(demoBookTexts[120]!, {
      format: "text",
      bookId: 120,
    });
    expect(treasure.text).toContain("To S.L.O.");
    expect(treasure.text).toContain("HESITATING PURCHASER");
    expect(treasure.text).toContain("The Old Sea-dog");

    const jungle = extractAndCleanGutenbergText(demoBookTexts[236]!, {
      format: "text",
      bookId: 236,
    });
    expect(jungle.text).toContain("Mowgli’s Brothers");
    expect(jungle.text).toMatch(/\[Illustration:[^\]]+\]/i);
  });
});
