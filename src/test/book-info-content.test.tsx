import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BookInfoContent } from "@/components/BookInfoContent";
import type { GBook } from "@/lib/gutendex";
import type { BookSourceInfo } from "@/lib/book-text-loader";

describe("BookInfoContent", () => {
  it("renders authors and contributors in compact mode without crashing", () => {
    const book: GBook = {
      id: 11,
      title: "Alice's Adventures in Wonderland",
      authors: [{ name: "Carroll, Lewis" }],
      translators: [{ name: "Doe, Jane" }],
      subjects: ["Fantasy fiction"],
      bookshelves: [],
      languages: ["en"],
      copyright: false,
      media_type: "Text",
      formats: {},
      download_count: 1000,
    };
    const partialSourceInfo = {
      ebookId: 11,
      sourceUrl: "https://www.gutenberg.org/ebooks/11",
      licenseUrl: "https://www.gutenberg.org/policy/license.html",
    } as unknown as BookSourceInfo;

    render(<BookInfoContent book={book} bookId={11} sourceInfo={partialSourceInfo} compact />);

    expect(screen.getByText("Lewis Carroll")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("Project Gutenberg License")).toBeInTheDocument();
  });
});
