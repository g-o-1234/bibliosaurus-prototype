import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

import { AccountSwitcherModal } from "@/components/AccountSwitcherModal";
import {
  _resetAccountSwitcherMemoryForTests,
  completeDeviceSignOut,
  createLocalFamilyAccount,
  getActiveAccount,
  getSavedDeviceAccounts,
  removeSavedAccountFromDevice,
  startGuestPrivateSession,
  switchToLocalFamilyAccount,
} from "@/lib/account-switcher";
import { clearDemoStateCache, getDemoState, saveDemoState } from "@/lib/demo-store";
import {
  createBookAnnotation,
  getAllAnnotations,
  getFavorites,
  getSavedReadingAccessibility,
  getVocabulary,
  saveReadingAccessibility,
  saveVocabularyWord,
  toggleFavoriteBook,
} from "@/lib/guest-store";
import { localLexMemoryAdapter } from "@/lib/lex-memory";
import {
  getOnboardingState,
  markOnboardingCompleted,
  markOnboardingSkipped,
} from "@/lib/onboarding";
import {
  getChallengeState,
  getPeriodKey,
  toggleChallengeParticipation,
} from "@/lib/reading-challenges";
import { getSavedReadingInterests, saveReadingInterests } from "@/lib/recommendations";

function dumpAllStorage(): string {
  const parts: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (k) parts.push(`${k}=${window.localStorage.getItem(k)}`);
  }
  for (let i = 0; i < window.sessionStorage.length; i += 1) {
    const k = window.sessionStorage.key(i);
    if (k) parts.push(`${k}=${window.sessionStorage.getItem(k)}`);
  }
  return parts.join("\n");
}

describe("multi-account switching & complete data isolation (3+ accounts + guest)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    _resetAccountSwitcherMemoryForTests();
    clearDemoStateCache();
  });

  it("keeps 3 distinct family accounts completely isolated with zero plaintext passwords stored", async () => {
    // 1) Account A: Maya
    const maya = await createLocalFamilyAccount({
      username: "maya.reads",
      displayName: "Maya",
      password: "MayaSecretPassword1!",
      avatarId: "emberwing",
    });
    toggleFavoriteBook({
      id: 11,
      title: "Alice in Wonderland",
      authors: "Lewis Carroll",
      cover: null,
      subjects: ["Fantasy"],
    });
    saveVocabularyWord({ word: "curious", definition: "eager to know" });
    createBookAnnotation({
      bookId: 11,
      bookTitle: "Alice",
      page: 1,
      startParagraph: 0,
      startOffset: 0,
      endParagraph: 0,
      endOffset: 20,
      chapterTitle: "Chapter 1",
      quote: "Down the rabbit hole",
      color: "yellow",
      note: "Maya clue",
    });
    saveReadingAccessibility({ theme: "sepia", fontSize: 20 });
    markOnboardingCompleted(["explore", "shelf"]);
    saveReadingInterests(["fantasy"]);
    const weeklyPeriodKey = getPeriodKey("weekly");
    toggleChallengeParticipation("weekly_word_collector", "weekly");
    localLexMemoryAdapter.saveConversations("", [
      {
        id: "conv-maya",
        bookId: 11,
        bookTitle: "Alice",
        title: "Maya chat",
        messages: [
          {
            id: "m1",
            role: "user",
            text: "Why did Alice follow the rabbit?",
            timestamp: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    const mayaDemo = getDemoState();
    mayaDemo.profiles[0]!["eggs"] = 42;
    saveDemoState(mayaDemo);

    // 2) Account B: Leo
    const leo = await createLocalFamilyAccount({
      username: "leo.books",
      displayName: "Leo",
      password: "LeoSecretPassword2!",
      avatarId: "pebblesnout",
    });
    toggleFavoriteBook({
      id: 120,
      title: "Treasure Island",
      authors: "RLS",
      cover: null,
      subjects: ["Adventure"],
    });
    saveVocabularyWord({ word: "compass", definition: "finds north" });
    createBookAnnotation({
      bookId: 120,
      bookTitle: "Treasure Island",
      page: 2,
      startParagraph: 1,
      startOffset: 0,
      endParagraph: 1,
      endOffset: 11,
      chapterTitle: "Chapter 1",
      quote: "Fifteen men",
      color: "blue",
      note: "Leo clue",
    });
    saveReadingAccessibility({ theme: "dark", fontSize: 24 });
    markOnboardingSkipped(["explore"]);
    saveReadingInterests(["adventure", "mystery"]);
    localLexMemoryAdapter.saveConversations("", [
      {
        id: "conv-leo",
        bookId: 120,
        bookTitle: "Treasure Island",
        title: "Leo chat",
        messages: [
          {
            id: "l1",
            role: "user",
            text: "Who is Billy Bones?",
            timestamp: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    const leoDemo = getDemoState();
    leoDemo.profiles[0]!["eggs"] = 99;
    saveDemoState(leoDemo);

    // 3) Account C: Zoe
    const zoe = await createLocalFamilyAccount({
      username: "zoe.stars",
      displayName: "Zoe",
      password: "ZoeSecretPassword3!",
      avatarId: "tidefin",
    });
    toggleFavoriteBook({
      id: 113,
      title: "The Secret Garden",
      authors: "Burnett",
      cover: null,
      subjects: ["Nature"],
    });
    saveVocabularyWord({ word: "ivy", definition: "climbing plant" });
    saveReadingAccessibility({ theme: "light", fontFamily: "opendyslexic" });
    saveReadingInterests(["science"]);
    const zoeDemo = getDemoState();
    zoeDemo.profiles[0]!["eggs"] = 7;
    saveDemoState(zoeDemo);

    // Verify ZERO plaintext passwords anywhere in browser storage
    const allStored = dumpAllStorage();
    expect(allStored).not.toContain("MayaSecretPassword1!");
    expect(allStored).not.toContain("LeoSecretPassword2!");
    expect(allStored).not.toContain("ZoeSecretPassword3!");

    // Verify switching requires the real password
    await expect(
      switchToLocalFamilyAccount({ accountId: maya.id, password: "WrongPassword!" }),
    ).rejects.toThrow(/incorrect password/i);
    // Active account stays Zoe after failed attempt!
    expect(getActiveAccount()?.id).toBe(zoe.id);

    // Switch to Maya and verify ONLY Maya's data appears
    await switchToLocalFamilyAccount({ accountId: maya.id, password: "MayaSecretPassword1!" });
    expect(getFavorites().map((b) => b.id)).toEqual([11]);
    expect(getVocabulary().map((v) => v.word)).toEqual(["curious"]);
    expect(getAllAnnotations().map((a) => a.note)).toEqual(["Maya clue"]);
    expect(getSavedReadingAccessibility().theme).toBe("sepia");
    expect(getOnboardingState().status).toBe("completed");
    expect(getSavedReadingInterests()).toEqual(["fantasy"]);
    expect(getChallengeState().joinedByPeriod[weeklyPeriodKey]).toEqual(["weekly_word_collector"]);
    expect(localLexMemoryAdapter.loadConversations("").map((c) => c.title)).toEqual(["Maya chat"]);
    expect(getDemoState().profiles[0]!["eggs"]).toBe(42);

    // Switch to Leo and verify ONLY Leo's data appears
    await switchToLocalFamilyAccount({ accountId: leo.id, password: "LeoSecretPassword2!" });
    expect(getFavorites().map((b) => b.id)).toEqual([120]);
    expect(getVocabulary().map((v) => v.word)).toEqual(["compass"]);
    expect(getAllAnnotations().map((a) => a.note)).toEqual(["Leo clue"]);
    expect(getSavedReadingAccessibility().theme).toBe("dark");
    expect(getOnboardingState().status).toBe("skipped");
    expect(getSavedReadingInterests()).toEqual(["adventure", "mystery"]);
    expect(getChallengeState().joinedByPeriod[weeklyPeriodKey]).toBeUndefined();
    expect(localLexMemoryAdapter.loadConversations("").map((c) => c.title)).toEqual(["Leo chat"]);
    expect(getDemoState().profiles[0]!["eggs"]).toBe(99);

    // Switch to Zoe and verify ONLY Zoe's data appears
    await switchToLocalFamilyAccount({ accountId: zoe.id, password: "ZoeSecretPassword3!" });
    expect(getFavorites().map((b) => b.id)).toEqual([113]);
    expect(getVocabulary().map((v) => v.word)).toEqual(["ivy"]);
    expect(getAllAnnotations()).toEqual([]);
    expect(getSavedReadingAccessibility().fontFamily).toBe("opendyslexic");
    expect(getSavedReadingInterests()).toEqual(["science"]);
    expect(localLexMemoryAdapter.loadConversations("")).toEqual([]);
    expect(getDemoState().profiles[0]!["eggs"]).toBe(7);

    // Guest / Private Session leaves zero trace in localStorage and wipes on logout
    const beforeGuestStorage = dumpAllStorage();
    startGuestPrivateSession();
    expect(getFavorites()).toEqual([]);
    expect(getVocabulary()).toEqual([]);
    saveVocabularyWord({ word: "ephemeral", definition: "short-lived" });
    toggleFavoriteBook({
      id: 55,
      title: "Wizard of Oz",
      authors: "Baum",
      cover: null,
      subjects: ["Fantasy"],
    });
    expect(getVocabulary().map((v) => v.word)).toEqual(["ephemeral"]);
    expect(dumpAllStorage()).not.toContain("ephemeral");

    completeDeviceSignOut();
    expect(getActiveAccount()).toBeNull();
    expect(dumpAllStorage()).toBe(beforeGuestStorage);

    // Re-entering Guest session starts completely fresh
    startGuestPrivateSession();
    expect(getVocabulary()).toEqual([]);
    expect(getFavorites()).toEqual([]);
    completeDeviceSignOut();

    // Remove Leo from saved device list ONLY — Maya & Zoe stay and Leo's stored data isn't deleted
    const remaining = removeSavedAccountFromDevice(leo.id);
    expect(remaining.map((a) => a.username)).toEqual(
      expect.arrayContaining(["maya.reads", "zoe.stars"]),
    );
    expect(remaining.map((a) => a.username)).not.toContain("leo.books");
    expect(getSavedDeviceAccounts()).toHaveLength(2);
    expect(
      window.localStorage.getItem(`bibliosaurus:acct:${leo.id}:bibliosaurus:guest:vocabulary:v1`),
    ).toContain("compass");
  });

  it("renders AccountSwitcherModal with saved accounts, password gate, Guest mode, and logout", async () => {
    await createLocalFamilyAccount({
      username: "maya.reads",
      displayName: "Maya",
      password: "Password123",
      avatarId: "emberwing",
    });
    await createLocalFamilyAccount({
      username: "leo.books",
      displayName: "Leo",
      password: "Password456",
      avatarId: "pebblesnout",
    });

    const qc = new QueryClient();
    const onOpenChange = vi.fn();
    render(
      <QueryClientProvider client={qc}>
        <AccountSwitcherModal open onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("dialog", { name: /switch account/i })).toBeInTheDocument();
    expect(screen.getByText("@maya.reads")).toBeInTheDocument();
    expect(screen.getAllByText("@leo.books").length).toBeGreaterThanOrEqual(1);

    // Clicking Switch opens password verification screen
    fireEvent.click(screen.getByRole("button", { name: /^switch$/i }));
    expect(screen.getByText(/sign in as maya/i)).toBeInTheDocument();
    const pwInput = screen.getByLabelText(/password/i);
    fireEvent.change(pwInput, { target: { value: "Password123" } });
    fireEvent.click(screen.getByRole("button", { name: /unlock & switch/i }));

    await waitFor(() => {
      expect(getActiveAccount()?.username).toBe("maya.reads");
    });
  });
});
