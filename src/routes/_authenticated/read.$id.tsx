import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookMarked,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  HardDrive,
  HelpCircle,
  Highlighter,
  Info,
  Languages,
  List,
  Loader2,
  NotebookPen,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { accountClient as supabase } from "@/lib/account-client";
import { BookInfoContent } from "@/components/BookInfoContent";
import { LexCompanion } from "@/components/LexCompanion";
import { ReadingAccessibilityPanel } from "@/components/ReadingAccessibilityPanel";
import { clearCachedBookText, loadClientBookText } from "@/lib/book-text-client";
import { paginate } from "@/lib/paginate";
import { authorsOf, coverOf, fetchBook, primaryGenre } from "@/lib/gutendex";
import { celebrate, rpc, setShelf, useProfile, useRefreshMe, useRules } from "@/hooks/use-data";
import { useBackNavigation } from "@/hooks/use-back-navigation";
import { useOfflineBooks, useOfflineSyncBootstrap, useOnlineStatus } from "@/hooks/use-offline";
import {
  checkOfflineEligibility,
  formatByteSize,
  getLocalReadingPosition,
  markReadingPositionSynced,
  saveLocalReadingPosition,
} from "@/lib/offline-books";
import { EmptyState, Spinner } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { normalizeTitle } from "@/lib/book-display";
import { isHeading, plainText, toSegments } from "@/lib/text-format";
import { type ChineseScript, containsChinese, convertChineseText } from "@/lib/chinese-convert";
import {
  applyReducedMotionToDocument,
  createBookAnnotation,
  DEFAULT_READING_ACCESSIBILITY,
  deleteBookAnnotation,
  getBookAnnotations,
  getQuizHistory,
  getSavedBilingualSettings,
  getSavedChineseScript,
  getSavedReadingAccessibility,
  getSavedTtsSettings,
  getTtsResumePosition,
  hasSavedVocabWord,
  markBookChaptersCompleted,
  READING_A11Y_CHANGE_EVENT,
  recordChapterRead,
  resetReadingAccessibility,
  saveBilingualSettings,
  saveChineseScript,
  saveQuizAttempt,
  saveReadingAccessibility,
  saveTtsResumePosition,
  saveTtsSettings,
  saveVocabularyWord,
  updateBookAnnotation,
  type ReadingAccessibilitySettings,
  type TtsResumePosition,
} from "@/lib/guest-store";
import {
  buildAnnotatedRuns,
  getHighlightStyle,
  getParagraphHighlights,
  HIGHLIGHT_COLOR_OPTIONS,
  type AnnotatedRun,
  type BookAnnotation,
  type HighlightColor,
} from "@/lib/annotations";
import {
  BILINGUAL_LANGUAGES,
  getBilingualLanguageLabel,
  normalizeTranslateLang,
  pickDefaultTargetLang,
  sliceAnnotatedRunsForRange,
  type BilingualLayoutMode,
} from "@/lib/bilingual";
import {
  extractPageSentences,
  formatFilteredVoiceOptions,
  getLanguageAutonym,
  mapBookLanguageToBcp47,
  selectBestVoice,
  TTS_SPEED_OPTIONS,
  type PageSentence,
} from "@/lib/tts";
import { generateChapterQuiz, type ChapterQuiz } from "@/lib/chapter-quiz";
import type { WordResult } from "@/lib/lex";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/read/$id")({
  validateSearch: (search: Record<string, unknown>) => ({
    page:
      typeof search.page === "number"
        ? search.page
        : typeof search.page === "string" && /^\d+$/.test(search.page)
          ? Number(search.page)
          : undefined,
    highlight: typeof search.highlight === "string" ? search.highlight : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Reading — Bibliosaurus" },
      { property: "og:title", content: "Reading — Bibliosaurus" },
      { name: "description", content: "Read your book with Lex." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Read your book with Lex." },
    ],
  }),
  component: Reader,
});

function mapBookLangToLex(langs?: string[]): string {
  const first = (langs?.[0] ?? "en").toLowerCase().replace(/_/g, "-");
  if (first === "zh-tw" || first === "zh-hk" || first.startsWith("zh-hant")) return "zh-TW";
  if (first === "zh" || first.startsWith("zh-hans") || first === "zh-cn") return "zh-CN";
  if (["en", "es", "fr", "de", "it", "pt", "ja", "ko", "ar", "hi", "ru"].includes(first)) {
    return first;
  }
  return "en";
}

function speakWord(word: string, langCode = "en-US") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    toast("Audio pronunciation is not supported in this browser.");
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = langCode;
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    toast("Audio pronunciation unavailable right now.");
  }
}

function findSentenceContaining(paragraph: string, word: string): string | undefined {
  const sentences = paragraph.split(/(?<=[.!?。！？])\s+/);
  const found = sentences.find((s) => s.toLowerCase().includes(word.toLowerCase()));
  return found?.trim().slice(0, 220);
}

const CLICKABLE_WORD_RE = /(\p{Script=Han}|[\p{L}][\p{L}'’-]{1,40})/gu;

function hasNonCollapsedSelection(): boolean {
  if (typeof window === "undefined") return false;
  const sel = window.getSelection();
  return Boolean(sel && !sel.isCollapsed && sel.toString().trim().length > 0);
}

type PendingSelection = {
  startParagraph: number;
  startOffset: number;
  endParagraph: number;
  endOffset: number;
  quote: string;
  top: number;
  left: number;
  language?: string | undefined;
  isTranslation?: boolean | undefined;
  sentenceIndex?: number | undefined;
};

function findSelectableParaEl(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  return el?.closest<HTMLElement>("[data-para-idx]") ?? null;
}

function getBlockScope(el: HTMLElement) {
  const paraIdx = Number(el.dataset.paraIdx);
  const segOffset = Number(el.dataset.segOffset ?? "0");
  const isTranslation = el.dataset.isTranslation === "true";
  const lang = el.dataset.lang || undefined;
  const rawSentIdx = el.dataset.sentIdx;
  const sentenceIndex =
    rawSentIdx !== undefined && rawSentIdx !== "" && Number.isInteger(Number(rawSentIdx))
      ? Number(rawSentIdx)
      : undefined;
  return {
    paraIdx,
    segOffset: Number.isFinite(segOffset) && segOffset > 0 ? segOffset : 0,
    isTranslation,
    lang,
    sentenceIndex,
  };
}

function captureArticleSelection(articleEl: HTMLElement | null): PendingSelection | null {
  if (!articleEl || typeof window === "undefined") return null;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const rawRange = sel.getRangeAt(0);
  if (!articleEl.contains(rawRange.startContainer) || !articleEl.contains(rawRange.endContainer)) {
    return null;
  }

  let startEl = findSelectableParaEl(rawRange.startContainer);
  let endEl = findSelectableParaEl(rawRange.endContainer);
  if (!startEl || !endEl) return null;

  let range = rawRange;
  let startScope = getBlockScope(startEl);
  let endScope = getBlockScope(endEl);

  if (!Number.isInteger(startScope.paraIdx) || !Number.isInteger(endScope.paraIdx)) return null;

  // Prevent a drag that crosses between original and translated blocks (or different
  // languages/translated sentences) from corrupting character offsets or mixing text.
  const sameScope =
    startScope.isTranslation === endScope.isTranslation &&
    startScope.lang === endScope.lang &&
    (!startScope.isTranslation || startScope.sentenceIndex === endScope.sentenceIndex);

  if (!sameScope) {
    const anchorEl = findSelectableParaEl(sel.anchorNode);
    const keepEl = anchorEl && articleEl.contains(anchorEl) ? anchorEl : startEl;
    const clamped = document.createRange();
    if (keepEl === startEl) {
      clamped.setStart(rawRange.startContainer, rawRange.startOffset);
      clamped.setEnd(keepEl, keepEl.childNodes.length);
    } else if (keepEl === endEl) {
      clamped.setStart(keepEl, 0);
      clamped.setEnd(rawRange.endContainer, rawRange.endOffset);
    } else {
      clamped.selectNodeContents(keepEl);
    }
    range = clamped;
    startEl = keepEl;
    endEl = keepEl;
    startScope = getBlockScope(keepEl);
    endScope = startScope;
  }

  // For sentence-level original text, each sentence has its own [data-para-idx] with
  // data-seg-offset; if the selection spans across two original sentences in the same
  // paragraph, both offsets map into the same paragraph coordinate space cleanly.
  const preStart = document.createRange();
  preStart.selectNodeContents(startEl);
  preStart.setEnd(range.startContainer, range.startOffset);
  const rawStartOffset = startScope.segOffset + preStart.toString().length;

  const preEnd = document.createRange();
  preEnd.selectNodeContents(endEl);
  preEnd.setEnd(range.endContainer, range.endOffset);
  const rawEndOffset = endScope.segOffset + preEnd.toString().length;

  const reversed =
    startScope.paraIdx > endScope.paraIdx ||
    (startScope.paraIdx === endScope.paraIdx && rawStartOffset > rawEndOffset);

  const startParagraph = reversed ? endScope.paraIdx : startScope.paraIdx;
  const startOffset = reversed ? rawEndOffset : rawStartOffset;
  const endParagraph = reversed ? startScope.paraIdx : endScope.paraIdx;
  const endOffset = reversed ? rawStartOffset : rawEndOffset;

  const quote = range.toString().replace(/\s+/gu, " ").trim();
  if (!quote) return null;

  const rect = range.getBoundingClientRect();
  const toolbarWidth = Math.min(window.innerWidth - 24, 340);
  const top =
    rect.top > 84
      ? Math.max(12, rect.top - 56)
      : Math.min(window.innerHeight - 96, Math.max(12, rect.bottom + 12));
  const left = Math.max(
    12,
    Math.min(window.innerWidth - toolbarWidth - 12, rect.left + rect.width / 2 - toolbarWidth / 2),
  );

  return {
    startParagraph,
    startOffset,
    endParagraph,
    endOffset,
    quote: quote.slice(0, 600),
    top,
    left,
    language: startScope.lang,
    isTranslation: startScope.isTranslation,
    sentenceIndex: startScope.sentenceIndex,
  };
}

function Reader() {
  const bookId = Number(Route.useParams().id);
  const search = Route.useSearch();
  const back = useBackNavigation();
  const meta = useQuery({
    queryKey: ["gutendex-book", bookId],
    queryFn: () => fetchBook(bookId),
    staleTime: 3600_000,
  });
  const text = useQuery({
    queryKey: ["book-text", bookId],
    queryFn: () => loadClientBookText(bookId),
    staleTime: Infinity,
  });
  const paged = useMemo(() => (text.data?.ok ? paginate(text.data.text) : null), [text.data]);
  const { data: rules } = useRules();
  const { data: profile } = useProfile();
  const refresh = useRefreshMe();
  const isOnline = useOnlineStatus();
  const { savingBookId, isOffline, saveOffline, removeOffline } = useOfflineBooks();
  useOfflineSyncBootstrap(refresh);
  const [page, setPage] = useState<number | null>(null);
  const [readingA11y, setReadingA11y] = useState<ReadingAccessibilitySettings>(
    DEFAULT_READING_ACCESSIBILITY,
  );
  const [a11yOpen, setA11yOpen] = useState(false);
  const a11yTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [zhScript, setZhScript] = useState<ChineseScript>("original");

  const font = readingA11y.fontSize;
  const width = readingA11y.textWidth;
  const marginPx = readingA11y.marginPx;
  const lh = readingA11y.lineSpacing;
  const theme = readingA11y.theme;
  const readerFont = readingA11y.fontFamily;
  const reducedMotion = readingA11y.reducedMotion;
  const highlightCurrentSentence = readingA11y.highlightCurrentSentence;

  const updateReadingA11y = (patch: Partial<ReadingAccessibilitySettings>) => {
    const next = saveReadingAccessibility(patch);
    setReadingA11y(next);
  };

  const handleResetReadingA11y = () => {
    const next = resetReadingAccessibility();
    setReadingA11y(next);
    toast.success("Reading accessibility settings reset to defaults.");
  };

  useEffect(() => {
    setZhScript(getSavedChineseScript());
    const savedA11y = getSavedReadingAccessibility();
    setReadingA11y(savedA11y);
    applyReducedMotionToDocument(savedA11y.reducedMotion);

    const onA11yChange = (e: Event) => {
      const detail = (e as CustomEvent<ReadingAccessibilitySettings>).detail;
      if (detail) setReadingA11y(detail);
    };
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === "bibliosaurus:reading-accessibility:v1" ||
        e.key === "bibliosaurus:reader-font:v1"
      ) {
        const refreshed = getSavedReadingAccessibility();
        setReadingA11y(refreshed);
        applyReducedMotionToDocument(refreshed.reducedMotion);
      }
    };
    window.addEventListener(READING_A11Y_CHANGE_EVENT, onA11yChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(READING_A11Y_CHANGE_EVENT, onA11yChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // Keep toast notifications aligned with the active reader theme only while reading.
  useEffect(() => {
    document.body.dataset.activeReaderTheme = theme;
    return () => {
      delete document.body.dataset.activeReaderTheme;
    };
  }, [theme]);

  const isChineseBook = useMemo(() => {
    if (meta.data?.languages?.some((l) => l.toLowerCase().startsWith("zh"))) return true;
    return text.data?.ok ? containsChinese(text.data.text.slice(0, 6000)) : false;
  }, [meta.data, text.data]);

  // Lex Vocabulary Assistant state
  const [selectedWord, setSelectedWord] = useState<{
    word: string;
    contextSentence?: string;
    isChineseChar: boolean;
  } | null>(null);
  const [lexLoading, setLexLoading] = useState(false);
  const [lexResult, setLexResult] = useState<WordResult | null>(null);
  const [wordSaved, setWordSaved] = useState(false);

  // Interactive Chapter Quiz state
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizData, setQuizData] = useState<ChapterQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<{
    score: number;
    total: number;
    passed: boolean;
    energyEarned: number;
    eggsEarned: number;
  } | null>(null);
  const [quizHistory, setQuizHistory] = useState<ReturnType<typeof getQuizHistory>>({});

  // Highlights & Personal Annotations state
  const articleRef = useRef<HTMLElement | null>(null);
  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [activeAnnotation, setActiveAnnotation] = useState<BookAnnotation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesColorFilter, setNotesColorFilter] = useState<"all" | HighlightColor>("all");
  const [notesOnlyWithText, setNotesOnlyWithText] = useState(false);
  const [notesSearch, setNotesSearch] = useState("");
  const [scrollToAnnotationId, setScrollToAnnotationId] = useState<string | null>(
    search.highlight ?? null,
  );

  // Optional Text-to-Speech (Read Aloud) state — collapsed & silent unless user opens/starts it
  const [ttsSupported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window,
  );
  const [ttsOpen, setTtsOpen] = useState(false);
  const [ttsStatus, setTtsStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsVoiceURI, setTtsVoiceURI] = useState<string | null>(null);
  const [ttsAutoTurn, setTtsAutoTurn] = useState(true);
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsSentenceIdx, setTtsSentenceIdx] = useState(0);
  const [savedTtsResume, setSavedTtsResume] = useState<TtsResumePosition | null>(null);
  const ttsTokenRef = useRef(0);
  const ttsPendingAutoPlayRef = useRef(false);
  const ttsResumeTargetIdxRef = useRef<number | null>(null);
  const ttsAutoTurnRef = useRef(true);
  const ttsRateRef = useRef(1);
  const ttsVoiceURIRef = useRef<string | null>(null);

  useEffect(() => {
    ttsAutoTurnRef.current = ttsAutoTurn;
  }, [ttsAutoTurn]);
  useEffect(() => {
    ttsRateRef.current = ttsRate;
  }, [ttsRate]);
  useEffect(() => {
    ttsVoiceURIRef.current = ttsVoiceURI;
  }, [ttsVoiceURI]);

  useEffect(() => {
    const saved = getSavedTtsSettings();
    setTtsRate(saved.rate);
    setTtsVoiceURI(saved.voiceURI);
    setTtsAutoTurn(saved.autoTurnPage);
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      setTtsVoices(synth.getVoices());
    };
    loadVoices();
    synth.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, [ttsSupported]);

  useEffect(() => {
    setQuizHistory(getQuizHistory());
    setAnnotations(getBookAnnotations(bookId));
    setPendingSelection(null);
    setActiveAnnotation(null);
    setSavedTtsResume(getTtsResumePosition(bookId));
    ttsTokenRef.current += 1;
    ttsPendingAutoPlayRef.current = false;
    setTtsStatus("idle");
    setTtsSentenceIdx(0);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [bookId]);

  useEffect(() => {
    return () => {
      ttsTokenRef.current += 1;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Optional Bilingual Reading Mode state — strictly off unless student opts in
  const [bilingualOpen, setBilingualOpen] = useState(false);
  const [bilingualLayout, setBilingualLayout] = useState<BilingualLayoutMode>("side-by-side");
  const [bilingualTargetLang, setBilingualTargetLang] = useState<string>("es");
  const [bilingualHideTranslations, setBilingualHideTranslations] = useState(false);
  const [bilingualCache, setBilingualCache] = useState<Record<string, string[]>>({});
  const [bilingualLoading, setBilingualLoading] = useState(false);
  const [bilingualError, setBilingualError] = useState<string | null>(null);
  const [bilingualRetryNonce, setBilingualRetryNonce] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const [lexCompanionOpen, setLexCompanionOpen] = useState(false);

  useEffect(() => {
    const saved = getSavedBilingualSettings();
    setBilingualLayout(saved.layoutMode);
    setBilingualTargetLang(saved.targetLang);
  }, []);

  const session = useRef<{
    id: string | null;
    active: number;
    pages: Set<number>;
    lastAct: number;
  }>({ id: null, active: 0, pages: new Set(), lastAct: Date.now() });
  const [activeSec, setActiveSec] = useState(0);

  // Resume position (prefer explicit ?page= search param, then newest of local offline & remote progress)
  useEffect(() => {
    if (!paged || page !== null) return;
    if (search.page !== undefined) {
      setPage(Math.max(0, Math.min(search.page, paged.pages.length - 1)));
      return;
    }
    const localPos = getLocalReadingPosition(bookId);
    if (!isOnline) {
      setPage(Math.min(localPos?.page ?? 0, paged.pages.length - 1));
      return;
    }
    supabase
      .from("reading_progress")
      .select("page, last_read_at")
      .eq("book_id", bookId)
      .maybeSingle()
      .then(({ data }) => {
        const remoteMs = data?.last_read_at ? Date.parse(data.last_read_at) : 0;
        const localMs = localPos?.last_read_at ? Date.parse(localPos.last_read_at) : 0;
        const chosenPage =
          localPos && localMs > remoteMs ? localPos.page : (data?.page ?? localPos?.page ?? 0);
        setPage(Math.min(Math.max(0, chosenPage), paged.pages.length - 1));
      })
      .catch(() => {
        setPage(Math.min(localPos?.page ?? 0, paged.pages.length - 1));
      });
  }, [paged, page, bookId, search.page, isOnline]);

  // Start session, mark as reading
  useEffect(() => {
    if (!meta.data || !paged) return;
    const b = meta.data;
    let cancelled = false;
    rpc<string>("start_reading_session", { p_book_id: bookId, p_genre: primaryGenre(b.subjects) })
      .then((id) => {
        if (!cancelled) session.current.id = id;
      })
      .catch(() => {});
    setShelf(
      { id: b.id, title: b.title, authors: authorsOf(b), cover: coverOf(b), subjects: b.subjects },
      "reading",
    ).catch(() => {});
    const tick = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - session.current.lastAct < 90_000) {
        session.current.active += 1;
        setActiveSec(session.current.active);
      }
    }, 1000);
    const act = () => (session.current.lastAct = Date.now());
    const onPageHide = () => {
      void finish(false);
    };
    window.addEventListener("pointermove", act);
    window.addEventListener("keydown", act);
    window.addEventListener("scroll", act);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      cancelled = true;
      clearInterval(tick);
      window.removeEventListener("pointermove", act);
      window.removeEventListener("keydown", act);
      window.removeEventListener("scroll", act);
      window.removeEventListener("pagehide", onPageHide);
      void finish(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.data, paged]);

  async function finish(restart: boolean) {
    const s = session.current;
    if (!s.id) return;
    const id = s.id;
    s.id = null;
    try {
      const r = await rpc<{ verified: boolean; eggs: number; achievements: never[] }>(
        "finish_reading_session",
        { p_session_id: id, p_active_seconds: s.active, p_pages_read: s.pages.size },
      );
      if (r.verified) celebrate(r);
      else if (restart)
        toast(
          "Read a little longer to earn eggs — at least " +
            Math.round((rules?.map["session_min_seconds"] ?? 120) / 60) +
            " minutes and a few pages.",
        );
      refresh();
    } catch {
      /* ignore */
    }
    s.active = 0;
    s.pages = new Set();
    setActiveSec(0);
    if (restart)
      s.id = await rpc<string>("start_reading_session", {
        p_book_id: bookId,
        p_genre: primaryGenre(meta.data?.subjects),
      }).catch(() => null);
  }

  // Save progress locally immediately (for offline continuity) and sync when online
  useEffect(() => {
    if (page === null || !paged || !meta.data) return;
    session.current.pages.add(page);
    session.current.lastAct = Date.now();
    const total = paged.pages.length;
    const nowIso = new Date().toISOString();
    const progressPayload = {
      bookId,
      title: meta.data.title.slice(0, 300),
      authors: authorsOf(meta.data),
      cover_url: coverOf(meta.data),
      page,
      total_pages: total,
      percent: Math.min(100, ((page + 1) / total) * 100),
      last_read_at: nowIso,
    };
    saveLocalReadingPosition(progressPayload, true);

    const t = setTimeout(async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        const { data: u } = await supabase.auth.getUser();
        if (!u.user) return;
        const { error } = await supabase.from("reading_progress").upsert(
          {
            user_id: u.user.id,
            book_id: progressPayload.bookId,
            title: progressPayload.title,
            authors: progressPayload.authors,
            cover_url: progressPayload.cover_url,
            page: progressPayload.page,
            total_pages: progressPayload.total_pages,
            percent: progressPayload.percent,
            last_read_at: progressPayload.last_read_at,
          },
          { onConflict: "user_id,book_id" },
        );
        if (!error) {
          markReadingPositionSynced(progressPayload.bookId, progressPayload.last_read_at);
        }
      } catch {
        // Keep queued in localStorage for automatic sync upon reconnect
      }
    }, 600);
    if (!scrollToAnnotationId) {
      window.scrollTo({ top: 0 });
    }
    return () => clearTimeout(t);
  }, [page, paged, meta.data, bookId, scrollToAnnotationId]);

  // Scroll to target highlight when navigating from Notes Drawer or My Library
  useEffect(() => {
    if (!scrollToAnnotationId || page === null) return;
    const targetId = scrollToAnnotationId;
    const timer = setTimeout(() => {
      const el = articleRef.current?.querySelector<HTMLElement>(
        `[data-annotation-id="${targetId}"]`,
      );
      if (el) {
        el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
      }
      setScrollToAnnotationId(null);
    }, 80);
    return () => clearTimeout(timer);
  }, [scrollToAnnotationId, page, reducedMotion]);

  // Clear pending selection when changing page, language, layout, or script
  useEffect(() => {
    setPendingSelection(null);
  }, [
    page,
    bilingualOpen,
    bilingualLayout,
    bilingualTargetLang,
    bilingualHideTranslations,
    zhScript,
  ]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        if (timer) clearTimeout(timer);
        setPendingSelection(null);
        return;
      }
      if (a11yOpen || notesOpen || infoOpen || quizOpen || lexCompanionOpen) return;
      if (timer) clearTimeout(timer);
      // Debounce so touch selection-handle drags settle cleanly on iOS/Android.
      timer = setTimeout(() => {
        const next = captureArticleSelection(articleRef.current);
        if (next) setPendingSelection(next);
      }, 180);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPendingSelection(null);
        setActiveAnnotation(null);
        setNotesOpen(false);
        setA11yOpen(false);
        setLexCompanionOpen(false);
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [a11yOpen, notesOpen, infoOpen, quizOpen, lexCompanionOpen]);

  // Keyboard page navigation (only when no modal, form field, or slider has focus)
  useEffect(() => {
    if (!paged || page === null) return;
    const totalPages = paged.pages.length;
    const onPageKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (a11yOpen || notesOpen || infoOpen || quizOpen || lexCompanionOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && page > 0) {
        e.preventDefault();
        setPage(page - 1);
      } else if (e.key === "ArrowRight" && page < totalPages - 1) {
        e.preventDefault();
        setPage(page + 1);
      }
    };
    window.addEventListener("keydown", onPageKey);
    return () => window.removeEventListener("keydown", onPageKey);
  }, [paged, page, a11yOpen, notesOpen, infoOpen, quizOpen, lexCompanionOpen]);

  async function bookmark() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user || page === null || !meta.data) return;
    const { error } = await supabase.from("bookmarks").insert({
      user_id: u.user.id,
      book_id: bookId,
      title: meta.data.title.slice(0, 300),
      page,
      label: `Page ${page + 1}`,
    });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Bookmarked!");
    }
    refresh();
  }

  async function completeBook() {
    await finish(true);
    const r = await rpc<{ ok: boolean; reason?: string; eggs?: number; achievements?: never[] }>(
      "complete_book",
      { p_book_id: bookId },
    );
    if (r.ok) {
      markBookChaptersCompleted(bookId);
      celebrate(r);
      toast.success("You finished the book! 🎉");
    } else toast(r.reason ?? "Not yet");
    refresh();
  }

  async function openWordHelper(
    rawWord: string,
    paragraphPlain: string,
    sourceLangOverride?: string,
  ) {
    const cleaned = rawWord.replace(/^[’'-]+|[’'-]+$/g, "");
    if (!cleaned) return;
    const isHan = /\p{Script=Han}/u.test(cleaned);
    const contextSentence = findSentenceContaining(paragraphPlain, cleaned);
    setSelectedWord({ word: cleaned, contextSentence, isChineseChar: isHan });
    setWordSaved(hasSavedVocabWord(cleaned));
    setLexLoading(true);
    setLexResult(null);

    const bookLang = sourceLangOverride
      ? normalizeTranslateLang(sourceLangOverride)
      : isHan
        ? "zh-CN"
        : mapBookLangToLex(meta.data?.languages);
    const isEnglish = !isHan && /^[a-z'’-]+$/i.test(cleaned) && bookLang === "en";
    const mode = isEnglish ? "define" : "translate";
    const from = isEnglish ? "en" : bookLang;
    const to = "en";

    try {
      const qs = new URLSearchParams({
        word: isHan ? cleaned : cleaned.toLowerCase(),
        mode,
        from,
        to,
      });
      const res = await fetch(`/api/lex?${qs.toString()}`);
      if (!res.ok) throw new Error("Dictionary lookup failed");
      const data = (await res.json()) as WordResult;
      setLexResult(data);
    } catch {
      setLexResult({
        ok: false,
        kind: "unavailable",
        message: "Lex couldn’t reach the dictionary right now. Try again in a moment.",
      });
    } finally {
      setLexLoading(false);
    }
  }

  function handleSaveVocab() {
    if (!selectedWord || !lexResult?.ok) return;
    const bookLang = selectedWord.isChineseChar ? "zh-CN" : mapBookLangToLex(meta.data?.languages);
    const isEnglish =
      !selectedWord.isChineseChar && /^[a-z'’-]+$/i.test(selectedWord.word) && bookLang === "en";
    const defText =
      lexResult.definition?.definition ?? lexResult.translation ?? "Saved from reading";
    saveVocabularyWord({
      word: lexResult.definition?.word ?? selectedWord.word,
      definition: defText,
      pos: lexResult.definition?.pos,
      pronunciation: lexResult.definition?.pronunciation,
      example: lexResult.definition?.example ?? selectedWord.contextSentence,
      passage: selectedWord.contextSentence,
      translation: lexResult.translation,
      sourceLang: isEnglish ? "en" : bookLang,
      targetLang: isEnglish ? "en" : "en",
      bookId,
      bookTitle: meta.data ? normalizeTitle(meta.data.title).fullTitle : undefined,
      chapterTitle: activeChapter?.chapterTitle,
      pageNumber: page !== null ? page + 1 : undefined,
    });
    setWordSaved(true);
    toast.success(
      `Saved “${lexResult.definition?.word ?? selectedWord.word}” to your Vocabulary Notebook!`,
    );
  }

  const activeChapter = useMemo(() => {
    if (!paged || page === null) return null;
    if (paged.sections.length > 0) {
      let secIdx = -1;
      for (let i = 0; i < paged.sections.length; i++) {
        if (paged.sections[i]!.page <= page) secIdx = i;
        else break;
      }
      if (secIdx >= 0) {
        const startPage = paged.sections[secIdx]!.page;
        const endPage =
          secIdx + 1 < paged.sections.length
            ? paged.sections[secIdx + 1]!.page
            : paged.pages.length;
        const safeEnd = Math.max(startPage + 1, endPage);
        const chapterRaw = paged.pages
          .slice(startPage, safeEnd)
          .flat()
          .map((p) => plainText(p))
          .join("\n\n");
        const title = convertChineseText(paged.sections[secIdx]!.title, zhScript);
        return {
          chapterKey: `sec-${secIdx}`,
          chapterTitle: title,
          chapterIndex: secIdx,
          totalChapters: paged.sections.length,
          startPage,
          endPage: safeEnd,
          chapterText: convertChineseText(chapterRaw, zhScript),
        };
      }
    }
    const blockSize = 5;
    const blockIdx = Math.floor(page / blockSize);
    const totalBlocks = Math.max(1, Math.ceil(paged.pages.length / blockSize));
    const startPage = blockIdx * blockSize;
    const endPage = Math.min(paged.pages.length, startPage + blockSize);
    const chapterRaw = paged.pages
      .slice(startPage, endPage)
      .flat()
      .map((p) => plainText(p))
      .join("\n\n");
    return {
      chapterKey: `pages-${startPage + 1}-${endPage}`,
      chapterTitle: `Pages ${startPage + 1}–${endPage}`,
      chapterIndex: blockIdx,
      totalChapters: totalBlocks,
      startPage,
      endPage,
      chapterText: convertChineseText(chapterRaw, zhScript),
    };
  }, [paged, page, zhScript]);

  useEffect(() => {
    if (!activeChapter || !paged || !meta.data || page === null) return;
    const isChapterEnd = page >= activeChapter.endPage - 1 || page >= paged.pages.length - 1;
    recordChapterRead({
      bookId,
      bookTitle: normalizeTitle(meta.data.title).fullTitle,
      chapterKey: activeChapter.chapterKey,
      chapterTitle: activeChapter.chapterTitle,
      chapterIndex: activeChapter.chapterIndex,
      totalChapters: activeChapter.totalChapters,
      completed: isChapterEnd,
    });
  }, [activeChapter, paged, meta.data, page, bookId]);

  async function openChapterQuiz() {
    if (!activeChapter || !text.data?.ok) return;
    setQuizOpen(true);
    setQuizLoading(true);
    setQuizAnswers({});
    setQuizSubmitted(null);
    setQuizData(null);
    try {
      const generated = await generateChapterQuiz({
        chapterKey: activeChapter.chapterKey,
        chapterTitle: activeChapter.chapterTitle,
        chapterText: activeChapter.chapterText,
        fullBookText: text.data.text,
        isEnglish: !isChineseBook && (meta.data?.languages?.[0] ?? "en").toLowerCase() === "en",
      });
      setQuizData(generated);
    } catch {
      toast.error("Could not prepare a quiz for this section.");
      setQuizOpen(false);
    } finally {
      setQuizLoading(false);
    }
  }

  async function submitQuizAnswers() {
    if (!quizData || !quizData.questions.length) return;
    let score = 0;
    for (const q of quizData.questions) {
      if (quizAnswers[q.id] === q.correctIndex) score += 1;
    }
    const total = quizData.questions.length;
    try {
      const r = await rpc<{
        passed: boolean;
        percent: number;
        energy: number;
        eggs: number;
        achievements: never[];
      }>("submit_quiz", {
        p_book_id: bookId,
        p_chapter_key: quizData.chapterKey,
        p_chapter_title: quizData.chapterTitle,
        p_score: score,
        p_total: total,
      });

      const updated = saveQuizAttempt({
        key: `${bookId}:${quizData.chapterKey}`,
        bookId,
        bookTitle: meta.data ? normalizeTitle(meta.data.title).fullTitle : undefined,
        chapterTitle: quizData.chapterTitle,
        bestScore: score,
        total,
        passed: r.passed,
        energyEarned: r.energy,
        updatedAt: new Date().toISOString(),
      });
      if (r.passed && activeChapter && meta.data) {
        recordChapterRead({
          bookId,
          bookTitle: normalizeTitle(meta.data.title).fullTitle,
          chapterKey: activeChapter.chapterKey,
          chapterTitle: activeChapter.chapterTitle,
          chapterIndex: activeChapter.chapterIndex,
          totalChapters: activeChapter.totalChapters,
          completed: true,
        });
      }
      setQuizHistory(updated);
      setQuizSubmitted({
        score,
        total,
        passed: r.passed,
        energyEarned: r.energy,
        eggsEarned: r.eggs,
      });
      if (r.energy > 0) {
        toast.success(`+${r.energy} Fossil Energy ⚡ earned!`);
      }
      if (r.eggs > 0 || (r.achievements?.length ?? 0) > 0) {
        celebrate(r);
      }
      refresh();
    } catch {
      toast.error("Couldn't save quiz score.");
    }
  }

  const filteredDrawerAnnotations = useMemo(() => {
    const q = notesSearch.trim().toLowerCase();
    return annotations.filter((ann) => {
      if (notesColorFilter !== "all" && ann.color !== notesColorFilter) return false;
      if (notesOnlyWithText && !ann.note.trim()) return false;
      if (q && !ann.quote.toLowerCase().includes(q) && !ann.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [annotations, notesColorFilter, notesOnlyWithText, notesSearch]);

  const effectiveBookLangs = useMemo(() => {
    if (isChineseBook) return [zhScript === "traditional" ? "zh-TW" : "zh-CN", "zh"];
    return meta.data?.languages;
  }, [isChineseBook, zhScript, meta.data?.languages]);

  const formattedVoiceOptions = useMemo(
    () => formatFilteredVoiceOptions(ttsVoices, effectiveBookLangs),
    [ttsVoices, effectiveBookLangs],
  );

  const effectiveSelectedVoiceURI = useMemo(
    () =>
      ttsVoiceURI && formattedVoiceOptions.some((opt) => opt.voice.voiceURI === ttsVoiceURI)
        ? ttsVoiceURI
        : "",
    [ttsVoiceURI, formattedVoiceOptions],
  );

  const bookVoiceLangAutonym = useMemo(
    () => getLanguageAutonym(mapBookLanguageToBcp47(effectiveBookLangs, zhScript)),
    [effectiveBookLangs, zhScript],
  );

  const pageSentences = useMemo(() => {
    if (!paged || page === null) return [];
    const rawParas = paged.pages[page] ?? [];
    return extractPageSentences(rawParas, (s) => convertChineseText(s, zhScript));
  }, [paged, page, zhScript]);

  const activeSpeechSentence =
    highlightCurrentSentence && (ttsStatus === "playing" || ttsStatus === "paused")
      ? (pageSentences[ttsSentenceIdx] ?? null)
      : null;

  function speakSentenceAt(
    idx: number,
    targetPage: number,
    queue: PageSentence[],
    overrideRate?: number,
    overrideVoiceURI?: string | null,
  ) {
    if (!ttsSupported) {
      toast("Text-to-speech is not supported in this browser.");
      return;
    }
    const sentence = queue[idx];
    if (!sentence) {
      ttsTokenRef.current += 1;
      setTtsStatus("idle");
      setTtsSentenceIdx(0);
      return;
    }

    const token = ++ttsTokenRef.current;
    const synth = window.speechSynthesis;
    synth.cancel();

    setTtsStatus("playing");
    setTtsSentenceIdx(idx);
    saveTtsResumePosition(bookId, targetPage, idx);
    setSavedTtsResume({
      bookId,
      page: targetPage,
      sentenceIndex: idx,
      updatedAt: new Date().toISOString(),
    });

    const utter = new SpeechSynthesisUtterance(sentence.text);
    const chosenVoice = selectBestVoice(
      ttsVoices,
      overrideVoiceURI !== undefined ? overrideVoiceURI : ttsVoiceURIRef.current,
      effectiveBookLangs,
    );
    if (chosenVoice) {
      utter.voice = chosenVoice;
      utter.lang = chosenVoice.lang;
    } else {
      utter.lang = mapBookLanguageToBcp47(effectiveBookLangs, zhScript);
    }
    utter.rate = overrideRate ?? ttsRateRef.current;

    utter.onend = () => {
      if (ttsTokenRef.current !== token) return;
      const nextIdx = idx + 1;
      if (nextIdx < queue.length) {
        speakSentenceAt(nextIdx, targetPage, queue);
      } else if (paged && ttsAutoTurnRef.current && targetPage < paged.pages.length - 1) {
        ttsPendingAutoPlayRef.current = true;
        setPage(targetPage + 1);
      } else {
        setTtsStatus("idle");
        setTtsSentenceIdx(0);
      }
    };

    utter.onerror = (ev) => {
      if (ttsTokenRef.current !== token) return;
      const errCode = (ev as SpeechSynthesisErrorEvent).error;
      if (errCode === "canceled" || errCode === "interrupted") return;
      setTtsStatus("paused");
      toast.error("Speech playback encountered a problem. You can press Play to resume.");
    };

    try {
      synth.speak(utter);
    } catch {
      if (ttsTokenRef.current === token) {
        setTtsStatus("paused");
        toast("Audio playback unavailable right now.");
      }
    }
  }

  // Handle page transitions: auto-continue reading aloud after auto-page-turn,
  // or cancel stale speech if the reader turned pages manually.
  useEffect(() => {
    if (page === null || !paged) return;
    if (ttsPendingAutoPlayRef.current) {
      ttsPendingAutoPlayRef.current = false;
      const targetIdx = ttsResumeTargetIdxRef.current ?? 0;
      ttsResumeTargetIdxRef.current = null;
      if (pageSentences.length > 0) {
        speakSentenceAt(
          Math.max(0, Math.min(targetIdx, pageSentences.length - 1)),
          page,
          pageSentences,
        );
      } else if (ttsAutoTurnRef.current && page < paged.pages.length - 1) {
        ttsPendingAutoPlayRef.current = true;
        setPage(page + 1);
      } else {
        setTtsStatus("idle");
        setTtsSentenceIdx(0);
      }
      return;
    }

    ttsTokenRef.current += 1;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setTtsStatus("idle");
    setTtsSentenceIdx(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // Keep synchronized highlighted sentence comfortably in view while playing
  useEffect(() => {
    if (ttsStatus !== "playing" || !highlightCurrentSentence) return;
    const timer = setTimeout(() => {
      const el = articleRef.current?.querySelector<HTMLElement>('[data-tts-active="true"]');
      el?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
    }, 40);
    return () => clearTimeout(timer);
  }, [ttsStatus, ttsSentenceIdx, page, highlightCurrentSentence, reducedMotion]);

  // Bilingual reading derived values & translation fetching
  const bilingualSourceLang = useMemo(
    () => normalizeTranslateLang(effectiveBookLangs?.[0] ?? "en", zhScript),
    [effectiveBookLangs, zhScript],
  );

  // When book metadata arrives, ensure target language differs cleanly from the book's own language
  useEffect(() => {
    if (!meta.data) return;
    const saved = getSavedBilingualSettings();
    const resolved = pickDefaultTargetLang(
      effectiveBookLangs,
      profile?.preferred_language,
      saved.targetLang,
    );
    setBilingualTargetLang(resolved);
  }, [bookId, meta.data, effectiveBookLangs, profile?.preferred_language]);

  const pageSentenceGroups = useMemo(() => {
    const map = new Map<number, PageSentence[]>();
    for (const s of pageSentences) {
      const list = map.get(s.paragraphIndex) ?? [];
      list.push(s);
      map.set(s.paragraphIndex, list);
    }
    return map;
  }, [pageSentences]);

  const bilingualCacheKey =
    page === null
      ? ""
      : `${bookId}:${page}:${bilingualLayout}:${zhScript}:${bilingualSourceLang}:${bilingualTargetLang}`;

  const currentPageTranslations = bilingualCacheKey ? bilingualCache[bilingualCacheKey] : undefined;

  useEffect(() => {
    if (!bilingualOpen || bilingualHideTranslations || !paged || page === null) return;
    if (!bilingualCacheKey || bilingualCache[bilingualCacheKey]) {
      setBilingualLoading(false);
      setBilingualError(null);
      return;
    }

    const segments =
      bilingualLayout === "side-by-side"
        ? (paged.pages[page] ?? []).map((p) => convertChineseText(plainText(p), zhScript))
        : pageSentences.map((s) => s.text);

    if (segments.length === 0) {
      setBilingualCache((prev) => ({ ...prev, [bilingualCacheKey]: [] }));
      return;
    }

    const controller = new AbortController();
    setBilingualLoading(true);
    setBilingualError(null);

    (async () => {
      try {
        const translatedAll: string[] = [];
        const chunkSize = 50;
        for (let offset = 0; offset < segments.length; offset += chunkSize) {
          const chunk = segments.slice(offset, offset + chunkSize);
          const res = await fetch("/api/translate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              segments: chunk,
              from: bilingualSourceLang,
              to: bilingualTargetLang,
            }),
          });
          const data = (await res.json()) as
            { ok: true; translations: string[] } | { ok: false; message?: string };
          if (!res.ok || !data.ok) {
            throw new Error(
              (!data.ok && data.message) ||
                "Couldn’t translate this page right now. Please try again.",
            );
          }
          translatedAll.push(...data.translations);
        }
        if (!controller.signal.aborted) {
          setBilingualCache((prev) => ({ ...prev, [bilingualCacheKey]: translatedAll }));
          setBilingualError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setBilingualError(
          err instanceof Error
            ? err.message
            : "Couldn’t translate this page right now. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setBilingualLoading(false);
        }
      }
    })();

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bilingualOpen,
    bilingualHideTranslations,
    bilingualCacheKey,
    bilingualRetryNonce,
    paged,
    page,
  ]);

  if (text.isPending || meta.isPending)
    return (
      <div
        data-reader-theme={theme}
        className={cn("min-h-screen bg-reader-bg text-reader-fg", `reader-${theme}`)}
      >
        <Spinner label="Lex is fetching your book…" />
      </div>
    );
  if (text.data && !text.data.ok)
    return (
      <div
        data-reader-theme={theme}
        className={cn("min-h-screen bg-reader-bg p-6 text-reader-fg", `reader-${theme}`)}
      >
        <EmptyState
          title="Can't open this book"
          body={text.data.error}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearCachedBookText(bookId);
                  void text.refetch();
                }}
              >
                Try again
              </Button>
              <button
                type="button"
                onClick={back.goBack}
                className="cursor-pointer font-bold text-primary hover:underline"
              >
                Back to {back.label}
              </button>
            </div>
          }
        />
      </div>
    );
  if (!paged || page === null)
    return (
      <div
        data-reader-theme={theme}
        className={cn("min-h-screen bg-reader-bg text-reader-fg", `reader-${theme}`)}
      >
        <Spinner />
      </div>
    );
  const total = paged.pages.length;
  const last = page >= total - 1;
  const minSec = rules?.map["session_min_seconds"] ?? 120;
  const chapterRecord = activeChapter
    ? quizHistory[`${bookId}:${activeChapter.chapterKey}`]
    : undefined;

  function handleCaptureSelection() {
    const next = captureArticleSelection(articleRef.current);
    if (next) {
      setPendingSelection(next);
    }
  }

  function openAnnotationEditor(ann: BookAnnotation) {
    setActiveAnnotation(ann);
    setNoteDraft(ann.note);
    setPendingSelection(null);
    setSelectedWord(null);
  }

  function createHighlightFromSelection(color: HighlightColor, openEditorAfter: boolean) {
    if (!pendingSelection || page === null) return;
    const effectiveLang = pendingSelection.language ?? bilingualSourceLang;
    const { created, bookAnnotations } = createBookAnnotation({
      bookId,
      bookTitle: meta.data ? normalizeTitle(meta.data.title).fullTitle : undefined,
      page,
      startParagraph: pendingSelection.startParagraph,
      startOffset: pendingSelection.startOffset,
      endParagraph: pendingSelection.endParagraph,
      endOffset: pendingSelection.endOffset,
      quote: pendingSelection.quote,
      chapterTitle: activeChapter?.chapterTitle,
      color,
      note: "",
      language: effectiveLang,
      isTranslation: Boolean(pendingSelection.isTranslation),
      ...(pendingSelection.sentenceIndex !== undefined
        ? { sentenceIndex: pendingSelection.sentenceIndex }
        : {}),
    });
    setAnnotations(bookAnnotations);
    window.getSelection()?.removeAllRanges();
    setPendingSelection(null);
    if (openEditorAfter) {
      setActiveAnnotation(created);
      setNoteDraft("");
      setSelectedWord(null);
    } else {
      toast.success("Passage highlighted!");
    }
  }

  function handleSaveAnnotationNote() {
    if (!activeAnnotation) return;
    const { updated } = updateBookAnnotation(activeAnnotation.id, { note: noteDraft.trim() });
    if (updated) {
      setAnnotations(getBookAnnotations(bookId));
      setActiveAnnotation(updated);
      toast.success("Annotation note saved!");
    }
  }

  function handleChangeAnnotationColor(color: HighlightColor) {
    if (!activeAnnotation) return;
    const { updated } = updateBookAnnotation(activeAnnotation.id, { color });
    if (updated) {
      setAnnotations(getBookAnnotations(bookId));
      setActiveAnnotation(updated);
    }
  }

  function handleDeleteAnnotation(id: string) {
    deleteBookAnnotation(id);
    setAnnotations(getBookAnnotations(bookId));
    if (activeAnnotation?.id === id) {
      setActiveAnnotation(null);
    }
    toast("Highlight removed.");
  }

  function handlePauseTts() {
    if (page === null) return;
    ttsTokenRef.current += 1;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setTtsStatus("paused");
    saveTtsResumePosition(bookId, page, ttsSentenceIdx);
    setSavedTtsResume({
      bookId,
      page,
      sentenceIndex: ttsSentenceIdx,
      updatedAt: new Date().toISOString(),
    });
  }

  function handleTogglePlayPause() {
    if (page === null) return;
    if (!ttsSupported) {
      toast("Text-to-speech is not supported in this browser.");
      return;
    }
    if (ttsStatus === "playing") {
      handlePauseTts();
      return;
    }
    if (pageSentences.length === 0) {
      toast("No readable sentences on this page.");
      return;
    }
    const startIdx = ttsSentenceIdx < pageSentences.length ? ttsSentenceIdx : 0;
    speakSentenceAt(startIdx, page, pageSentences);
  }

  function handleStepSentence(delta: number) {
    if (page === null || pageSentences.length === 0) return;
    const nextIdx = Math.max(0, Math.min(pageSentences.length - 1, ttsSentenceIdx + delta));
    if (ttsStatus === "playing") {
      speakSentenceAt(nextIdx, page, pageSentences);
    } else {
      setTtsStatus("paused");
      setTtsSentenceIdx(nextIdx);
      saveTtsResumePosition(bookId, page, nextIdx);
      setSavedTtsResume({
        bookId,
        page,
        sentenceIndex: nextIdx,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  function handleStopSpeech() {
    ttsTokenRef.current += 1;
    ttsPendingAutoPlayRef.current = false;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setTtsStatus("idle");
    setTtsSentenceIdx(0);
  }

  function handleResumeSavedPosition() {
    if (!savedTtsResume || !paged) return;
    const targetPage = Math.max(0, Math.min(savedTtsResume.page, paged.pages.length - 1));
    const targetQueue = extractPageSentences(paged.pages[targetPage] ?? [], (s) =>
      convertChineseText(s, zhScript),
    );
    if (targetQueue.length === 0) {
      setPage(targetPage);
      return;
    }
    const targetIdx = Math.max(0, Math.min(savedTtsResume.sentenceIndex, targetQueue.length - 1));
    if (targetPage === page) {
      speakSentenceAt(targetIdx, targetPage, targetQueue);
    } else {
      ttsTokenRef.current += 1;
      if (ttsSupported) window.speechSynthesis.cancel();
      ttsResumeTargetIdxRef.current = targetIdx;
      ttsPendingAutoPlayRef.current = true;
      setPage(targetPage);
    }
  }

  function handleChangeSpeed(nextRate: number) {
    setTtsRate(nextRate);
    ttsRateRef.current = nextRate;
    saveTtsSettings({ rate: nextRate });
    if (ttsStatus === "playing" && page !== null) {
      speakSentenceAt(ttsSentenceIdx, page, pageSentences, nextRate, ttsVoiceURIRef.current);
    }
  }

  function handleChangeVoice(nextUriRaw: string) {
    const nextUri = nextUriRaw || null;
    setTtsVoiceURI(nextUri);
    ttsVoiceURIRef.current = nextUri;
    saveTtsSettings({ voiceURI: nextUri });
    if (ttsStatus === "playing" && page !== null) {
      speakSentenceAt(ttsSentenceIdx, page, pageSentences, ttsRateRef.current, nextUri);
    }
  }

  return (
    <div
      data-reader-theme={theme}
      data-reduced-motion={reducedMotion ? "true" : undefined}
      className={cn("min-h-screen bg-reader-bg text-reader-fg", `reader-${theme}`)}
    >
      <a
        href="#reader-book-text"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground"
      >
        Skip to book text
      </a>
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border/40 bg-reader-bg/95 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={back.goBack}
          title={`Back to ${back.label}`}
          aria-label={`Back to ${back.label}`}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 font-bold hover:opacity-70"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </button>
        <span className="line-clamp-1 flex-1 font-display font-semibold">
          {meta.data ? normalizeTitle(meta.data.title).fullTitle : ""}
        </span>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          aria-expanded={infoOpen}
          aria-label="Book information and licensing"
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-foreground/10"
        >
          <Info className="h-3.5 w-3.5" aria-hidden /> Book info
        </button>
        {isChineseBook && (
          <label className="inline-flex items-center gap-1 rounded-full border border-current/25 px-2.5 py-1 text-xs font-semibold">
            <Languages className="h-3.5 w-3.5" aria-hidden />
            <select
              aria-label="Chinese script"
              value={zhScript}
              onChange={(e) => {
                const next = e.target.value as ChineseScript;
                setZhScript(next);
                saveChineseScript(next);
              }}
              className="bg-transparent font-semibold focus:outline-none"
            >
              <option value="original">原文 Original</option>
              <option value="simplified">简体中文</option>
              <option value="traditional">繁體中文</option>
            </select>
          </label>
        )}
        {paged.sections.length > 0 && (
          <select
            aria-label="Jump to section"
            className="max-w-44 rounded-full border border-current/25 bg-transparent px-2.5 py-1 text-sm text-reader-fg hover:bg-foreground/10"
            value=""
            onChange={(e) => setPage(Number(e.target.value))}
          >
            <option value="">Chapters…</option>
            {paged.sections.map((s, i) => (
              <option key={i} value={s.page}>
                {convertChineseText(s.title, zhScript).slice(0, 40)}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={openChapterQuiz}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition",
            chapterRecord?.passed
              ? "bg-primary/15 text-primary hover:bg-primary/25"
              : "bg-primary text-primary-foreground hover:opacity-90",
          )}
        >
          {chapterRecord?.passed ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Quiz passed
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Chapter quiz ⚡
            </>
          )}
        </button>
        <button
          ref={a11yTriggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={a11yOpen}
          aria-label="Reading accessibility settings"
          onClick={() => setA11yOpen(true)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold transition",
            a11yOpen
              ? "border-primary bg-primary text-primary-foreground"
              : "border-current/25 hover:bg-foreground/10",
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          Accessibility
        </button>
        <button
          type="button"
          aria-expanded={bilingualOpen}
          onClick={() => {
            setBilingualOpen((prev) => {
              const next = !prev;
              if (next) setBilingualHideTranslations(false);
              return next;
            });
          }}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold transition",
            bilingualOpen
              ? "border-primary bg-primary text-primary-foreground"
              : "border-current/25 hover:bg-foreground/10",
          )}
        >
          <Languages className="h-3.5 w-3.5" aria-hidden />
          Bilingual
        </button>
        <button
          type="button"
          aria-expanded={ttsOpen}
          onClick={() => setTtsOpen((v) => !v)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold transition",
            ttsStatus === "playing"
              ? "border-primary bg-primary text-primary-foreground"
              : ttsOpen
                ? "border-primary bg-primary/15 text-primary"
                : "border-current/25 hover:bg-foreground/10",
          )}
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden />
          {ttsStatus === "playing" ? "Reading aloud" : "Read aloud"}
        </button>
        <button
          type="button"
          onClick={() => setNotesOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-current/25 px-3 py-1 text-xs font-bold hover:bg-foreground/10"
        >
          <Highlighter className="h-3.5 w-3.5" aria-hidden />
          Notes ({annotations.length})
        </button>
        {meta.data &&
          text.data?.ok &&
          (() => {
            const savedOffline = isOffline(bookId);
            const eligibility = checkOfflineEligibility(meta.data, {
              hasText: true,
              licenseSummary: text.data.info.licenseSummary,
            });
            return (
              <button
                type="button"
                disabled={savingBookId === bookId || (!savedOffline && !eligibility.allowed)}
                title={
                  savedOffline
                    ? "Saved offline — click to remove offline copy"
                    : eligibility.allowed
                      ? "Save this book for offline reading"
                      : eligibility.reason
                }
                aria-label={savedOffline ? "Remove offline copy" : "Save book for offline reading"}
                onClick={async () => {
                  if (savedOffline) {
                    await removeOffline(bookId);
                    toast("Removed offline copy.");
                    return;
                  }
                  if (!meta.data || !text.data?.ok) return;
                  try {
                    const saved = await saveOffline(meta.data, {
                      text: text.data.text,
                      format: text.data.format,
                      source: text.data.source,
                      info: text.data.info,
                    });
                    toast.success(`Saved offline (${formatByteSize(saved.byteSize)}).`);
                  } catch (err) {
                    toast.error((err as Error).message || "Could not save book offline.");
                  }
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45",
                  savedOffline
                    ? "border-primary bg-primary/15 text-primary hover:bg-primary/25"
                    : "border-current/25 hover:bg-foreground/10",
                )}
              >
                <HardDrive className="h-3.5 w-3.5" aria-hidden />
                {savingBookId === bookId ? "Saving…" : savedOffline ? "Saved offline" : "Offline"}
              </button>
            );
          })()}
        <button
          aria-label="Bookmark this page"
          onClick={bookmark}
          className="rounded-full p-2 hover:opacity-70"
        >
          <Bookmark className="h-5 w-5" />
        </button>
      </header>

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "border-b px-4 py-1.5 text-center text-xs font-semibold",
            theme === "dark"
              ? "border-amber-400/50 bg-[oklch(0.28_0.07_72)] text-[oklch(0.93_0.06_90)]"
              : "border-amber-300 bg-amber-100 text-amber-950",
          )}
        >
          <WifiOff className="mr-1.5 inline h-3.5 w-3.5" aria-hidden />
          You&apos;re offline — your reading position, highlights, and notes are saved locally and
          will sync when you reconnect.
        </div>
      )}

      {ttsOpen && (
        <section
          aria-label="Read aloud controls"
          className="border-b border-border/40 bg-reader-bg/95 px-3 py-2.5 backdrop-blur"
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                disabled={!ttsSupported}
                aria-label={
                  ttsStatus === "playing"
                    ? "Pause read aloud"
                    : ttsStatus === "paused"
                      ? "Resume read aloud"
                      : "Play read aloud"
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
              >
                {ttsStatus === "playing" ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden /> Pause
                  </>
                ) : ttsStatus === "paused" ? (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden /> Resume
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden /> Play page
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Previous sentence"
                onClick={() => handleStepSentence(-1)}
                disabled={!ttsSupported || pageSentences.length === 0 || ttsSentenceIdx <= 0}
                className="rounded-full border border-current/25 p-1.5 hover:bg-foreground/10 disabled:opacity-35"
              >
                <SkipBack className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Next sentence"
                onClick={() => handleStepSentence(1)}
                disabled={
                  !ttsSupported ||
                  pageSentences.length === 0 ||
                  ttsSentenceIdx >= pageSentences.length - 1
                }
                className="rounded-full border border-current/25 p-1.5 hover:bg-foreground/10 disabled:opacity-35"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden />
              </button>
              {ttsStatus !== "idle" && (
                <button
                  type="button"
                  aria-label="Stop read aloud"
                  onClick={handleStopSpeech}
                  className="inline-flex items-center gap-1 rounded-full border border-current/25 px-2.5 py-1.5 font-semibold hover:bg-foreground/10"
                >
                  <Square className="h-3 w-3" aria-hidden /> Stop
                </button>
              )}
              {pageSentences.length > 0 && (
                <span className="px-1.5 font-medium text-reader-muted">
                  Sentence {Math.min(ttsSentenceIdx + 1, pageSentences.length)} /{" "}
                  {pageSentences.length}
                </span>
              )}
              {ttsStatus === "idle" &&
                savedTtsResume &&
                savedTtsResume.page < total &&
                (savedTtsResume.page !== page || savedTtsResume.sentenceIndex > 0) && (
                  <button
                    type="button"
                    onClick={handleResumeSavedPosition}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 font-bold text-primary hover:bg-primary/20"
                  >
                    <Play className="h-3 w-3" aria-hidden />
                    Resume p. {savedTtsResume.page + 1} · #{savedTtsResume.sentenceIndex + 1}
                  </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1 font-semibold">
                <span className="text-reader-muted">Speed</span>
                <select
                  aria-label="Reading speed"
                  value={ttsRate}
                  onChange={(e) => handleChangeSpeed(Number(e.target.value))}
                  className="rounded-full border border-current/25 bg-transparent px-2 py-1 font-semibold"
                >
                  {TTS_SPEED_OPTIONS.map((spd) => (
                    <option key={spd} value={spd}>
                      {spd}x
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span className="text-reader-muted">Voice</span>
                <select
                  aria-label="Speech voice"
                  value={effectiveSelectedVoiceURI}
                  onChange={(e) => handleChangeVoice(e.target.value)}
                  className="max-w-52 rounded-full border border-current/25 bg-transparent px-2 py-1 font-semibold"
                >
                  <option value="">Auto ({bookVoiceLangAutonym})</option>
                  {formattedVoiceOptions.map(({ voice, label }) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={ttsAutoTurn}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setTtsAutoTurn(next);
                    saveTtsSettings({ autoTurnPage: next });
                  }}
                />
                Auto-turn page
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={highlightCurrentSentence}
                  onChange={(e) =>
                    updateReadingA11y({ highlightCurrentSentence: e.target.checked })
                  }
                />
                Highlight sentence
              </label>
              <button
                type="button"
                aria-label="Close read aloud controls"
                onClick={() => setTtsOpen(false)}
                className="rounded-full p-1 text-reader-muted hover:bg-foreground/10"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          {!ttsSupported && (
            <p className="mx-auto mt-1.5 max-w-4xl text-xs text-reader-muted">
              Browser text-to-speech is unavailable in this environment.
            </p>
          )}
        </section>
      )}

      {bilingualOpen && (
        <section
          aria-label="Bilingual reading controls"
          className="border-b border-border/40 bg-reader-bg/95 px-3 py-2.5 backdrop-blur"
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-foreground/10 px-2.5 py-1 font-semibold">
                Original: {getBilingualLanguageLabel(bilingualSourceLang)}
              </span>
              <label className="inline-flex items-center gap-1 font-semibold">
                <span className="text-reader-muted">Translate to</span>
                <select
                  aria-label="Translation language"
                  value={bilingualTargetLang}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setBilingualTargetLang(nextLang);
                    saveBilingualSettings({ targetLang: nextLang });
                  }}
                  className="rounded-full border border-current/25 bg-transparent px-2.5 py-1 font-semibold"
                >
                  {BILINGUAL_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <div
                role="group"
                aria-label="Bilingual display layout"
                className="inline-flex items-center rounded-full border border-current/25 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={bilingualLayout === "side-by-side"}
                  onClick={() => {
                    setBilingualLayout("side-by-side");
                    saveBilingualSettings({ layoutMode: "side-by-side" });
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition",
                    bilingualLayout === "side-by-side"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-foreground/10",
                  )}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden />
                  Side-by-side
                </button>
                <button
                  type="button"
                  aria-pressed={bilingualLayout === "sentence-level"}
                  onClick={() => {
                    setBilingualLayout("sentence-level");
                    saveBilingualSettings({ layoutMode: "sentence-level" });
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition",
                    bilingualLayout === "sentence-level"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-foreground/10",
                  )}
                >
                  <List className="h-3.5 w-3.5" aria-hidden />
                  Sentence-level
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {bilingualLoading && !bilingualHideTranslations && (
                <span className="inline-flex items-center gap-1 text-reader-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Translating…
                </span>
              )}
              <button
                type="button"
                aria-pressed={bilingualHideTranslations}
                onClick={() => setBilingualHideTranslations((h) => !h)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-bold transition",
                  bilingualHideTranslations
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-current/25 hover:bg-foreground/10",
                )}
              >
                {bilingualHideTranslations ? (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden /> Show translations
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden /> Hide translations
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Turn off bilingual mode"
                onClick={() => setBilingualOpen(false)}
                className="rounded-full p-1 text-reader-muted hover:bg-foreground/10"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          {bilingualError && !bilingualHideTranslations && (
            <div className="mx-auto mt-2 flex max-w-4xl items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              <span>{bilingualError}</span>
              <button
                type="button"
                onClick={() => setBilingualRetryNonce((n) => n + 1)}
                className="font-bold underline"
              >
                Retry
              </button>
            </div>
          )}
        </section>
      )}

      <div
        className="mx-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs text-reader-muted"
        style={{ maxWidth: width, paddingLeft: marginPx, paddingRight: marginPx }}
      >
        <span>
          Tip: Tap a word for Lex, select a passage to highlight, or open Accessibility to adjust
          your view.
        </span>
        <Link to="/lex" className="shrink-0 font-semibold text-primary hover:underline">
          Vocabulary Notebook →
        </Link>
      </div>

      {bilingualOpen && bilingualLayout === "side-by-side" && !bilingualHideTranslations && (
        <div
          className="mx-auto hidden grid-cols-2 gap-8 pt-4 text-xs font-bold uppercase tracking-wide text-reader-muted md:grid"
          style={{
            maxWidth: Math.min(1160, Math.round(width * 1.65)),
            paddingLeft: marginPx,
            paddingRight: marginPx,
          }}
        >
          <div>Original · {getBilingualLanguageLabel(bilingualSourceLang)}</div>
          <div className="border-l-2 border-primary/25 pl-4">
            Translation · {getBilingualLanguageLabel(bilingualTargetLang)}
          </div>
        </div>
      )}

      <article
        id="reader-book-text"
        tabIndex={-1}
        aria-label="Book text"
        ref={articleRef}
        onMouseUp={() => setTimeout(handleCaptureSelection, 10)}
        onTouchEnd={() => setTimeout(handleCaptureSelection, 120)}
        onKeyUp={handleCaptureSelection}
        data-reader-font={readerFont}
        data-reader-theme={theme}
        data-bilingual-mode={
          bilingualOpen ? (bilingualHideTranslations ? "hidden" : bilingualLayout) : "off"
        }
        className={cn(
          "mx-auto select-text py-6 focus:outline-none",
          readerFont === "opendyslexic" ? "reader-font-opendyslexic" : "font-serif",
        )}
        style={{
          maxWidth:
            bilingualOpen && bilingualLayout === "side-by-side" && !bilingualHideTranslations
              ? Math.min(1160, Math.round(width * 1.65))
              : width,
          paddingLeft: marginPx,
          paddingRight: marginPx,
          fontSize: font,
          lineHeight: lh,
        }}
      >
        {paged.pages[page]?.map((p, i) => {
          const convert = (s: string) => convertChineseText(s, zhScript);
          const paraText = convert(plainText(p));
          const originalTarget = {
            language: bilingualSourceLang,
            isTranslation: false,
            isOriginalBookText: true,
          };
          const paraHighlights = getParagraphHighlights(
            annotations,
            page,
            i,
            paraText,
            convert,
            originalTarget,
          );
          const speechRange =
            activeSpeechSentence && activeSpeechSentence.paragraphIndex === i
              ? { start: activeSpeechSentence.start, end: activeSpeechSentence.end }
              : null;
          const runs = buildAnnotatedRuns(toSegments(p), paraHighlights, convert, speechRange);
          const heading = isHeading(p);

          const renderRunContent = (
            textSlice: string,
            em: boolean,
            highlight: BookAnnotation | undefined,
            runIdx: number,
            wordContextText: string,
            wordLangOverride?: string,
          ) => {
            if (heading) {
              return em ? <em key={runIdx}>{textSlice}</em> : <span key={runIdx}>{textSlice}</span>;
            }
            const parts: React.ReactNode[] = [];
            let lastIdx = 0;
            for (const match of textSlice.matchAll(CLICKABLE_WORD_RE)) {
              const idx = match.index ?? 0;
              if (idx > lastIdx) {
                parts.push(textSlice.slice(lastIdx, idx));
              }
              const wordToken = match[0];
              parts.push(
                <span
                  key={`${runIdx}-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (hasNonCollapsedSelection()) return;
                    if (highlight) {
                      e.stopPropagation();
                      openAnnotationEditor(highlight);
                      return;
                    }
                    openWordHelper(wordToken, wordContextText, wordLangOverride);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (highlight) {
                        openAnnotationEditor(highlight);
                      } else {
                        openWordHelper(wordToken, wordContextText, wordLangOverride);
                      }
                    }
                  }}
                  className="inline cursor-pointer select-text rounded px-0.5 transition hover:bg-primary/15 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {wordToken}
                </span>,
              );
              lastIdx = idx + wordToken.length;
            }
            if (lastIdx < textSlice.length) {
              parts.push(textSlice.slice(lastIdx));
            }
            return em ? <em key={runIdx}>{parts}</em> : <span key={runIdx}>{parts}</span>;
          };

          const renderRunsList = (
            targetRuns: AnnotatedRun[],
            keyPrefix = "",
            wordContextText = paraText,
            wordLangOverride?: string,
          ) =>
            targetRuns.map((run, runIdx) => {
              const inner = renderRunContent(
                run.text,
                run.em,
                run.highlight,
                runIdx,
                wordContextText,
                wordLangOverride,
              );
              if (run.highlight) {
                const hl = run.highlight;
                return (
                  <mark
                    key={`${keyPrefix}hl-${runIdx}-${hl.id}`}
                    data-annotation-id={hl.id}
                    data-tts-active={run.isSpeaking ? "true" : undefined}
                    onClick={(e) => {
                      if (hasNonCollapsedSelection()) return;
                      e.stopPropagation();
                      openAnnotationEditor(hl);
                    }}
                    className={cn(
                      "cursor-pointer select-text px-0.5 transition-colors",
                      getHighlightStyle(hl.color, theme),
                      activeAnnotation?.id === hl.id &&
                        "ring-2 ring-primary ring-offset-1 ring-offset-reader-bg",
                      run.isSpeaking &&
                        "underline decoration-primary decoration-2 underline-offset-4 ring-1 ring-primary",
                    )}
                  >
                    {inner}
                    {run.endingNotes.length > 0 && (
                      <StickyNote
                        aria-hidden
                        className="ml-0.5 inline h-[0.75em] w-[0.75em] align-super opacity-80"
                      />
                    )}
                  </mark>
                );
              }
              if (run.isSpeaking) {
                return (
                  <span
                    key={`${keyPrefix}tts-${runIdx}`}
                    data-tts-active="true"
                    className={cn(
                      "rounded-[3px] px-0.5 underline decoration-2 underline-offset-4 transition-colors",
                      theme === "dark"
                        ? "bg-amber-400/20 text-amber-50 decoration-amber-300"
                        : "bg-primary/20 decoration-primary",
                    )}
                  >
                    {inner}
                  </span>
                );
              }
              return inner;
            });

          // Bilingual Side-by-Side Layout
          if (bilingualOpen && bilingualLayout === "side-by-side" && !bilingualHideTranslations) {
            const translatedPara = currentPageTranslations?.[i];
            const hasTranslatedPara =
              typeof translatedPara === "string" && translatedPara.length > 0;
            const translatedHighlights = hasTranslatedPara
              ? getParagraphHighlights(annotations, page, i, translatedPara, (s) => s, {
                  language: bilingualTargetLang,
                  isTranslation: true,
                })
              : [];
            const translatedRuns = hasTranslatedPara
              ? buildAnnotatedRuns([{ text: translatedPara, em: false }], translatedHighlights)
              : [];
            return (
              <div
                key={i}
                className="mb-[1.1em] grid grid-cols-1 items-start gap-3 md:grid-cols-2 md:gap-8"
              >
                {heading ? (
                  <h2
                    data-para-idx={i}
                    data-lang={bilingualSourceLang}
                    data-is-translation="false"
                    className={cn(
                      "mt-[0.25em] text-[1.25em] font-bold",
                      readerFont === "default" && "font-display",
                    )}
                  >
                    {renderRunsList(runs)}
                  </h2>
                ) : (
                  <p data-para-idx={i} data-lang={bilingualSourceLang} data-is-translation="false">
                    {renderRunsList(runs)}
                  </p>
                )}
                <div
                  aria-label="Translated paragraph"
                  data-para-idx={hasTranslatedPara ? i : undefined}
                  data-lang={hasTranslatedPara ? bilingualTargetLang : undefined}
                  data-is-translation={hasTranslatedPara ? "true" : undefined}
                  className={cn(
                    "border-l-2 border-primary/25 pl-4 text-reader-fg/90",
                    heading && "mt-[0.25em] text-[1.15em] font-semibold",
                  )}
                >
                  {hasTranslatedPara ? (
                    renderRunsList(translatedRuns, `tr-${i}-`, translatedPara, bilingualTargetLang)
                  ) : (
                    <span className="text-[0.85em] italic text-reader-muted">
                      {bilingualLoading ? "Translating…" : ""}
                    </span>
                  )}
                </div>
              </div>
            );
          }

          // Bilingual Sentence-Level Layout
          if (bilingualOpen && bilingualLayout === "sentence-level") {
            const paraSentences = pageSentenceGroups.get(i) ?? [];
            if (paraSentences.length > 0 && !bilingualHideTranslations) {
              return (
                <div
                  key={i}
                  className={cn(
                    "mb-[1.1em]",
                    heading && "mt-[0.5em] text-[1.2em] font-bold",
                    heading && readerFont === "default" && "font-display",
                  )}
                >
                  {paraSentences.map((sent) => {
                    const sentRuns = sliceAnnotatedRunsForRange(runs, sent.start, sent.end);
                    const translatedSent = currentPageTranslations?.[sent.sentenceIndex];
                    const hasTranslatedSent =
                      typeof translatedSent === "string" && translatedSent.length > 0;
                    const translatedSentHighlights = hasTranslatedSent
                      ? getParagraphHighlights(annotations, page, i, translatedSent, (s) => s, {
                          language: bilingualTargetLang,
                          isTranslation: true,
                          sentenceIndex: sent.sentenceIndex,
                        })
                      : [];
                    const translatedSentRuns = hasTranslatedSent
                      ? buildAnnotatedRuns(
                          [{ text: translatedSent, em: false }],
                          translatedSentHighlights,
                        )
                      : [];
                    return (
                      <div key={sent.sentenceIndex} className="mb-2.5 last:mb-0">
                        <div
                          data-para-idx={i}
                          data-seg-offset={sent.start}
                          data-lang={bilingualSourceLang}
                          data-is-translation="false"
                        >
                          {renderRunsList(sentRuns, `s${sent.sentenceIndex}-`)}
                        </div>
                        <div
                          aria-label="Translated sentence"
                          data-para-idx={hasTranslatedSent ? i : undefined}
                          data-sent-idx={hasTranslatedSent ? sent.sentenceIndex : undefined}
                          data-lang={hasTranslatedSent ? bilingualTargetLang : undefined}
                          data-is-translation={hasTranslatedSent ? "true" : undefined}
                          className="mt-0.5 border-l-2 border-primary/35 pl-3 text-[0.86em] font-normal leading-relaxed text-reader-muted"
                        >
                          {hasTranslatedSent ? (
                            renderRunsList(
                              translatedSentRuns,
                              `trs${sent.sentenceIndex}-`,
                              translatedSent,
                              bilingualTargetLang,
                            )
                          ) : (
                            <span className="italic">{bilingualLoading ? "Translating…" : ""}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            }
          }

          const renderedRuns = renderRunsList(runs);

          return heading ? (
            <h2
              key={i}
              data-para-idx={i}
              data-lang={bilingualSourceLang}
              data-is-translation="false"
              className={cn(
                "mb-[1em] mt-[0.5em] text-center text-[1.25em] font-bold",
                readerFont === "default" && "font-display",
              )}
            >
              {renderedRuns}
            </h2>
          ) : (
            <p
              key={i}
              data-para-idx={i}
              data-lang={bilingualSourceLang}
              data-is-translation="false"
              className="mb-[1em]"
            >
              {renderedRuns}
            </p>
          );
        })}
      </article>

      {/* Floating Selection Toolbar for Highlighting & Adding Notes */}
      {pendingSelection && (
        <div
          role="toolbar"
          aria-label="Passage highlight options"
          style={{ top: pendingSelection.top, left: pendingSelection.left }}
          className="fixed z-40 flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-card px-3 py-1.5 text-card-foreground shadow-xl sm:rounded-full"
        >
          <span className="pr-1 text-xs font-semibold text-muted-foreground">Highlight:</span>
          {HIGHLIGHT_COLOR_OPTIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={`Highlight in ${c.label}`}
              title={`Highlight in ${c.label}`}
              onClick={() => createHighlightFromSelection(c.id, false)}
              className={cn(
                "h-6 w-6 rounded-full border-2 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring",
                c.swatchClass,
              )}
            />
          ))}
          <div className="mx-1 h-4 w-px bg-border" aria-hidden />
          <button
            type="button"
            onClick={() => createHighlightFromSelection("yellow", true)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground hover:opacity-90"
          >
            <NotebookPen className="h-3.5 w-3.5" aria-hidden />
            Add note
          </button>
          {!/\s/.test(pendingSelection.quote) && pendingSelection.quote.length <= 40 && (
            <button
              type="button"
              onClick={() => {
                const word = pendingSelection.quote;
                const langOverride = pendingSelection.isTranslation
                  ? pendingSelection.language
                  : undefined;
                window.getSelection()?.removeAllRanges();
                setPendingSelection(null);
                void openWordHelper(word, word, langOverride);
              }}
              className="shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold text-primary hover:bg-secondary"
            >
              Ask Lex
            </button>
          )}
        </div>
      )}

      {/* Annotation Editor Popover (Edit note / Change color / Delete) */}
      {activeAnnotation && (
        <aside
          aria-label="Highlight and note editor"
          className="fixed bottom-20 left-4 right-4 z-30 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:left-auto sm:right-4 sm:w-96"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">Highlight & Note</p>
              <p className="text-xs text-muted-foreground">
                Page {activeAnnotation.page + 1}
                {activeAnnotation.chapterTitle ? ` · ${activeAnnotation.chapterTitle}` : ""}
                {activeAnnotation.isTranslation && activeAnnotation.language
                  ? ` · ${getBilingualLanguageLabel(activeAnnotation.language)}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close annotation editor"
              onClick={() => setActiveAnnotation(null)}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <blockquote className="mt-2 line-clamp-3 rounded-xl bg-muted/60 p-2.5 text-xs italic text-muted-foreground">
            “{activeAnnotation.quote}”
          </blockquote>

          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Color:</span>
            {HIGHLIGHT_COLOR_OPTIONS.map((c) => {
              const selected = activeAnnotation.color === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Change highlight color to ${c.label}`}
                  aria-pressed={selected}
                  onClick={() => handleChangeAnnotationColor(c.id)}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border-2 transition",
                    c.swatchClass,
                    selected && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                  )}
                >
                  {selected && <Check className="h-3.5 w-3.5 text-stone-900" aria-hidden />}
                </button>
              );
            })}
          </div>

          <label className="mt-3 block text-xs font-semibold">
            Personal note
            <textarea
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a thought, question, or summary about this passage…"
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-2 focus:outline-ring"
            />
          </label>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveAnnotationNote}
                className="rounded-full text-xs font-bold"
              >
                Save note
              </Button>
              {!/\s/.test(activeAnnotation.quote.trim()) &&
                activeAnnotation.quote.trim().length <= 40 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const word = activeAnnotation.quote.trim();
                      const langOverride = activeAnnotation.isTranslation
                        ? activeAnnotation.language
                        : undefined;
                      setActiveAnnotation(null);
                      void openWordHelper(word, word, langOverride);
                    }}
                    className="rounded-full text-xs"
                  >
                    Ask Lex
                  </Button>
                )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Delete highlight"
              onClick={() => handleDeleteAnnotation(activeAnnotation.id)}
              className="rounded-full text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
            </Button>
          </div>
        </aside>
      )}

      {/* Annotations & Highlights Drawer */}
      {notesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Highlights and personal notes"
          className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-md flex-col bg-card p-5 text-card-foreground shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold">
                  Highlights & Notes ({annotations.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Saved to their exact locations for this book.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close highlights drawer"
                onClick={() => setNotesOpen(false)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            {annotations.length > 0 && (
              <div className="mt-4 space-y-2 border-b border-border pb-3">
                <input
                  value={notesSearch}
                  onChange={(e) => setNotesSearch(e.target.value)}
                  placeholder="Search highlights or notes…"
                  aria-label="Search highlights or notes"
                  className="w-full rounded-full border border-input bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNotesColorFilter("all")}
                    className={cn(
                      "rounded-md px-2 py-1 text-xs font-semibold transition",
                      notesColorFilter === "all"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    All colors
                  </button>
                  {HIGHLIGHT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Filter by ${c.label}`}
                      onClick={() => setNotesColorFilter(c.id)}
                      className={cn(
                        "flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition",
                        notesColorFilter === c.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className={cn("h-2.5 w-2.5 rounded-full border", c.swatchClass)} />
                      {c.label.split(" ")[1]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setNotesOnlyWithText((v) => !v)}
                    className={cn(
                      "ml-auto rounded-md px-2 py-1 text-xs font-semibold transition",
                      notesOnlyWithText
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    Notes only
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
              {annotations.length === 0 ? (
                <div className="rounded-2xl bg-muted/60 p-6 text-center text-sm text-muted-foreground">
                  Select any passage while reading to highlight it in color and save your personal
                  notes.
                </div>
              ) : filteredDrawerAnnotations.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground">
                  No highlights match the current filter.
                </p>
              ) : (
                filteredDrawerAnnotations.map((ann) => {
                  const colorInfo =
                    HIGHLIGHT_COLOR_OPTIONS.find((c) => c.id === ann.color) ??
                    HIGHLIGHT_COLOR_OPTIONS[0]!;
                  return (
                    <div
                      key={ann.id}
                      className="space-y-2 rounded-2xl border border-border bg-background/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <span
                            className={cn(
                              "inline-block h-2.5 w-2.5 rounded-full border",
                              colorInfo.swatchClass,
                            )}
                            aria-hidden
                          />
                          <span>Page {ann.page + 1}</span>
                          {ann.chapterTitle && (
                            <>
                              <span aria-hidden>·</span>
                              <span className="line-clamp-1 max-w-44">{ann.chapterTitle}</span>
                            </>
                          )}
                          {ann.isTranslation && ann.language && (
                            <>
                              <span aria-hidden>·</span>
                              <span>{getBilingualLanguageLabel(ann.language)}</span>
                            </>
                          )}
                        </span>
                      </div>

                      <p className="text-sm italic text-foreground/90">“{ann.quote}”</p>

                      {ann.note.trim() ? (
                        <p className="rounded-xl bg-secondary/60 px-3 py-2 text-xs text-secondary-foreground">
                          {ann.note}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">No note added</p>
                      )}

                      <div className="flex items-center gap-2 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (ann.isTranslation && ann.language) {
                              setBilingualOpen(true);
                              setBilingualHideTranslations(false);
                              setBilingualTargetLang(normalizeTranslateLang(ann.language));
                              if (ann.sentenceIndex !== undefined) {
                                setBilingualLayout("sentence-level");
                              }
                            }
                            setScrollToAnnotationId(ann.id);
                            setPage(ann.page);
                            setNotesOpen(false);
                          }}
                          className="font-bold text-primary hover:underline"
                        >
                          Go to passage
                        </button>
                        <span aria-hidden className="text-muted-foreground">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (ann.isTranslation && ann.language) {
                              setBilingualOpen(true);
                              setBilingualHideTranslations(false);
                              setBilingualTargetLang(normalizeTranslateLang(ann.language));
                              if (ann.sentenceIndex !== undefined) {
                                setBilingualLayout("sentence-level");
                              }
                            }
                            setPage(ann.page);
                            setScrollToAnnotationId(ann.id);
                            openAnnotationEditor(ann);
                            setNotesOpen(false);
                          }}
                          className="font-semibold text-foreground hover:underline"
                        >
                          Edit note
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete highlight on page ${ann.page + 1}`}
                          onClick={() => handleDeleteAnnotation(ann.id)}
                          className="ml-auto text-destructive hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Book Information & Licensing Drawer */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Book information and licensing"
          className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-md flex-col bg-card p-5 text-card-foreground shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="font-display text-xl font-bold">Book Information &amp; Licensing</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Source attribution, digitization credits, transcriber&apos;s notes, and license
                  notices moved here from the reading text.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close book information"
                onClick={() => setInfoOpen(false)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="mt-4 flex-1 overflow-y-auto pr-1">
              <BookInfoContent
                book={meta.data}
                bookId={bookId}
                sourceInfo={text.data?.ok ? text.data.info : undefined}
                compact
              />
              <div className="mt-4 border-t border-border pt-3">
                <Link
                  to="/book/$id"
                  params={{ id: String(bookId) }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                >
                  Open full book details page
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lex Tap-to-Define Floating Assistant */}
      {selectedWord && (
        <aside
          aria-label="Lex Word Helper"
          className="fixed bottom-20 right-4 z-30 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border-2 border-primary/30 bg-card p-4 text-card-foreground shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-primary">
                Lex Vocabulary Helper
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <h3 className="font-display text-xl font-bold">
                  {lexResult?.ok && lexResult.definition
                    ? lexResult.definition.word
                    : selectedWord.word}
                </h3>
                {lexResult?.ok && lexResult.definition?.pos && (
                  <span className="text-xs italic text-muted-foreground">
                    {lexResult.definition.pos}
                  </span>
                )}
              </div>
              {lexResult?.ok && lexResult.definition?.pronunciation && (
                <p className="text-xs text-muted-foreground">
                  {lexResult.definition.pronunciation}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Listen to pronunciation"
                onClick={() => {
                  if (ttsStatus === "playing") handlePauseTts();
                  speakWord(
                    selectedWord.word,
                    selectedWord.isChineseChar
                      ? "zh-CN"
                      : mapBookLanguageToBcp47(meta.data?.languages),
                  );
                }}
                className="rounded-full p-1.5 text-primary hover:bg-secondary"
              >
                <Volume2 className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Close Lex word helper"
                onClick={() => setSelectedWord(null)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="mt-3 text-sm">
            {lexLoading && (
              <p className="inline-flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Looking up word…
              </p>
            )}
            {!lexLoading && lexResult?.ok && lexResult.definition && (
              <div className="space-y-2">
                <p>{lexResult.definition.definition}</p>
                {(lexResult.definition.example || selectedWord.contextSentence) && (
                  <p className="rounded-xl bg-secondary/70 p-2 text-xs italic text-secondary-foreground">
                    “{lexResult.definition.example ?? selectedWord.contextSentence}”
                  </p>
                )}
              </div>
            )}
            {!lexLoading && lexResult?.ok && lexResult.translation && (
              <div className="space-y-2">
                <p className="font-semibold">
                  Meaning in English: <span className="text-primary">{lexResult.translation}</span>
                </p>
                {selectedWord.contextSentence && (
                  <p className="rounded-xl bg-secondary/70 p-2 text-xs italic text-secondary-foreground">
                    In this book: “{selectedWord.contextSentence}”
                  </p>
                )}
              </div>
            )}
            {!lexLoading && lexResult && !lexResult.ok && (
              <p className="text-muted-foreground">{lexResult.message}</p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
            {lexResult?.ok ? (
              <Button
                type="button"
                size="sm"
                variant={wordSaved ? "secondary" : "default"}
                onClick={handleSaveVocab}
                className="rounded-full text-xs font-bold"
              >
                <BookMarked className="h-3.5 w-3.5" aria-hidden />
                {wordSaved ? "Saved in Notebook ✓" : "Save to Notebook"}
              </Button>
            ) : (
              <span />
            )}
            <Link to="/lex" className="text-xs font-semibold text-primary hover:underline">
              Open Ask Lex →
            </Link>
          </div>
        </aside>
      )}

      {/* Optional Interactive Chapter Quiz Modal */}
      {quizOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chapter comprehension and vocabulary quiz"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-card p-6 text-card-foreground shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden /> Optional Reading Quiz
                </span>
                <h2 className="mt-1 font-display text-2xl font-bold">
                  {activeChapter?.chapterTitle ?? "Chapter Check-in"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Answer questions about what you read to earn Fossil Energy ⚡ for your dinosaurs.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close quiz"
                onClick={() => setQuizOpen(false)}
                className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            {quizLoading && (
              <div className="py-12 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" aria-hidden />
                <p className="mt-3 text-sm text-muted-foreground">
                  Lex is preparing comprehension & vocabulary questions from this chapter…
                </p>
              </div>
            )}

            {!quizLoading && quizData && quizData.questions.length === 0 && (
              <div className="mt-6 rounded-2xl bg-muted p-4 text-center text-sm">
                This short section doesn’t have enough prose for a quiz yet. Read a few more pages
                and try again!
              </div>
            )}

            {!quizLoading && quizData && quizData.questions.length > 0 && (
              <div className="mt-5 space-y-5">
                {quizSubmitted && (
                  <div
                    className={cn(
                      "rounded-2xl p-4",
                      quizSubmitted.passed
                        ? "bg-primary/10 text-foreground"
                        : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-2 font-display text-lg font-bold">
                        <Award className="h-5 w-5 text-primary" aria-hidden />
                        Score: {quizSubmitted.score} / {quizSubmitted.total} (
                        {quizSubmitted.passed ? "Quiz Passed!" : "Good Effort!"})
                      </p>
                      <div className="flex flex-wrap gap-2 text-xs font-bold">
                        {quizSubmitted.energyEarned > 0 && (
                          <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">
                            +{quizSubmitted.energyEarned} Fossil Energy ⚡
                          </span>
                        )}
                        {quizSubmitted.eggsEarned > 0 && (
                          <span className="rounded-full bg-accent px-2.5 py-1 text-accent-foreground">
                            +{quizSubmitted.eggsEarned} Dino Eggs 🥚
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {quizData.questions.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  return (
                    <div key={q.id} className="rounded-2xl border border-border p-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                        <HelpCircle className="h-3.5 w-3.5 text-primary" aria-hidden />
                        {q.kind === "vocabulary" ? "Vocabulary" : "Comprehension"} · Question{" "}
                        {qIdx + 1}
                      </div>
                      <p className="mt-1 font-semibold">{q.prompt}</p>
                      {q.contextQuote && (
                        <blockquote className="mt-2 rounded-xl bg-muted p-2.5 text-xs italic text-muted-foreground">
                          “{q.contextQuote}”
                        </blockquote>
                      )}
                      <div className="mt-3 space-y-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isCorrect = q.correctIndex === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={Boolean(quizSubmitted)}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={cn(
                                "flex w-full items-start gap-2 rounded-xl border p-2.5 text-left text-sm transition",
                                !quizSubmitted &&
                                  isSelected &&
                                  "border-primary bg-primary/10 font-semibold",
                                !quizSubmitted && !isSelected && "border-border hover:bg-muted",
                                quizSubmitted &&
                                  isCorrect &&
                                  "border-primary bg-primary/15 font-semibold",
                                quizSubmitted &&
                                  isSelected &&
                                  !isCorrect &&
                                  "border-destructive bg-destructive/10 text-destructive",
                              )}
                            >
                              <span className="font-bold">{String.fromCharCode(65 + oIdx)}.</span>
                              <span className="flex-1">{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <p className="mt-2 text-xs text-muted-foreground">{q.explanation}</p>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {!quizSubmitted ? (
                    <Button
                      type="button"
                      disabled={Object.keys(quizAnswers).length < quizData.questions.length}
                      onClick={submitQuizAnswers}
                      className="rounded-full font-bold"
                    >
                      Submit answers & earn Fossil Energy ⚡
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setQuizSubmitted(null);
                          setQuizAnswers({});
                        }}
                        className="rounded-full"
                      >
                        Try again
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setQuizOpen(false)}
                        className="rounded-full font-bold"
                      >
                        Back to reading
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <LexCompanion
        bookId={bookId}
        bookTitle={meta.data ? normalizeTitle(meta.data.title).fullTitle : undefined}
        authors={meta.data ? authorsOf(meta.data) : undefined}
        bookLanguage={effectiveBookLangs?.[0]}
        chapterTitle={activeChapter?.chapterTitle}
        pageNumber={page + 1}
        totalPages={total}
        readerName={profile?.display_name}
        profileId={profile?.id}
        open={lexCompanionOpen}
        onOpenChange={(next) => {
          setLexCompanionOpen(next);
          if (next) {
            setSelectedWord(null);
            setActiveAnnotation(null);
          }
        }}
        onJumpToPage={(pageIdx) => {
          setPage(Math.max(0, Math.min(pageIdx, Math.max(0, total - 1))));
        }}
        hiddenByOverlay={
          a11yOpen ||
          notesOpen ||
          infoOpen ||
          quizOpen ||
          Boolean(selectedWord) ||
          Boolean(activeAnnotation)
        }
      />

      <ReadingAccessibilityPanel
        open={a11yOpen}
        onClose={() => setA11yOpen(false)}
        settings={readingA11y}
        onChange={updateReadingA11y}
        onReset={handleResetReadingA11y}
        returnFocusRef={a11yTriggerRef}
      />

      <footer className="sticky bottom-0 border-t border-border/40 bg-reader-bg/95 px-3 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
            className="rounded-full p-3 disabled:opacity-30"
            aria-label="Previous page"
          >
            <ChevronLeft aria-hidden />
          </button>
          <div className="flex-1 text-center text-sm text-reader-muted" aria-live="polite">
            Page {page + 1} of {total} · {Math.round(((page + 1) / total) * 100)}%
            <div className="text-xs">
              Session: {Math.floor(activeSec / 60)}m {activeSec % 60}s{" "}
              {activeSec < minSec ? `(eggs after ${Math.ceil(minSec / 60)} min)` : "✓ earning eggs"}
            </div>
          </div>
          {last ? (
            <button
              onClick={completeBook}
              className="rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground"
            >
              Finish book
            </button>
          ) : (
            <button
              onClick={() => setPage(page + 1)}
              className="rounded-full p-3"
              aria-label="Next page"
            >
              <ChevronRight />
            </button>
          )}
          <button
            onClick={() => finish(true)}
            className="hidden rounded-full border border-current px-3 py-1.5 text-sm font-bold sm:block"
          >
            Collect eggs
          </button>
        </div>
      </footer>
    </div>
  );
}
