import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Globe,
  History,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Lex } from "@/components/brand";
import { LexUsageReminderCard } from "@/components/LexUsageReminderCard";
import { Button } from "@/components/ui/button";
import {
  buildLexGreeting,
  buildLiteraryStarterPrompt,
  getLexLanguageDirection,
  getLexLanguageName,
  getLexLiteraryLensOption,
  LEX_LANGUAGE_OPTIONS,
  LEX_LITERARY_LENSES,
  MAX_LEX_HISTORY_MESSAGES,
  MAX_LEX_MESSAGE_CHARS,
  normalizeLexLanguage,
  resolveLexLanguage,
  type LexChatResponse,
  type LexChatTurn,
  type LexCompanionContext,
  type LexLiteraryLens,
  type LexResponseLanguage,
} from "@/lib/lex-chat";
import { getVocabulary } from "@/lib/guest-store";
import {
  applyLearningUpdate,
  buildLexMemoryContextPayload,
  createConversationTitle,
  LEX_LEVEL_OPTIONS,
  LEX_STYLE_OPTIONS,
  localLexMemoryAdapter,
  normalizeLexProfileId,
  recordReadingPosition,
  resolveEffectiveExplanationLevel,
  upsertConversation,
  type LexConversationRecord,
  type LexExplanationLevel,
  type LexExplanationStyle,
  type LexLearningProfile,
  type LexMemoryStorageAdapter,
  type LexStoredMessage,
} from "@/lib/lex-memory";
import { getCurrentChallengeContextForLex } from "@/lib/reading-challenges";
import {
  advanceTimerState,
  createEmptyTimerState,
  dismissActiveReminder,
  isSafetySensitiveCategory,
  LEX_REMINDER_CONFIG,
  loadLexTimerState,
  recordChatActivity,
  saveLexTimerState,
  shouldResetSession,
  type LexReminderConfig,
  type LexUsageTimerState,
} from "@/lib/lex-usage-reminder";
import { cn } from "@/lib/utils";

type LexMessage = LexStoredMessage;

function formatClock(date = new Date()): string {
  try {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

function createConversationId(bookId: number): string {
  return `conv-${bookId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialGreeting(
  context: LexCompanionContext,
  overrideLanguage?: LexResponseLanguage | undefined,
): LexMessage {
  const now = new Date();
  return {
    id: `greeting-${context.bookId}-${now.getTime()}`,
    role: "lex",
    text: buildLexGreeting(context, overrideLanguage),
    isGreeting: true,
    timestamp: formatClock(now),
    createdAt: now.toISOString(),
  };
}

function toRequestHistory(messages: LexMessage[]): LexChatTurn[] {
  return messages
    .filter((m) => !m.isGreeting)
    .slice(-MAX_LEX_HISTORY_MESSAGES)
    .map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text.slice(0, 1200),
    }));
}

function hasUserMessages(messages: LexMessage[]): boolean {
  return messages.some((m) => m.role === "user" && !m.isGreeting);
}

function formatLevelLabel(level: "simpler" | "balanced" | "deeper"): string {
  if (level === "simpler") return "Simple";
  if (level === "deeper") return "Deeper";
  return "Balanced";
}

function formatRelativeDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  try {
    return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export type LexCompanionProps = LexCompanionContext & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional callback to jump the reader to a 0-based page index when a citation is clicked. */
  onJumpToPage?: ((pageIndex: number) => void) | undefined;
  /** Hide launcher temporarily while another floating reader panel/modal is open to avoid overlap. */
  hiddenByOverlay?: boolean;
  /** Optional storage adapter override (used for testing or future account sync). */
  memoryAdapter?: LexMemoryStorageAdapter | undefined;
  /** Optional reminder interval override (defaults to centralized production intervals). */
  reminderConfig?: LexReminderConfig | undefined;
};

export function LexCompanion({
  bookId,
  bookTitle,
  authors,
  bookLanguage,
  chapterTitle,
  pageNumber,
  totalPages,
  readerName,
  profileId,
  open,
  onOpenChange,
  onJumpToPage,
  hiddenByOverlay = false,
  memoryAdapter = localLexMemoryAdapter,
  reminderConfig = LEX_REMINDER_CONFIG,
}: LexCompanionProps) {
  const headingId = useId();
  const activeProfileId = normalizeLexProfileId(profileId);
  const [selectedLangOverride, setSelectedLangOverride] = useState<LexResponseLanguage | undefined>(
    undefined,
  );
  const [allowSpoilers, setAllowSpoilers] = useState(false);
  const [literaryMode, setLiteraryMode] = useState(false);
  const [literaryLens, setLiteraryLens] = useState<LexLiteraryLens | undefined>(undefined);
  const [panelView, setPanelView] = useState<"chat" | "history">("chat");
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmResetMemory, setConfirmResetMemory] = useState(false);

  const [fallbackLangNotice, setFallbackLangNotice] = useState<string | null>(null);

  const effectiveResponseLang = resolveLexLanguage(bookLanguage, selectedLangOverride);
  const effectiveDir = getLexLanguageDirection(effectiveResponseLang);
  const unsupportedBookLanguage =
    !selectedLangOverride && bookLanguage?.trim() && !normalizeLexLanguage(bookLanguage)
      ? bookLanguage.trim()
      : null;

  const contextRef = useRef<LexCompanionContext>({
    bookId,
    bookTitle,
    authors,
    bookLanguage,
    chapterTitle,
    pageNumber,
    totalPages,
    readerName,
    profileId: activeProfileId,
  });
  contextRef.current = {
    bookId,
    bookTitle,
    authors,
    bookLanguage,
    chapterTitle,
    pageNumber,
    totalPages,
    readerName,
    profileId: activeProfileId,
  };

  const [learningProfile, setLearningProfile] = useState<LexLearningProfile>(() =>
    memoryAdapter.loadProfile(activeProfileId),
  );
  const [savedConversations, setSavedConversations] = useState<LexConversationRecord[]>(() =>
    memoryAdapter.loadConversations(activeProfileId),
  );

  const [conversationId, setConversationId] = useState<string>(() => {
    const existing = memoryAdapter
      .loadConversations(activeProfileId)
      .find((c) => c.bookId === bookId);
    return existing ? existing.id : createConversationId(bookId);
  });

  const [messages, setMessages] = useState<LexMessage[]>(() => {
    const existing = memoryAdapter
      .loadConversations(activeProfileId)
      .find((c) => c.bookId === bookId);
    if (existing && existing.messages.length > 0) return existing.messages;
    return [
      createInitialGreeting(
        {
          bookId,
          bookTitle,
          authors,
          bookLanguage,
          chapterTitle,
          pageNumber,
          totalPages,
          readerName,
          profileId: activeProfileId,
        },
        undefined,
      ),
    ];
  });

  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedHistory, setFailedHistory] = useState<LexChatTurn[] | null>(null);

  const [timerState, setTimerState] = useState<LexUsageTimerState>(() =>
    loadLexTimerState(activeProfileId, Date.now(), reminderConfig),
  );
  const [safetyHoldActive, setSafetyHoldActive] = useState(false);

  const lastScopeRef = useRef(`${activeProfileId}:${bookId}`);
  const lastProfileIdRef = useRef(activeProfileId);
  const conversationCreatedAtRef = useRef<string>(new Date().toISOString());
  const learningProfileRef = useRef(learningProfile);
  learningProfileRef.current = learningProfile;
  const savedConversationsRef = useRef(savedConversations);
  savedConversationsRef.current = savedConversations;
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;
  const timerStateRef = useRef<LexUsageTimerState>(timerState);
  const prevTickAtRef = useRef<number>(Date.now());
  const safetyHoldActiveRef = useRef(safetyHoldActive);
  safetyHoldActiveRef.current = safetyHoldActive;
  const safeFollowUpTurnsRef = useRef(0);
  const isSendingRef = useRef(isSending);
  isSendingRef.current = isSending;
  const reminderConfigRef = useRef(reminderConfig);
  reminderConfigRef.current = reminderConfig;

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(open);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  function commitTimerState(next: LexUsageTimerState) {
    const prev = timerStateRef.current;
    timerStateRef.current = next;
    saveLexTimerState(activeProfileId, next);
    if (
      prev.sessionStarted !== next.sessionStarted ||
      prev.activeReminderThresholdMs !== next.activeReminderThresholdMs ||
      prev.activeReminderKind !== next.activeReminderKind ||
      prev.lastTriggeredThresholdMs !== next.lastTriggeredThresholdMs
    ) {
      setTimerState(next);
    }
  }

  function noteChatActivity(startSession = false) {
    const now = Date.now();
    const cfg = reminderConfigRef.current;
    if (shouldResetSession(timerStateRef.current, now, cfg)) {
      safetyHoldActiveRef.current = false;
      safeFollowUpTurnsRef.current = 0;
      setSafetyHoldActive(false);
    }
    const next = recordChatActivity(timerStateRef.current, now, {
      startSession,
      config: cfg,
    });
    prevTickAtRef.current = now;
    if (next !== timerStateRef.current) {
      commitTimerState(next);
    }
  }

  function handleBackToReading() {
    const next = dismissActiveReminder(timerStateRef.current, Date.now(), false);
    commitTimerState(next);
    onOpenChange(false);
  }

  function handleContinueChatting() {
    const now = Date.now();
    const next = dismissActiveReminder(timerStateRef.current, now, true);
    prevTickAtRef.current = now;
    commitTimerState(next);
    inputRef.current?.focus({ preventScroll: true });
  }

  function cancelPendingRequest() {
    requestSeqRef.current += 1;
    inFlightRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSending(false);
  }

  function persistConversation(nextMessages: LexMessage[], overrideConvId?: string) {
    if (!hasUserMessages(nextMessages)) return;
    const now = new Date().toISOString();
    const convId = overrideConvId ?? conversationIdRef.current;
    const ctx = contextRef.current;
    const record: LexConversationRecord = {
      id: convId,
      bookId: ctx.bookId,
      bookTitle: ctx.bookTitle?.trim() || undefined,
      chapterTitle: ctx.chapterTitle?.trim() || undefined,
      title: createConversationTitle(nextMessages, ctx.bookTitle),
      messages: nextMessages,
      createdAt: conversationCreatedAtRef.current,
      updatedAt: now,
    };
    const updatedList = upsertConversation(savedConversationsRef.current, record);
    savedConversationsRef.current = updatedList;
    setSavedConversations(updatedList);
    memoryAdapter.saveConversations(activeProfileId, updatedList);
  }

  function updateProfile(next: LexLearningProfile) {
    learningProfileRef.current = next;
    setLearningProfile(next);
    memoryAdapter.saveProfile(activeProfileId, next);
  }

  // Cancel any pending request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      inFlightRef.current = false;
    };
  }, []);

  // Reload isolated memory & conversation when switching profile or book
  useEffect(() => {
    const scopeKey = `${activeProfileId}:${bookId}`;
    if (lastScopeRef.current === scopeKey) return;
    const profileChanged = lastProfileIdRef.current !== activeProfileId;
    lastScopeRef.current = scopeKey;
    lastProfileIdRef.current = activeProfileId;

    if (profileChanged) {
      const loadedTimer = loadLexTimerState(activeProfileId, Date.now(), reminderConfigRef.current);
      timerStateRef.current = loadedTimer;
      setTimerState(loadedTimer);
      prevTickAtRef.current = Date.now();
      safetyHoldActiveRef.current = false;
      safeFollowUpTurnsRef.current = 0;
      setSafetyHoldActive(false);
    }

    cancelPendingRequest();
    setSelectedLangOverride(undefined);
    setAllowSpoilers(false);
    setPanelView("chat");
    setConfirmClearHistory(false);
    setConfirmResetMemory(false);
    setExpandedCitations({});
    setDraft("");
    setErrorMessage(null);
    setFailedHistory(null);
    setFallbackLangNotice(null);

    const loadedProfile = memoryAdapter.loadProfile(activeProfileId);
    learningProfileRef.current = loadedProfile;
    setLearningProfile(loadedProfile);

    const loadedConvs = memoryAdapter.loadConversations(activeProfileId);
    savedConversationsRef.current = loadedConvs;
    setSavedConversations(loadedConvs);

    const matchingConv = loadedConvs.find((c) => c.bookId === bookId);
    if (matchingConv && matchingConv.messages.length > 0) {
      conversationIdRef.current = matchingConv.id;
      conversationCreatedAtRef.current = matchingConv.createdAt;
      setConversationId(matchingConv.id);
      setMessages(matchingConv.messages);
    } else {
      const freshId = createConversationId(bookId);
      conversationIdRef.current = freshId;
      conversationCreatedAtRef.current = new Date().toISOString();
      setConversationId(freshId);
      setMessages([createInitialGreeting(contextRef.current, undefined)]);
    }
  }, [activeProfileId, bookId, memoryAdapter]);

  // Refresh the opening greeting once book metadata arrives or language changes if no messages sent yet
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0]?.isGreeting
        ? [createInitialGreeting(contextRef.current, selectedLangOverride)]
        : prev,
    );
  }, [bookTitle, bookLanguage, selectedLangOverride]);

  // Manage focus smoothly on open/close
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      wasOpenRef.current = true;
      return () => clearTimeout(timer);
    }
    if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus({ preventScroll: true });
    }
    return undefined;
  }, [open]);

  // Deterministic active chat usage timer (zero AI calls).
  // Pauses immediately when closed, backgrounded, or after 2 minutes of inactivity.
  // Resets session after 15 consecutive minutes without chat activity.
  useEffect(() => {
    const isPageVisible = () =>
      typeof document === "undefined" ? true : document.visibilityState !== "hidden";

    let visible = isPageVisible();

    const syncResetIfExpired = (now: number) => {
      if (shouldResetSession(timerStateRef.current, now, reminderConfig)) {
        safetyHoldActiveRef.current = false;
        safeFollowUpTurnsRef.current = 0;
        setSafetyHoldActive(false);
        const fresh = createEmptyTimerState();
        timerStateRef.current = fresh;
        saveLexTimerState(activeProfileId, fresh);
        setTimerState(fresh);
        prevTickAtRef.current = now;
        return true;
      }
      return false;
    };

    const runTick = (forceOpen: boolean, forceVisible: boolean) => {
      const now = Date.now();
      const prev = prevTickAtRef.current;
      prevTickAtRef.current = now;
      if (syncResetIfExpired(now)) return;
      const { state: next, changed } = advanceTimerState(timerStateRef.current, {
        prevTickAt: prev,
        now,
        isOpen: forceOpen,
        isVisible: forceVisible,
        suppressReminders: isSendingRef.current || safetyHoldActiveRef.current,
        config: reminderConfig,
      });
      if (changed) {
        commitTimerState(next);
      }
    };

    // On open or resume, check idle reset first and never count closed/background time.
    const nowInit = Date.now();
    syncResetIfExpired(nowInit);
    prevTickAtRef.current = nowInit;

    const handleVisibilityChange = () => {
      const nextVisible = isPageVisible();
      if (!nextVisible && visible) {
        // Count only up to the moment the app entered background, then pause.
        if (open) runTick(true, true);
        visible = false;
      } else if (nextVisible && !visible) {
        visible = true;
        const now = Date.now();
        syncResetIfExpired(now);
        prevTickAtRef.current = now;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (!open) {
      return () => {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }

    const intervalId = window.setInterval(() => {
      runTick(true, visible);
    }, reminderConfig.tickIntervalMs);

    return () => {
      // Flush active elapsed time up to the moment the dialog closes, then stop ticking.
      if (visible) runTick(true, true);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeProfileId, reminderConfig]);

  // Track the student's current book, chapter, and reading position smoothly as they navigate.
  useEffect(() => {
    if (!(bookId > 0) || (!pageNumber && !chapterTitle)) return;
    const updated = recordReadingPosition(learningProfileRef.current, {
      bookId,
      bookTitle,
      chapterTitle,
      pageNumber,
      totalPages,
    });
    if (updated !== learningProfileRef.current) {
      learningProfileRef.current = updated;
      setLearningProfile(updated);
      memoryAdapter.saveProfile(activeProfileId, updated);
    }
  }, [bookId, bookTitle, chapterTitle, pageNumber, totalPages, activeProfileId, memoryAdapter]);

  // Keep latest message visible inside the chat log
  useEffect(() => {
    if (!open || panelView !== "chat") return;
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [messages, isSending, errorMessage, open, panelView]);

  async function requestReply(history: LexChatTurn[], baseMessages: LexMessage[], convId: string) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const reqSeq = ++requestSeqRef.current;
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 25_000);
    abortRef.current = controller;

    setIsSending(true);
    setErrorMessage(null);
    setFailedHistory(null);

    const ctx = contextRef.current;
    const notebookWords = getVocabulary()
      .filter((v) => !v.bookId || v.bookId === ctx.bookId)
      .slice(0, 6)
      .map((v) => v.word);
    const challengeContext = getCurrentChallengeContextForLex(ctx.profileId);
    const memoryPayload = {
      ...buildLexMemoryContextPayload(learningProfileRef.current, ctx.bookId, {
        currentPageNumber: ctx.pageNumber,
        currentTotalPages: ctx.totalPages,
        currentChapterTitle: ctx.chapterTitle,
        allowSpoilers,
        notebookWords,
      }),
      ...(challengeContext.earnedBadges ? { earnedBadges: challengeContext.earnedBadges } : {}),
      ...(challengeContext.activeChallenges
        ? { activeChallenges: challengeContext.activeChallenges }
        : {}),
    };

    const contextPayload = {
      bookId: ctx.bookId,
      ...(ctx.bookTitle?.trim() ? { bookTitle: ctx.bookTitle.trim().slice(0, 200) } : {}),
      ...(ctx.authors?.trim() ? { authors: ctx.authors.trim().slice(0, 200) } : {}),
      ...(ctx.bookLanguage?.trim() ? { bookLanguage: ctx.bookLanguage.trim().slice(0, 24) } : {}),
      responseLanguage: effectiveResponseLang,
      allowSpoilers,
      ...(literaryMode ? { literaryMode: true } : {}),
      ...(literaryMode && literaryLens ? { literaryLens } : {}),
      ...(ctx.chapterTitle?.trim() ? { chapterTitle: ctx.chapterTitle.trim().slice(0, 200) } : {}),
      ...(typeof ctx.pageNumber === "number" && ctx.pageNumber > 0
        ? { pageNumber: ctx.pageNumber }
        : {}),
      ...(typeof ctx.totalPages === "number" && ctx.totalPages > 0
        ? { totalPages: ctx.totalPages }
        : {}),
      ...(ctx.readerName?.trim() ? { readerName: ctx.readerName.trim().slice(0, 80) } : {}),
      memory: memoryPayload,
    };

    try {
      const response = await fetch("/api/lex-chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-MAX_LEX_HISTORY_MESSAGES),
          context: contextPayload,
        }),
      });

      let data: LexChatResponse | null = null;
      try {
        data = (await response.json()) as LexChatResponse;
      } catch {
        data = null;
      }

      if (reqSeq !== requestSeqRef.current || (controller.signal.aborted && !timedOut)) return;

      if (!response.ok || !data || !data.ok) {
        const message =
          data && !data.ok && data.message
            ? data.message
            : "Lex couldn’t reply right now. Please try again.";
        setErrorMessage(message);
        setFailedHistory(history);
        return;
      }

      const now = new Date();
      const replyMsg: LexMessage = {
        id: `lex-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        role: "lex",
        text: data.reply,
        citations: data.citations && data.citations.length > 0 ? data.citations : undefined,
        timestamp: formatClock(now),
        createdAt: now.toISOString(),
      };
      const updatedMessages = [...baseMessages, replyMsg];
      setMessages(updatedMessages);
      persistConversation(updatedMessages, convId);

      // Protect active safety conversations: never interrupt or crowd safety responses
      // with routine break reminders until normal reading chat resumes.
      if (isSafetySensitiveCategory(data.safetyCategory)) {
        safetyHoldActiveRef.current = true;
        safeFollowUpTurnsRef.current = 0;
        setSafetyHoldActive(true);
        if (timerStateRef.current.activeReminderThresholdMs !== null) {
          commitTimerState({
            ...timerStateRef.current,
            activeReminderThresholdMs: null,
            activeReminderKind: null,
          });
        }
      } else if (safetyHoldActiveRef.current) {
        safeFollowUpTurnsRef.current += 1;
        if (safeFollowUpTurnsRef.current >= 2) {
          safetyHoldActiveRef.current = false;
          safeFollowUpTurnsRef.current = 0;
          setSafetyHoldActive(false);
        }
      }

      if (data.fallbackLanguageUsed && data.unsupportedRequestedLanguage) {
        const usedLang = data.responseLanguage ?? effectiveResponseLang;
        setFallbackLangNotice(
          `“${data.unsupportedRequestedLanguage}” isn’t supported by Lex yet — replying in ${getLexLanguageName(usedLang)}.`,
        );
      } else {
        setFallbackLangNotice(null);
      }

      // Update personalized learning memory from server-extracted signals and discussed citations
      const nextProfile = applyLearningUpdate(
        learningProfileRef.current,
        data.learningUpdate ?? {},
        {
          bookId: ctx.bookId,
          bookTitle: data.bookTitle ?? ctx.bookTitle,
          chapterTitle: ctx.chapterTitle,
          pageNumber: ctx.pageNumber,
          totalPages: ctx.totalPages,
          citations: data.citations,
        },
      );
      updateProfile(nextProfile);
    } catch (err) {
      if (reqSeq !== requestSeqRef.current) return;
      if (timedOut) {
        setErrorMessage("Lex took too long to reply. Please try again.");
        setFailedHistory(history);
        return;
      }
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMessage("Couldn’t connect to Lex. Check your connection and try again.");
      setFailedHistory(history);
    } finally {
      clearTimeout(timeoutId);
      if (reqSeq === requestSeqRef.current) {
        inFlightRef.current = false;
        abortRef.current = null;
        setIsSending(false);
      }
    }
  }

  function handleSend() {
    if (inFlightRef.current || isSending) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    const clamped = trimmed.slice(0, MAX_LEX_MESSAGE_CHARS);
    const now = new Date();
    const userMsg: LexMessage = {
      id: `user-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      text: clamped,
      timestamp: formatClock(now),
      createdAt: now.toISOString(),
    };
    const nextMessages = [...messages, userMsg];
    const activeConvId = conversationIdRef.current;
    setMessages(nextMessages);
    setDraft("");
    setPanelView("chat");
    persistConversation(nextMessages, activeConvId);
    noteChatActivity(true);
    inputRef.current?.focus();
    void requestReply(toRequestHistory(nextMessages), nextMessages, activeConvId);
  }

  function handleRetry() {
    if (!failedHistory || inFlightRef.current || isSending) return;
    void requestReply(failedHistory, messages, conversationIdRef.current);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    handleSend();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleNewConversation() {
    cancelPendingRequest();
    const freshId = createConversationId(contextRef.current.bookId);
    conversationIdRef.current = freshId;
    conversationCreatedAtRef.current = new Date().toISOString();
    setConversationId(freshId);
    setMessages([createInitialGreeting(contextRef.current, selectedLangOverride)]);
    setExpandedCitations({});
    setDraft("");
    setErrorMessage(null);
    setFailedHistory(null);
    setPanelView("chat");
    setConfirmClearHistory(false);
    safetyHoldActiveRef.current = false;
    safeFollowUpTurnsRef.current = 0;
    setSafetyHoldActive(false);
    noteChatActivity(false);
    inputRef.current?.focus();
  }

  function handleSelectSavedConversation(record: LexConversationRecord) {
    cancelPendingRequest();
    conversationIdRef.current = record.id;
    conversationCreatedAtRef.current = record.createdAt;
    setConversationId(record.id);
    setMessages(record.messages);
    setExpandedCitations({});
    setErrorMessage(null);
    setFailedHistory(null);
    setPanelView("chat");
    setConfirmClearHistory(false);
  }

  function handleClearHistoryConfirmed() {
    cancelPendingRequest();
    memoryAdapter.clearConversations(activeProfileId);
    savedConversationsRef.current = [];
    setSavedConversations([]);
    const freshId = createConversationId(contextRef.current.bookId);
    conversationIdRef.current = freshId;
    conversationCreatedAtRef.current = new Date().toISOString();
    setConversationId(freshId);
    setMessages([createInitialGreeting(contextRef.current, selectedLangOverride)]);
    setExpandedCitations({});
    setErrorMessage(null);
    setFailedHistory(null);
    setConfirmClearHistory(false);
    safetyHoldActiveRef.current = false;
    safeFollowUpTurnsRef.current = 0;
    setSafetyHoldActive(false);
  }

  function handleResetMemoryConfirmed() {
    const fresh = memoryAdapter.resetProfile(activeProfileId);
    learningProfileRef.current = fresh;
    setLearningProfile(fresh);
    setConfirmResetMemory(false);
  }

  function handleLevelChange(nextLevel: LexExplanationLevel) {
    updateProfile({
      ...learningProfileRef.current,
      preferredLevel: nextLevel,
      updatedAt: new Date().toISOString(),
    });
  }

  function handleStyleChange(nextStyle: LexExplanationStyle) {
    updateProfile({
      ...learningProfileRef.current,
      preferredStyle: nextStyle,
      updatedAt: new Date().toISOString(),
    });
  }

  const effectiveLevel = resolveEffectiveExplanationLevel(learningProfile);
  const contextMetaParts: string[] = [];
  if (chapterTitle?.trim()) contextMetaParts.push(chapterTitle.trim());
  if (typeof pageNumber === "number" && typeof totalPages === "number" && totalPages > 0) {
    contextMetaParts.push(`Page ${pageNumber} of ${totalPages}`);
  }

  const currentBookMemory = learningProfile.booksDiscussed.find((b) => b.bookId === bookId);
  const visibleDiscussedPassages = (currentBookMemory?.discussedPassages ?? [])
    .filter((p) => allowSpoilers || typeof pageNumber !== "number" || p.pageNumber <= pageNumber)
    .slice(0, 5);
  const hasSavedMemoryItems =
    learningProfile.struggledVocabulary.length > 0 ||
    learningProfile.understoodConcepts.length > 0 ||
    learningProfile.booksDiscussed.length > 0;

  return (
    <>
      {!open && !hiddenByOverlay && (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open Lex reading companion"
          aria-expanded={open}
          title="Ask Lex"
          className={cn(
            "fixed bottom-20 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card shadow-[var(--shadow-soft)] transition duration-150 sm:bottom-24 sm:right-6",
            "hover:scale-105 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "motion-reduce:transition-none motion-reduce:hover:scale-100",
          )}
        >
          <Lex bob={false} className="h-9 w-9" />
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby={headingId}
          onPointerDown={() => noteChatActivity(false)}
          className={cn(
            "fixed inset-x-3 bottom-3 z-30 flex max-h-[min(36rem,calc(100dvh-2rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-2xl",
            "sm:inset-x-auto sm:bottom-20 sm:right-6 sm:h-[min(36rem,calc(100dvh-7rem))] sm:w-[min(24.5rem,calc(100vw-2rem))]",
            "motion-safe:animate-pop",
          )}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/70">
                <Lex bob={false} className="h-9 w-9" />
              </div>
              <div className="min-w-0">
                <h2
                  id={headingId}
                  className="font-display text-base font-bold leading-tight text-foreground"
                >
                  Lex
                </h2>
                <p className="truncate text-xs text-muted-foreground">
                  Reading companion
                  {bookTitle?.trim() ? ` · ${bookTitle.trim()}` : ""}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setPanelView((v) => (v === "history" ? "chat" : "history"));
                  setConfirmClearHistory(false);
                  setConfirmResetMemory(false);
                }}
                aria-pressed={panelView === "history"}
                aria-label="Conversation history and learning settings"
                title="History & learning"
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  panelView === "history"
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <History className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={handleNewConversation}
                aria-label="New conversation"
                title="New conversation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close Lex companion"
                title="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="shrink-0 space-y-1.5 border-b border-border/70 bg-muted/40 px-4 py-1.5 text-[11px] text-muted-foreground">
            {contextMetaParts.length > 0 && (
              <p className="truncate">{contextMetaParts.join(" · ")}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <label className="inline-flex min-w-0 items-center gap-1">
                <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <select
                  aria-label="Lex response language"
                  value={effectiveResponseLang}
                  onChange={(e) => {
                    setSelectedLangOverride(e.target.value as LexResponseLanguage);
                    setFallbackLangNotice(null);
                  }}
                  className="max-w-[7.5rem] cursor-pointer truncate bg-transparent text-[11px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {LEX_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex min-w-0 items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <select
                  aria-label="Explanation level"
                  value={learningProfile.preferredLevel}
                  onChange={(e) => handleLevelChange(e.target.value as LexExplanationLevel)}
                  className="max-w-[6.5rem] cursor-pointer truncate bg-transparent text-[11px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {LEX_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                aria-pressed={literaryMode}
                aria-label={
                  literaryMode
                    ? "Literary Exploration mode enabled"
                    : "Enable Literary Exploration mode"
                }
                title={
                  literaryMode
                    ? "Literary Exploration mode is on — click to switch back to regular chat"
                    : "Explore characters, themes, symbolism, figurative language, and context"
                }
                onClick={() => setLiteraryMode((prev) => !prev)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                  literaryMode ? "text-primary" : "text-muted-foreground",
                )}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>Explore</span>
              </button>

              <button
                type="button"
                aria-pressed={!allowSpoilers}
                aria-label={allowSpoilers ? "Allow spoilers enabled" : "Spoiler protection enabled"}
                title={
                  allowSpoilers
                    ? "Spoilers are allowed — click to protect later chapters"
                    : "Spoiler protection is on — click to allow spoilers"
                }
                onClick={() => setAllowSpoilers((prev) => !prev)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                  !allowSpoilers ? "text-primary" : "text-muted-foreground",
                )}
              >
                {!allowSpoilers ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
                )}
                <span>{!allowSpoilers ? "No spoilers" : "Spoilers on"}</span>
              </button>
            </div>
            {literaryMode && panelView === "chat" && (
              <div
                className="space-y-1.5 border-t border-border/50 pt-1.5"
                role="region"
                aria-label="Literary Exploration topics"
              >
                <div className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                  {LEX_LITERARY_LENSES.map((lens) => {
                    const active = literaryLens === lens.id;
                    return (
                      <button
                        key={lens.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setLiteraryLens((prev) => (prev === lens.id ? undefined : lens.id))
                        }
                        className={cn(
                          "shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground/80 hover:border-primary/50 hover:text-primary",
                        )}
                      >
                        {lens.shortLabel}
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const selectedOpt = getLexLiteraryLensOption(literaryLens);
                  return (
                    <div className="flex items-center justify-between gap-2 text-[10px] leading-snug text-muted-foreground">
                      <span className="truncate">
                        {selectedOpt
                          ? `${selectedOpt.label}: ${selectedOpt.description}`
                          : "Literary mode: evidence first, then clues and your own take."}
                      </span>
                      {selectedOpt && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraft(
                              buildLiteraryStarterPrompt(selectedOpt.id, chapterTitle, pageNumber),
                            );
                            inputRef.current?.focus();
                          }}
                          className="shrink-0 font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          Use prompt
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            {(unsupportedBookLanguage || fallbackLangNotice) && (
              <p className="text-[10px] leading-snug text-muted-foreground">
                {fallbackLangNotice ??
                  `This book’s language (${unsupportedBookLanguage}) isn’t supported by Lex yet — defaulting to English.`}
              </p>
            )}
          </div>

          {panelView === "history" ? (
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-sm">
              {/* Learning preferences */}
              <div className="space-y-2.5 border-b border-border/70 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Learning preferences
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPanelView("chat")}
                    className="text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    Back to chat
                  </button>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-foreground/90">Explanation style</span>
                  <select
                    aria-label="Preferred explanation style"
                    value={learningProfile.preferredStyle}
                    onChange={(e) => handleStyleChange(e.target.value as LexExplanationStyle)}
                    className="rounded-lg border border-input bg-background px-2 py-1 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {LEX_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <p className="text-[11px] leading-snug text-muted-foreground">
                  {learningProfile.preferredLevel === "auto"
                    ? `Current adaptive level: ${formatLevelLabel(effectiveLevel)} (adjusts gradually from your chats).`
                    : `Using your chosen level: ${formatLevelLabel(effectiveLevel)}.`}
                </p>
              </div>

              {/* What Lex remembers */}
              <div className="space-y-2 border-b border-border/70 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    What Lex remembers
                  </h3>
                  {hasSavedMemoryItems && !confirmResetMemory && (
                    <button
                      type="button"
                      onClick={() => setConfirmResetMemory(true)}
                      className="text-[11px] font-medium text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      Reset memory
                    </button>
                  )}
                </div>

                {confirmResetMemory && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                    <span className="text-destructive">Reset Lex learning memory?</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetMemory(false)}
                        className="font-medium text-foreground hover:underline"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleResetMemoryConfirmed}
                        className="font-bold text-destructive hover:underline"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {!hasSavedMemoryItems ? (
                  <p className="text-xs text-muted-foreground">
                    As you chat, Lex will remember tricky words, concepts you understand, and
                    chapters you’ve explored — stored only on this device.
                  </p>
                ) : (
                  <div className="space-y-2 text-xs leading-snug">
                    {currentBookMemory?.lastPageNumber && (
                      <p>
                        <span className="font-semibold text-foreground">Reading position: </span>
                        <span className="text-muted-foreground">
                          {currentBookMemory.lastChapterTitle
                            ? `${currentBookMemory.lastChapterTitle} · `
                            : ""}
                          Page {currentBookMemory.lastPageNumber}
                          {currentBookMemory.totalPages
                            ? ` of ${currentBookMemory.totalPages} (${Math.min(
                                100,
                                Math.max(
                                  1,
                                  Math.round(
                                    (currentBookMemory.lastPageNumber /
                                      currentBookMemory.totalPages) *
                                      100,
                                  ),
                                ),
                              )}%)`
                            : ""}
                        </span>
                      </p>
                    )}
                    {visibleDiscussedPassages.length > 0 && (
                      <div>
                        <span className="font-semibold text-foreground">Passages discussed: </span>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {visibleDiscussedPassages.map((p) => (
                            <button
                              key={`${p.pageNumber}:${p.label}`}
                              type="button"
                              disabled={!onJumpToPage}
                              onClick={() => {
                                onJumpToPage?.(p.pageNumber - 1);
                                setPanelView("chat");
                              }}
                              className={cn(
                                "rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors",
                                onJumpToPage && "hover:border-primary/50 hover:text-primary",
                              )}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {learningProfile.struggledVocabulary.length > 0 && (
                      <p>
                        <span className="font-semibold text-foreground">Words practiced: </span>
                        <span className="text-muted-foreground">
                          {learningProfile.struggledVocabulary
                            .slice(0, 8)
                            .map((w) => (w.resolved ? `${w.word} ✓` : w.word))
                            .join(", ")}
                        </span>
                      </p>
                    )}
                    {learningProfile.understoodConcepts.length > 0 && (
                      <p>
                        <span className="font-semibold text-foreground">Concepts shown: </span>
                        <span className="text-muted-foreground">
                          {learningProfile.understoodConcepts
                            .slice(0, 6)
                            .map((c) => (c.evidenceCount >= 2 ? `${c.concept} ★` : c.concept))
                            .join(", ")}
                        </span>
                      </p>
                    )}
                    {learningProfile.booksDiscussed.some((b) => b.discussionCount > 0) && (
                      <p>
                        <span className="font-semibold text-foreground">Books discussed: </span>
                        <span className="text-muted-foreground">
                          {learningProfile.booksDiscussed
                            .filter((b) => b.discussionCount > 0)
                            .slice(0, 5)
                            .map((b) =>
                              b.chaptersDiscussed.length > 0
                                ? `${b.bookTitle} (${b.chaptersDiscussed.length} ch.)`
                                : b.bookTitle,
                            )
                            .join(", ")}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Saved conversation history */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Saved conversations ({savedConversations.length})
                  </h3>
                  {savedConversations.length > 0 && !confirmClearHistory && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      aria-label="Clear saved Lex conversation history"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden />
                      <span>Clear history</span>
                    </button>
                  )}
                </div>

                {confirmClearHistory && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                    <span className="text-destructive">Delete all saved Lex chats?</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="font-medium text-foreground hover:underline"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleClearHistoryConfirmed}
                        className="font-bold text-destructive hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}

                {savedConversations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No saved conversations yet.</p>
                ) : (
                  <ul className="divide-y divide-border/60 rounded-xl border border-border/70 bg-background/60">
                    {savedConversations.map((conv) => {
                      const isActive = conv.id === conversationId;
                      return (
                        <li key={conv.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectSavedConversation(conv)}
                            className={cn(
                              "flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring",
                              isActive && "bg-primary/5",
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {conv.title}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {conv.bookTitle || `Book #${conv.bookId}`}
                                {conv.chapterTitle ? ` · ${conv.chapterTitle}` : ""}
                              </p>
                            </div>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {formatRelativeDate(conv.updatedAt)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            /* Chat messages */
            <div
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-label="Conversation with Lex"
              onScroll={() => noteChatActivity(false)}
              className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5"
            >
              {messages.map((msg) => {
                const isLex = msg.role === "lex";
                return (
                  <div
                    key={msg.id}
                    className={cn("flex items-end gap-2", isLex ? "justify-start" : "justify-end")}
                  >
                    {isLex && (
                      <Lex
                        bob={false}
                        className="mb-0.5 h-7 w-7 shrink-0 rounded-full bg-secondary/60 p-0.5"
                      />
                    )}
                    <div
                      className={cn(
                        "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                        isLex
                          ? "rounded-bl-sm bg-secondary/65 text-secondary-foreground"
                          : "rounded-br-sm bg-primary text-primary-foreground",
                      )}
                    >
                      <p dir={effectiveDir} className="whitespace-pre-wrap break-words">
                        {msg.text}
                      </p>
                      {isLex && msg.citations && msg.citations.length > 0 && (
                        <div className="mt-2 border-t border-border/50 pt-1.5">
                          <button
                            type="button"
                            aria-expanded={Boolean(expandedCitations[msg.id])}
                            onClick={() =>
                              setExpandedCitations((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <span>Passages checked ({msg.citations.length})</span>
                            {expandedCitations[msg.id] ? (
                              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            )}
                          </button>
                          {expandedCitations[msg.id] && (
                            <ul className="mt-1.5 divide-y divide-border/40 text-[11px] leading-snug text-muted-foreground">
                              {msg.citations.map((citation, cIdx) => (
                                <li
                                  key={`${msg.id}-c-${cIdx}`}
                                  className="py-1.5 first:pt-0 last:pb-0"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="font-semibold text-foreground/85">
                                      {citation.label}
                                    </span>
                                    {onJumpToPage && (
                                      <button
                                        type="button"
                                        onClick={() => onJumpToPage(citation.pageNumber - 1)}
                                        className="shrink-0 font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                                      >
                                        Go to p. {citation.pageNumber}
                                      </button>
                                    )}
                                  </div>
                                  {citation.excerpt && (
                                    <p dir="auto" className="mt-0.5 italic text-muted-foreground">
                                      “{citation.excerpt}”
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                      {msg.timestamp && (
                        <p
                          className={cn(
                            "mt-1 text-[11px]",
                            isLex ? "text-muted-foreground" : "text-primary-foreground/80",
                          )}
                        >
                          {msg.timestamp}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              {isSending && (
                <div
                  className="flex items-end justify-start gap-2"
                  role="status"
                  aria-live="polite"
                >
                  <Lex
                    bob={false}
                    className="mb-0.5 h-7 w-7 shrink-0 rounded-full bg-secondary/60 p-0.5"
                  />
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-secondary/65 px-3.5 py-2.5 text-sm text-secondary-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
                    <span>Lex is thinking…</span>
                  </div>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
                >
                  <p className="leading-snug">{errorMessage}</p>
                  {failedHistory && (
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={isSending}
                      className="mt-1.5 font-bold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}

          {panelView === "chat" &&
            !safetyHoldActive &&
            !isSending &&
            timerState.activeReminderThresholdMs !== null &&
            timerState.activeReminderKind !== null && (
              <LexUsageReminderCard
                kind={timerState.activeReminderKind}
                thresholdMs={timerState.activeReminderThresholdMs}
                language={effectiveResponseLang}
                config={reminderConfig}
                onBackToReading={handleBackToReading}
                onContinueChatting={handleContinueChatting}
              />
            )}

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-border bg-card px-3 py-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                maxLength={MAX_LEX_MESSAGE_CHARS}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  noteChatActivity(false);
                }}
                onKeyDown={(e) => {
                  noteChatActivity(false);
                  handleKeyDown(e);
                }}
                placeholder={
                  literaryMode
                    ? literaryLens
                      ? `Explore ${getLexLiteraryLensOption(literaryLens)?.shortLabel.toLowerCase() ?? "literature"} with Lex…`
                      : "Explore this scene with Lex…"
                    : "Ask Lex about this chapter…"
                }
                aria-label="Message Lex"
                dir={effectiveDir}
                disabled={isSending}
                className="max-h-24 min-h-10 flex-1 resize-none rounded-2xl border border-input bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!draft.trim() || isSending}
                aria-label={isSending ? "Sending message" : "Send message"}
                title={isSending ? "Sending…" : "Send message"}
                className="h-10 w-10 shrink-0 rounded-full"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="h-4 w-4" aria-hidden />
                )}
              </Button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
