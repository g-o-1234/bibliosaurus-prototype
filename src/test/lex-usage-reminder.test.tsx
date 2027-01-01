import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LexCompanion } from "@/components/LexCompanion";
import { LexUsageReminderCard } from "@/components/LexUsageReminderCard";
import { LEX_SUPPORTED_LANGUAGE_CODES } from "@/lib/lex-chat";
import { buildLexSafetySystemLines, sanitizeAssistantReply } from "@/lib/lex-safety";
import {
  advanceTimerState,
  createEmptyTimerState,
  dismissActiveReminder,
  getDueReminder,
  getLexReminderCopy,
  LEX_REMINDER_CONFIG,
  LEX_REMINDER_TRANSLATIONS,
  loadLexTimerState,
  recordChatActivity,
  saveLexTimerState,
  type LexReminderConfig,
} from "@/lib/lex-usage-reminder";

const MIN = 60 * 1000;

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

function Harness({
  initialOpen = true,
  profileId = "student-a",
  bookLanguage = "en",
  pageNumber = 12,
  reminderConfig = LEX_REMINDER_CONFIG,
  onOpenChangeSpy,
}: {
  initialOpen?: boolean;
  profileId?: string;
  bookLanguage?: string;
  pageNumber?: number;
  reminderConfig?: LexReminderConfig;
  onOpenChangeSpy?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <div>
      <div data-testid="reader-position">Page {pageNumber}</div>
      <LexCompanion
        bookId={11}
        bookTitle="Alice's Adventures in Wonderland"
        bookLanguage={bookLanguage}
        chapterTitle="CHAPTER I. Down the Rabbit-Hole"
        pageNumber={pageNumber}
        totalPages={80}
        readerName="Sam"
        profileId={profileId}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChangeSpy?.(next);
        }}
        reminderConfig={reminderConfig}
      />
    </div>
  );
}

function mockNormalLexFetch(reply = "That's a great observation about Alice!") {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(
      JSON.stringify({
        ok: true,
        reply,
        model: "gemini-3.5-flash-lite",
        citations: [],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
}

async function sendMessage(text: string) {
  const input = screen.getByLabelText("Message Lex");
  fireEvent.change(input, { target: { value: text } });
  const sendBtn = screen.getByRole("button", { name: "Send message" });
  fireEvent.click(sendBtn);
  // Flush fetch + JSON microtasks under fake timers
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function advanceMinutesKeepingActive(minutes: number) {
  // Keep user active every minute (within 2-minute inactivity threshold)
  for (let i = 0; i < minutes; i++) {
    act(() => {
      vi.advanceTimersByTime(MIN);
    });
    const dialog = screen.queryByRole("dialog", { name: "Lex" });
    if (dialog && i < minutes - 1) {
      fireEvent.pointerDown(dialog);
    }
  }
}

describe("lex-usage-reminder pure timing engine", () => {
  it("uses exact centralized production intervals (10m / 20m / 10m / 2m / 15m)", () => {
    expect(LEX_REMINDER_CONFIG.firstReminderMs).toBe(10 * MIN);
    expect(LEX_REMINDER_CONFIG.secondReminderMs).toBe(20 * MIN);
    expect(LEX_REMINDER_CONFIG.repeatIntervalMs).toBe(10 * MIN);
    expect(LEX_REMINDER_CONFIG.inactivityPauseMs).toBe(2 * MIN);
    expect(LEX_REMINDER_CONFIG.sessionResetMs).toBe(15 * MIN);
  });

  it("triggers first reminder at 10m, second at 20m, and repeats every 10m without duplicates", () => {
    expect(getDueReminder(9 * MIN + 59_000, 0)).toBeNull();
    expect(getDueReminder(10 * MIN, 0)).toEqual({ thresholdMs: 10 * MIN, kind: "first" });
    expect(getDueReminder(10 * MIN + 1_000, 10 * MIN)).toBeNull();
    expect(getDueReminder(19 * MIN + 59_000, 10 * MIN)).toBeNull();
    expect(getDueReminder(20 * MIN, 10 * MIN)).toEqual({ thresholdMs: 20 * MIN, kind: "repeat" });
    expect(getDueReminder(29 * MIN, 20 * MIN)).toBeNull();
    expect(getDueReminder(30 * MIN, 20 * MIN)).toEqual({ thresholdMs: 30 * MIN, kind: "repeat" });
    expect(getDueReminder(40 * MIN, 30 * MIN)).toEqual({ thresholdMs: 40 * MIN, kind: "repeat" });
  });

  it("pauses after 2 minutes of inactivity and resumes without counting idle gaps", () => {
    let state = recordChatActivity(createEmptyTimerState(), 0, { startSession: true });

    // Advance 5 minutes with no interaction -> only first 2 minutes count
    ({ state } = advanceTimerState(state, {
      prevTickAt: 0,
      now: 5 * MIN,
      isOpen: true,
      isVisible: true,
      suppressReminders: false,
    }));
    expect(state.activeMs).toBe(2 * MIN);

    // Resume interaction at 5m (below 15m reset) -> does not reset, does not add gap
    state = recordChatActivity(state, 5 * MIN);
    expect(state.activeMs).toBe(2 * MIN);
    expect(state.lastActivityAt).toBe(5 * MIN);

    // Active for 1 more minute -> now 3m total
    ({ state } = advanceTimerState(state, {
      prevTickAt: 5 * MIN,
      now: 6 * MIN,
      isOpen: true,
      isVisible: true,
      suppressReminders: false,
    }));
    expect(state.activeMs).toBe(3 * MIN);
  });

  it("resets the session after 15 consecutive minutes without chat activity", () => {
    let state = recordChatActivity(createEmptyTimerState(), 0, { startSession: true });
    state = { ...state, activeMs: 11 * MIN, lastTriggeredThresholdMs: 10 * MIN };

    const result = advanceTimerState(state, {
      prevTickAt: 0,
      now: 15 * MIN,
      isOpen: true,
      isVisible: true,
      suppressReminders: false,
    });
    expect(result.changed).toBe(true);
    expect(result.state.sessionStarted).toBe(false);
    expect(result.state.activeMs).toBe(0);
    expect(result.state.lastTriggeredThresholdMs).toBe(0);
  });

  it("isolates reminder timing state between user profiles", () => {
    const startA = recordChatActivity(createEmptyTimerState(), 1_000, { startSession: true });
    const withTimeA = { ...startA, activeMs: 8 * MIN };

    saveLexTimerState("profile_one", withTimeA);
    expect(loadLexTimerState("profile_one", 2_000).activeMs).toBe(8 * MIN);
    expect(loadLexTimerState("profile_two", 2_000).activeMs).toBe(0);
  });
});

describe("LexCompanion healthy usage reminders (UI integration)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
    window.localStorage.clear();
    setVisibility("visible");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
    setVisibility("visible");
  });

  it("does not start before the first message and triggers 10m -> 20m -> 30m reminders cleanly", async () => {
    mockNormalLexFetch();
    render(<Harness />);

    // Reading/opening without sending messages must NOT start the timer
    act(() => {
      vi.advanceTimersByTime(12 * MIN);
    });
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();

    // Send first message -> starts deterministic active chat timer
    await sendMessage("Why did Alice follow the White Rabbit?");

    await advanceMinutesKeepingActive(9);
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();

    // Hit 10 active minutes -> first reminder appears
    await advanceMinutesKeepingActive(1);
    const firstCard = screen.getByTestId("lex-usage-reminder-card");
    expect(firstCard).toHaveTextContent(
      "🦕 A little reminder! I'm an AI reading buddy, not a real person. We've been chatting for a while. How about taking a break and enjoying your book?",
    );
    const backBtn1 = within(firstCard).getByRole("button", { name: "Back to Reading" });
    const continueBtn1 = within(firstCard).getByRole("button", { name: "Continue Chatting" });
    expect(backBtn1.className).toContain("bg-primary");
    expect(continueBtn1.className).toContain("border-");

    // Continue Chatting dismisses without resetting accumulated time
    fireEvent.click(continueBtn1);
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(10 * MIN);

    // No duplicate at 11 minutes
    await advanceMinutesKeepingActive(1);
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();

    // Hit 20 active minutes -> second reminder appears
    await advanceMinutesKeepingActive(9);
    const secondCard = screen.getByTestId("lex-usage-reminder-card");
    expect(secondCard).toHaveTextContent(
      "📚 Time for a reading break! You've been chatting with me for 20 minutes. Try reading a few pages on your own or taking a short break from the screen.",
    );

    // Continue and hit 30 active minutes -> repeats with 30 minutes
    fireEvent.click(within(secondCard).getByRole("button", { name: "Continue Chatting" }));
    await advanceMinutesKeepingActive(10);
    const thirdCard = screen.getByTestId("lex-usage-reminder-card");
    expect(thirdCard).toHaveTextContent("You've been chatting with me for 30 minutes.");
  });

  it("supports accelerated development intervals for quick verification", async () => {
    mockNormalLexFetch();
    const fastConfig: LexReminderConfig = {
      firstReminderMs: 1_000,
      secondReminderMs: 2_000,
      repeatIntervalMs: 1_000,
      inactivityPauseMs: 5_000,
      sessionResetMs: 10_000,
      tickIntervalMs: 200,
    };

    render(<Harness reminderConfig={fastConfig} />);
    await sendMessage("Hi Lex!");

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByTestId("lex-usage-reminder-card")).toHaveAttribute(
      "data-reminder-kind",
      "first",
    );

    fireEvent.click(screen.getByRole("button", { name: "Continue Chatting" }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    const repeatCard = screen.getByTestId("lex-usage-reminder-card");
    expect(repeatCard).toHaveAttribute("data-reminder-kind", "repeat");
    expect(repeatCard).toHaveTextContent("20 minutes");
  });

  it("preserves accumulated time on close/reopen, pauses during reading & backgrounding, and restores reading position", async () => {
    mockNormalLexFetch();
    const openSpy = vi.fn();
    render(<Harness pageNumber={37} onOpenChangeSpy={openSpy} />);

    await sendMessage("Tell me about chapter 1.");
    await advanceMinutesKeepingActive(6);
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(6 * MIN);

    // Close Lex (simulating reading the book for 5 minutes)
    fireEvent.click(screen.getByRole("button", { name: "Close Lex companion" }));
    expect(screen.queryByRole("dialog", { name: "Lex" })).not.toBeInTheDocument();
    expect(screen.getByTestId("reader-position")).toHaveTextContent("Page 37");

    act(() => {
      vi.advanceTimersByTime(5 * MIN);
    });
    // Reading time MUST NOT count toward chat time
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(6 * MIN);

    // Reopen Lex -> timer is preserved at 6 minutes
    fireEvent.click(screen.getByRole("button", { name: "Open Lex reading companion" }));
    fireEvent.pointerDown(screen.getByRole("dialog", { name: "Lex" }));
    await advanceMinutesKeepingActive(2);
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(8 * MIN);

    // Background the app for 4 minutes -> pauses immediately
    setVisibility("hidden");
    act(() => {
      vi.advanceTimersByTime(4 * MIN);
    });
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(8 * MIN);

    // Foreground and chat for 2 more minutes -> hits 10 minutes
    setVisibility("visible");
    fireEvent.pointerDown(screen.getByRole("dialog", { name: "Lex" }));
    await advanceMinutesKeepingActive(2);
    expect(screen.getByTestId("lex-usage-reminder-card")).toBeInTheDocument();

    // Back to Reading closes Lex and leaves reading position intact without resetting time
    fireEvent.click(screen.getByRole("button", { name: "Back to Reading" }));
    expect(openSpy).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole("dialog", { name: "Lex" })).not.toBeInTheDocument();
    expect(screen.getByTestId("reader-position")).toHaveTextContent("Page 37");
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(10 * MIN);
  });

  it("defers routine break reminders during active safety conversations until safe follow-ups", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      // 1st message: normal
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "Let's read together!",
            model: "gemini-3.5-flash-lite",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // 2nd message: safety disclosure response
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply:
              "I'm really sorry you're going through this. Please talk to a trusted adult right away.",
            model: "lex-safety-guard",
            moderated: true,
            safetyCategory: "bullying_or_abuse_disclosure",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // 3rd message: normal follow-up #1 (still held)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "I'm glad you're talking to your mom.",
            model: "gemini-3.5-flash-lite",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      // 4th message: normal follow-up #2 (hold lifts)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            reply: "Chapter 2 introduces the caterpillar!",
            model: "gemini-3.5-flash-lite",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    render(<Harness />);
    await sendMessage("Let's talk about Alice.");
    await advanceMinutesKeepingActive(9);

    // Student discloses bullying right before the 10-minute mark
    await sendMessage("Someone at school is hurting me.");
    expect(screen.getByText(/talk to a trusted adult right away/i)).toBeInTheDocument();

    // Advance past 10 minutes while safety conversation is active -> NO break reminder interruption
    await advanceMinutesKeepingActive(2);
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();

    // First normal follow-up -> still kept calm without interruption
    await sendMessage("Okay, I will tell my mom tonight.");
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.queryByTestId("lex-usage-reminder-card")).not.toBeInTheDocument();

    // Second normal follow-up -> safety hold lifts, deferred reminder appears cleanly
    await sendMessage("What happens to Alice next?");
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByTestId("lex-usage-reminder-card")).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });

  it("resets the session after 15 consecutive minutes of inactivity", async () => {
    mockNormalLexFetch();
    render(<Harness />);
    await sendMessage("Hello Lex!");
    await advanceMinutesKeepingActive(8);
    expect(loadLexTimerState("student-a", Date.now()).activeMs).toBe(8 * MIN);

    // Idle for 15 consecutive minutes -> resets session cleanly
    act(() => {
      vi.advanceTimersByTime(15 * MIN);
    });
    const resetState = loadLexTimerState("student-a", Date.now());
    expect(resetState.sessionStarted).toBe(false);
    expect(resetState.activeMs).toBe(0);
  });
});

describe("LexUsageReminderCard translations, RTL, and healthy boundaries", () => {
  it("provides translated reminder copy for every supported Lex language plus nl and fi", () => {
    for (const code of [...LEX_SUPPORTED_LANGUAGE_CODES, "nl", "fi"]) {
      const entry = LEX_REMINDER_TRANSLATIONS[code];
      expect(entry, `Missing reminder translation for ${code}`).toBeDefined();
      expect(entry!.firstMessage.length).toBeGreaterThan(15);
      expect(entry!.repeatMessage(20)).toContain("20");
      expect(entry!.backToReading.length).toBeGreaterThan(2);
      expect(entry!.continueChatting.length).toBeGreaterThan(2);
    }

    // Arabic renders RTL with translated buttons
    render(
      <LexUsageReminderCard
        kind="first"
        thresholdMs={10 * MIN}
        language="ar"
        onBackToReading={vi.fn()}
        onContinueChatting={vi.fn()}
      />,
    );
    const card = screen.getByTestId("lex-usage-reminder-card");
    expect(card).toHaveAttribute("dir", "rtl");
    expect(
      within(card).getByRole("button", { name: getLexReminderCopy("ar").backToReading }),
    ).toBeInTheDocument();
    expect(card.className).toContain("dark:bg-emerald-950");
  });

  it("enforces healthy AI boundaries against loneliness claims, guilt, and chat rewards", () => {
    const rules = buildLexSafetySystemLines().join("\n");
    expect(rules).toMatch(/I miss you/i);
    expect(rules).toMatch(/feel lonely/i);
    expect(rules).toMatch(/Fossil Energy/i);
    expect(rules).toMatch(/guilty for ending a conversation/i);

    expect(sanitizeAssistantReply("I feel lonely when you leave, please stay!", "Alice").safe).toBe(
      false,
    );
    expect(
      sanitizeAssistantReply("You can earn more Fossil Energy by chatting with me!", "Alice").safe,
    ).toBe(false);
    expect(sanitizeAssistantReply("I miss you when you close the chat!", "Alice").safe).toBe(false);
    expect(
      sanitizeAssistantReply(
        "Alice spotted the White Rabbit running past her in Chapter 1.",
        "Alice",
      ).safe,
    ).toBe(true);
  });

  it("dismissActiveReminder clears card without resetting elapsed time or threshold", () => {
    const s = {
      sessionStarted: true,
      activeMs: 20 * MIN,
      lastActivityAt: 20 * MIN,
      lastTriggeredThresholdMs: 20 * MIN,
      activeReminderThresholdMs: 20 * MIN,
      activeReminderKind: "repeat" as const,
    };
    const dismissed = dismissActiveReminder(s, 20 * MIN + 5000, true);
    expect(dismissed.activeReminderThresholdMs).toBeNull();
    expect(dismissed.activeReminderKind).toBeNull();
    expect(dismissed.activeMs).toBe(20 * MIN);
    expect(dismissed.lastTriggeredThresholdMs).toBe(20 * MIN);
  });
});
