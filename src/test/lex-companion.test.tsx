import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LexCompanion } from "@/components/LexCompanion";
import { buildLexGreeting } from "@/lib/lex-chat";

function Harness({
  initialOpen = false,
  hiddenByOverlay = false,
}: {
  initialOpen?: boolean;
  hiddenByOverlay?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <LexCompanion
      bookId={11}
      bookTitle="Alice’s Adventures in Wonderland"
      chapterTitle="CHAPTER I. Down the Rabbit-Hole"
      pageNumber={3}
      totalPages={42}
      readerName="Olivia Reader"
      open={open}
      onOpenChange={setOpen}
      hiddenByOverlay={hiddenByOverlay}
    />
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("LexCompanion", () => {
  it("builds context-sensitive greetings with graceful fallbacks", () => {
    const withBook = buildLexGreeting({
      bookId: 11,
      bookTitle: "Alice’s Adventures in Wonderland",
      chapterTitle: "Chapter I",
      pageNumber: 2,
      totalPages: 40,
      readerName: "Olivia Reader",
    });
    expect(withBook).toContain("Hi Olivia!");
    expect(withBook).toContain("Alice’s Adventures in Wonderland");
    expect(withBook).toContain("Chapter I");
    expect(withBook).toContain("page 2 of 40");

    const fallback = buildLexGreeting({ bookId: 99 });
    expect(fallback).toContain("Hi there!");
    expect(fallback).toContain("Lex");
  });

  it("stays hidden until clicked, then displays mascot and greeting", () => {
    render(<Harness />);

    expect(screen.queryByRole("dialog", { name: "Lex" })).not.toBeInTheDocument();
    const launcher = screen.getByRole("button", { name: "Open Lex reading companion" });
    fireEvent.click(launcher);

    expect(screen.getByRole("dialog", { name: "Lex" })).toBeInTheDocument();
    expect(screen.getAllByAltText("Lex the reading dinosaur").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/You’re reading “Alice’s Adventures in Wonderland”/),
    ).toBeInTheDocument();
  });

  it("sends messages with session history to /api/lex-chat, prevents duplicate sends, and resets cleanly", async () => {
    let resolveFirst!: (val: Response) => void;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "He was worried about being late for the Queen!",
            model: "gemini-3.5-flash-lite",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    render(<Harness initialOpen />);

    const input = screen.getByLabelText("Message Lex");
    const sendButton = screen.getByRole("button", { name: "Send message" });
    expect(sendButton).toBeDisabled();

    fireEvent.change(input, { target: { value: "Who is the White Rabbit?" } });
    fireEvent.click(sendButton);

    // Loading state visible and duplicate submissions blocked
    expect(await screen.findByText("Lex is thinking…")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFirst(
      new Response(
        JSON.stringify({
          ok: true,
          reply: "He is a nervous rabbit wearing a waistcoat and checking a pocket watch.",
          model: "gemini-3.5-flash-lite",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    expect(
      await screen.findByText(
        "He is a nervous rabbit wearing a waistcoat and checking a pocket watch.",
      ),
    ).toBeInTheDocument();

    // Turn 2 sends prior user + assistant turns (without canned greeting)
    fireEvent.change(input, { target: { value: "Why was he rushing?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(
      await screen.findByText("He was worried about being late for the Queen!"),
    ).toBeInTheDocument();

    const secondCallBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(secondCallBody.messages).toEqual([
      { role: "user", content: "Who is the White Rabbit?" },
      {
        role: "assistant",
        content: "He is a nervous rabbit wearing a waistcoat and checking a pocket watch.",
      },
      { role: "user", content: "Why was he rushing?" },
    ]);
    expect(secondCallBody.context.bookTitle).toBe("Alice’s Adventures in Wonderland");

    // New conversation clears history
    fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("Who is the White Rabbit?")).not.toBeInTheDocument();
    expect(
      screen.getByText(/You’re reading “Alice’s Adventures in Wonderland”/),
    ).toBeInTheDocument();

    // Close returns to launcher
    fireEvent.click(screen.getByRole("button", { name: "Close Lex companion" }));
    expect(screen.queryByRole("dialog", { name: "Lex" })).not.toBeInTheDocument();
  });

  it("shows API errors honestly and allows retry without duplicating the student message", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: false,
            kind: "unavailable",
            message: "Lex couldn’t reach the AI right now.",
          }),
          { status: 502, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "Curiosity leads Alice straight down the rabbit hole!",
            model: "gemini-3.5-flash-lite",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    render(<Harness initialOpen />);

    const input = screen.getByLabelText("Message Lex");
    fireEvent.change(input, { target: { value: "What starts the adventure?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lex couldn’t reach the AI right now.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(
        screen.getByText("Curiosity leads Alice straight down the rabbit hole!"),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText("What starts the adventure?")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("hides the launcher temporarily when another reader overlay is open", () => {
    render(<LexCompanion bookId={11} open={false} onOpenChange={vi.fn()} hiddenByOverlay />);
    expect(
      screen.queryByRole("button", { name: "Open Lex reading companion" }),
    ).not.toBeInTheDocument();
  });

  it("renders grounded citations collapsed by default and lets students jump to a cited page", async () => {
    const onJumpToPage = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          reply: "Alice grows surprised and says “Curiouser and curiouser!” (Chapter II, p. 8).",
          model: "gemini-3.5-flash-lite",
          grounded: true,
          citations: [
            {
              label: "CHAPTER II. The Pool of Tears · p. 8",
              chapterTitle: "CHAPTER II. The Pool of Tears",
              pageNumber: 8,
              excerpt: "Curiouser and curiouser! cried Alice.",
              source: "retrieved",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    render(
      <LexCompanion
        bookId={11}
        bookTitle="Alice’s Adventures in Wonderland"
        authors="Lewis Carroll"
        chapterTitle="CHAPTER I. Down the Rabbit-Hole"
        pageNumber={3}
        totalPages={42}
        open
        onOpenChange={vi.fn()}
        onJumpToPage={onJumpToPage}
      />,
    );

    const input = screen.getByLabelText("Message Lex");
    fireEvent.change(input, { target: { value: 'What does "curiouser and curiouser" mean?' } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    const toggle = await screen.findByRole("button", { name: "Passages checked (1)" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/CHAPTER II\. The Pool of Tears · p\. 8/)).not.toBeInTheDocument();

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.context.authors).toBe("Lewis Carroll");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/CHAPTER II\. The Pool of Tears · p\. 8/)).toBeInTheDocument();
    expect(screen.getByText("“Curiouser and curiouser! cried Alice.”")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Go to p. 8" }));
    expect(onJumpToPage).toHaveBeenCalledWith(7);
  });

  it("defaults response language to the book language, allows manual override, and toggles spoiler protection", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "你好！让我们看看这一页发生了什么。",
            model: "gemini-3.5-flash-lite",
            responseLanguage: "zh-CN",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "¡Claro! Ahora te cuento el final.",
            model: "gemini-3.5-flash-lite",
            responseLanguage: "es",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    render(
      <LexCompanion
        bookId={77}
        bookTitle="Don Quijote"
        bookLanguage="es"
        pageNumber={2}
        totalPages={120}
        open
        onOpenChange={vi.fn()}
      />,
    );

    // Defaults to Spanish book language
    const select = screen.getByLabelText("Lex response language") as HTMLSelectElement;
    expect(select.value).toBe("es");
    expect(screen.getByText(/Soy Lex, tu compañero de lectura/)).toBeInTheDocument();

    // Spoiler protection defaults ON
    const spoilerToggle = screen.getByRole("button", { name: "Spoiler protection enabled" });
    expect(spoilerToggle).toHaveAttribute("aria-pressed", "true");

    // Student switches Lex response language manually to Simplified Chinese
    fireEvent.change(select, { target: { value: "zh-CN" } });
    expect(screen.getByText(/我是你的阅读伙伴 Lex/)).toBeInTheDocument();

    const input = screen.getByLabelText("Message Lex");
    fireEvent.change(input, { target: { value: "Who is Don Quixote?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("你好！让我们看看这一页发生了什么。")).toBeInTheDocument();

    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(firstBody.context.bookLanguage).toBe("es");
    expect(firstBody.context.responseLanguage).toBe("zh-CN");
    expect(firstBody.context.allowSpoilers).toBe(false);

    // Toggle spoilers ON and switch back to Spanish
    fireEvent.click(spoilerToggle);
    expect(screen.getByRole("button", { name: "Allow spoilers enabled" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    fireEvent.change(select, { target: { value: "es" } });
    fireEvent.change(input, { target: { value: "¿Cómo termina?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("¡Claro! Ahora te cuento el final.")).toBeInTheDocument();

    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(secondBody.context.responseLanguage).toBe("es");
    expect(secondBody.context.allowSpoilers).toBe(true);
  });

  it("persists conversations across reopen, supports explanation level controls, clears history safely, and isolates profiles", async () => {
    window.localStorage.setItem("bibliosaurus:guest:favorites:v1", '[{"id":11}]');

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          reply: "A squire is a respected landowner who helps organize the voyage.",
          model: "gemini-3.5-flash-lite",
          learningUpdate: {
            struggledWords: ["squire"],
            discussedChapter: "PART ONE",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const { unmount } = render(
      <LexCompanion
        bookId={120}
        bookTitle="Treasure Island"
        chapterTitle="PART ONE"
        pageNumber={2}
        totalPages={237}
        profileId="profile-one"
        open
        onOpenChange={vi.fn()}
      />,
    );

    // Choose manual explanation level
    const levelSelect = screen.getByLabelText("Explanation level") as HTMLSelectElement;
    fireEvent.change(levelSelect, { target: { value: "simpler" } });

    const input = screen.getByLabelText("Message Lex");
    fireEvent.change(input, { target: { value: "What does squire mean?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(
      await screen.findByText("A squire is a respected landowner who helps organize the voyage."),
    ).toBeInTheDocument();

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.context.memory.preferredLevel).toBe("simpler");

    // Simulate full page refresh / reopen
    unmount();

    const { unmount: unmountReopen } = render(
      <LexCompanion
        bookId={120}
        bookTitle="Treasure Island"
        chapterTitle="PART ONE"
        pageNumber={2}
        totalPages={237}
        profileId="profile-one"
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(screen.getByText("What does squire mean?")).toBeInTheDocument();
    expect(
      screen.getByText("A squire is a respected landowner who helps organize the voyage."),
    ).toBeInTheDocument();
    expect((screen.getByLabelText("Explanation level") as HTMLSelectElement).value).toBe("simpler");

    // Open history & learning view to inspect remembered vocabulary and clear saved history
    fireEvent.click(
      screen.getByRole("button", { name: "Conversation history and learning settings" }),
    );
    expect(screen.getByText("Words practiced:")).toBeInTheDocument();
    expect(screen.getByText("squire")).toBeInTheDocument();
    expect(screen.getByText("What does squire mean?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear saved Lex conversation history" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText("No saved conversations yet.")).toBeInTheDocument();

    // Existing bookshelf data is completely preserved
    expect(window.localStorage.getItem("bibliosaurus:guest:favorites:v1")).toBe('[{"id":11}]');

    // Switching to another local profile shows completely separate state
    unmountReopen();
    render(
      <LexCompanion
        bookId={120}
        bookTitle="Treasure Island"
        chapterTitle="PART ONE"
        pageNumber={2}
        totalPages={237}
        profileId="profile-two"
        open
        onOpenChange={vi.fn()}
      />,
    );
    expect((screen.getByLabelText("Explanation level") as HTMLSelectElement).value).toBe("auto");
    expect(screen.queryByText("What does squire mean?")).not.toBeInTheDocument();
  });
});
