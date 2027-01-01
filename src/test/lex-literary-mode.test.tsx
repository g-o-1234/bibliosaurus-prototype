import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LexCompanion } from "@/components/LexCompanion";
import {
  buildLiteraryStarterPrompt,
  LEX_LITERARY_LENSES,
  LEX_LITERARY_LENS_IDS,
} from "@/lib/lex-chat";
import { buildLiteraryExplorationLines, planLexTutoring } from "@/lib/lex-pedagogy";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("Lex optional Literary Exploration mode", () => {
  it("defines all 7 literary exploration lenses and builds contextual starter prompts", () => {
    expect(LEX_LITERARY_LENS_IDS).toEqual([
      "character",
      "theme",
      "conflict",
      "figurative",
      "purpose",
      "perspective",
      "context",
    ]);
    expect(LEX_LITERARY_LENSES).toHaveLength(7);

    const prompt = buildLiteraryStarterPrompt("figurative", "Chapter I", 3);
    expect(prompt).toContain("Chapter I");
    expect(prompt).toContain("page 3");
  });

  it("instructs Lex to separate evidence from interpretation, guide first, and preserve spoilers", () => {
    for (const lens of LEX_LITERARY_LENS_IDS) {
      const lines = buildLiteraryExplorationLines(lens).join("\n");
      expect(lines).toMatch(/evidence/i);
      expect(lines).toMatch(/interpretation/i);
      expect(lines).toMatch(/spoiler/i);
      expect(lines).toMatch(/open-ended question|before giving a full explanation/i);
    }

    const plan = planLexTutoring("What does this door represent?", [], {
      literaryMode: true,
      literaryLens: "theme",
    });
    expect(plan.turnGuidance).toMatch(/Literary Exploration mode is ON/i);
    expect(plan.turnGuidance).toMatch(/Themes and symbolism/i);
    expect(plan.turnGuidance).toMatch(/evidence/i);
  });

  it("is OFF by default in LexCompanion, lets students pick a lens and prompt, and sends literaryMode to /api/lex-chat", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          reply:
            "Look at the locked doors on page 5 — what might they hint about Alice's feelings?",
          model: "gemini-3.5-flash-lite",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    render(
      <LexCompanion
        bookId={11}
        bookTitle="Alice's Adventures in Wonderland"
        chapterTitle="CHAPTER I. Down the Rabbit-Hole"
        pageNumber={5}
        totalPages={42}
        open
        onOpenChange={vi.fn()}
      />,
    );

    // Optional mode starts OFF (lens bar hidden)
    const exploreBtn = screen.getByRole("button", { name: "Enable Literary Exploration mode" });
    expect(exploreBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByRole("region", { name: "Literary Exploration topics" }),
    ).not.toBeInTheDocument();

    // Toggle Literary Exploration mode ON
    fireEvent.click(exploreBtn);
    expect(screen.getByRole("region", { name: "Literary Exploration topics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Characters" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Themes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Conflict" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Purpose" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Perspective" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Context" })).toBeInTheDocument();

    // Picking a lens + "Use prompt" populates composer without sending an unsolicited API call
    fireEvent.click(screen.getByRole("button", { name: "Themes" }));
    fireEvent.click(screen.getByRole("button", { name: "Use prompt" }));
    const input = screen.getByLabelText("Message Lex") as HTMLTextAreaElement;
    expect(input.value).toContain("theme or symbol");
    expect(input.value).toContain("page 5");
    expect(fetchMock).not.toHaveBeenCalled();

    // Sending transmits literaryMode, literaryLens, and preserves spoiler protection
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sentBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(sentBody.context.literaryMode).toBe(true);
    expect(sentBody.context.literaryLens).toBe("theme");
    expect(sentBody.context.allowSpoilers).toBe(false);
    expect(sentBody.context.pageNumber).toBe(5);

    expect(await screen.findByText(/Look at the locked doors on page 5/)).toBeInTheDocument();
  });
});
