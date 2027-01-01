import { scopedStorageGet, scopedStorageRemove, scopedStorageSet } from "./account-switcher";
import { getLexLanguageDirection, type LexResponseLanguage } from "./lex-chat";
import { normalizeLexProfileId } from "./lex-memory";

export const LEX_USAGE_TIMER_STORAGE_KEY = "bibliosaurus:lex-usage-timer:v1";

export type LexReminderConfig = {
  /** First reminder after 10 minutes of active chatting. */
  firstReminderMs: number;
  /** Second reminder after 20 minutes of active chatting. */
  secondReminderMs: number;
  /** Repeat interval after the second reminder (every additional 10 minutes). */
  repeatIntervalMs: number;
  /** Pause the active timer after 2 consecutive minutes of no chat activity. */
  inactivityPauseMs: number;
  /** Reset the session completely after 15 consecutive minutes without chat activity. */
  sessionResetMs: number;
  /** Polling tick resolution while chat is open and active. */
  tickIntervalMs: number;
};

/**
 * Centralized production timing intervals for healthy Lex chat reminders.
 * All decisions are deterministic and run locally with zero AI API calls.
 */
export const LEX_REMINDER_CONFIG: LexReminderConfig = {
  firstReminderMs: 10 * 60 * 1000,
  secondReminderMs: 20 * 60 * 1000,
  repeatIntervalMs: 10 * 60 * 1000,
  inactivityPauseMs: 2 * 60 * 1000,
  sessionResetMs: 15 * 60 * 1000,
  tickIntervalMs: 1000,
};

export type LexReminderKind = "first" | "repeat";

/**
 * Minimal timing state persisted per user profile.
 * Intentionally stores zero conversation text, prompts, or book content.
 */
export type LexUsageTimerState = {
  sessionStarted: boolean;
  activeMs: number;
  lastActivityAt: number | null;
  lastTriggeredThresholdMs: number;
  activeReminderThresholdMs: number | null;
  activeReminderKind: LexReminderKind | null;
};

/**
 * Safety categories where routine break reminders MUST be deferred so
 * safety responses are delivered clearly without interrupting the student.
 */
export const SAFETY_INTERRUPT_PROTECTED_CATEGORIES = new Set([
  "self_harm_or_crisis",
  "bullying_or_abuse_disclosure",
  "emotional_distress",
]);

export function isSafetySensitiveCategory(category?: string | null | undefined): boolean {
  if (!category) return false;
  return SAFETY_INTERRUPT_PROTECTED_CATEGORIES.has(category);
}

export function createEmptyTimerState(): LexUsageTimerState {
  return {
    sessionStarted: false,
    activeMs: 0,
    lastActivityAt: null,
    lastTriggeredThresholdMs: 0,
    activeReminderThresholdMs: null,
    activeReminderKind: null,
  };
}

export function sanitizeTimerState(raw: unknown): LexUsageTimerState {
  if (!raw || typeof raw !== "object") return createEmptyTimerState();
  const obj = raw as Partial<LexUsageTimerState>;
  const sessionStarted = obj.sessionStarted === true;
  const activeMs =
    typeof obj.activeMs === "number" && Number.isFinite(obj.activeMs) && obj.activeMs >= 0
      ? Math.floor(obj.activeMs)
      : 0;
  const lastActivityAt =
    typeof obj.lastActivityAt === "number" &&
    Number.isFinite(obj.lastActivityAt) &&
    obj.lastActivityAt > 0
      ? Math.floor(obj.lastActivityAt)
      : null;
  const lastTriggeredThresholdMs =
    typeof obj.lastTriggeredThresholdMs === "number" &&
    Number.isFinite(obj.lastTriggeredThresholdMs) &&
    obj.lastTriggeredThresholdMs >= 0
      ? Math.floor(obj.lastTriggeredThresholdMs)
      : 0;
  const activeReminderKind: LexReminderKind | null =
    obj.activeReminderKind === "first" || obj.activeReminderKind === "repeat"
      ? obj.activeReminderKind
      : null;
  const activeReminderThresholdMs =
    activeReminderKind !== null &&
    typeof obj.activeReminderThresholdMs === "number" &&
    Number.isFinite(obj.activeReminderThresholdMs) &&
    obj.activeReminderThresholdMs > 0
      ? Math.floor(obj.activeReminderThresholdMs)
      : null;

  if (!sessionStarted || lastActivityAt === null) {
    return createEmptyTimerState();
  }

  return {
    sessionStarted,
    activeMs,
    lastActivityAt,
    lastTriggeredThresholdMs,
    activeReminderThresholdMs,
    activeReminderKind: activeReminderThresholdMs !== null ? activeReminderKind : null,
  };
}

function getTimerStorageScope(profileId?: string | null | undefined): string {
  return normalizeLexProfileId(profileId);
}

export function loadLexTimerState(
  profileId?: string | null | undefined,
  now = Date.now(),
  config: LexReminderConfig = LEX_REMINDER_CONFIG,
): LexUsageTimerState {
  try {
    const raw = scopedStorageGet(LEX_USAGE_TIMER_STORAGE_KEY, getTimerStorageScope(profileId));
    if (!raw) return createEmptyTimerState();
    const parsed = sanitizeTimerState(JSON.parse(raw));
    if (shouldResetSession(parsed, now, config)) {
      const fresh = createEmptyTimerState();
      saveLexTimerState(profileId, fresh);
      return fresh;
    }
    return parsed;
  } catch {
    return createEmptyTimerState();
  }
}

export function saveLexTimerState(
  profileId: string | null | undefined,
  state: LexUsageTimerState,
): void {
  try {
    scopedStorageSet(
      LEX_USAGE_TIMER_STORAGE_KEY,
      JSON.stringify(state),
      getTimerStorageScope(profileId),
    );
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

export function clearLexTimerState(profileId?: string | null | undefined): void {
  try {
    scopedStorageRemove(LEX_USAGE_TIMER_STORAGE_KEY, getTimerStorageScope(profileId));
  } catch {
    // Ignore storage access errors.
  }
}

export function shouldResetSession(
  state: LexUsageTimerState,
  now: number,
  config: LexReminderConfig = LEX_REMINDER_CONFIG,
): boolean {
  if (!state.sessionStarted || state.lastActivityAt === null) return false;
  return now - state.lastActivityAt >= config.sessionResetMs;
}

export function isTimerPausedForInactivity(
  state: LexUsageTimerState,
  now: number,
  config: LexReminderConfig = LEX_REMINDER_CONFIG,
): boolean {
  if (!state.sessionStarted || state.lastActivityAt === null) return true;
  return now - state.lastActivityAt >= config.inactivityPauseMs;
}

/**
 * Returns the highest reminder threshold reached that has not yet been triggered,
 * or null if no new reminder is due.
 *
 * Schedule with default config:
 * - 10 min -> "first"
 * - 20 min -> "repeat"
 * - 30 min, 40 min, 50 min, ... -> "repeat"
 */
export function getDueReminder(
  activeMs: number,
  lastTriggeredThresholdMs: number,
  config: LexReminderConfig = LEX_REMINDER_CONFIG,
): { thresholdMs: number; kind: LexReminderKind } | null {
  if (activeMs < config.firstReminderMs) return null;

  let thresholdMs: number;
  let kind: LexReminderKind;

  if (activeMs < config.secondReminderMs) {
    thresholdMs = config.firstReminderMs;
    kind = "first";
  } else {
    const extraIntervals = Math.floor(
      (activeMs - config.secondReminderMs) / config.repeatIntervalMs,
    );
    thresholdMs = config.secondReminderMs + extraIntervals * config.repeatIntervalMs;
    kind = "repeat";
  }

  if (thresholdMs <= lastTriggeredThresholdMs) return null;
  return { thresholdMs, kind };
}

/**
 * Pure transition that advances the active chat timer from `prevTickAt` to `now`.
 * Only counts time while chat is open, foregrounded, started, and within the
 * 2-minute inactivity window. Resets after 15 consecutive idle minutes.
 */
export function advanceTimerState(
  state: LexUsageTimerState,
  params: {
    prevTickAt: number;
    now: number;
    isOpen: boolean;
    isVisible: boolean;
    suppressReminders: boolean;
    config?: LexReminderConfig | undefined;
  },
): { state: LexUsageTimerState; changed: boolean } {
  const config = params.config ?? LEX_REMINDER_CONFIG;
  const { prevTickAt, now, isOpen, isVisible, suppressReminders } = params;

  if (!state.sessionStarted || state.lastActivityAt === null) {
    return { state, changed: false };
  }

  // Always check whether 15 consecutive minutes have passed without chat activity.
  if (shouldResetSession(state, now, config)) {
    return { state: createEmptyTimerState(), changed: true };
  }

  let nextActiveMs = state.activeMs;

  if (isOpen && isVisible && now > prevTickAt) {
    const activeCutoff = state.lastActivityAt + config.inactivityPauseMs;
    const countableEnd = Math.min(now, activeCutoff);
    if (countableEnd > prevTickAt) {
      nextActiveMs += countableEnd - prevTickAt;
    }
  }

  let nextLastTriggered = state.lastTriggeredThresholdMs;
  let nextReminderThreshold = state.activeReminderThresholdMs;
  let nextReminderKind = state.activeReminderKind;

  if (!suppressReminders && nextReminderThreshold === null && isOpen && isVisible) {
    const due = getDueReminder(nextActiveMs, nextLastTriggered, config);
    if (due) {
      nextLastTriggered = due.thresholdMs;
      nextReminderThreshold = due.thresholdMs;
      nextReminderKind = due.kind;
    }
  }

  const changed =
    nextActiveMs !== state.activeMs ||
    nextLastTriggered !== state.lastTriggeredThresholdMs ||
    nextReminderThreshold !== state.activeReminderThresholdMs ||
    nextReminderKind !== state.activeReminderKind;

  if (!changed) return { state, changed: false };

  return {
    state: {
      ...state,
      activeMs: nextActiveMs,
      lastTriggeredThresholdMs: nextLastTriggered,
      activeReminderThresholdMs: nextReminderThreshold,
      activeReminderKind: nextReminderKind,
    },
    changed: true,
  };
}

/**
 * Pure transition when a student interacts inside the open Lex chat panel.
 * Starts the session only when `startSession` is true (first sent message).
 */
export function recordChatActivity(
  state: LexUsageTimerState,
  now: number,
  options: {
    startSession?: boolean | undefined;
    config?: LexReminderConfig | undefined;
  } = {},
): LexUsageTimerState {
  const config = options.config ?? LEX_REMINDER_CONFIG;
  const base = shouldResetSession(state, now, config) ? createEmptyTimerState() : state;

  if (!base.sessionStarted) {
    if (!options.startSession) return base;
    return {
      sessionStarted: true,
      activeMs: 0,
      lastActivityAt: now,
      lastTriggeredThresholdMs: 0,
      activeReminderThresholdMs: null,
      activeReminderKind: null,
    };
  }

  return {
    ...base,
    lastActivityAt: now,
  };
}

/**
 * Dismisses the visible reminder without resetting accumulated active chat time
 * or the triggered threshold history.
 */
export function dismissActiveReminder(
  state: LexUsageTimerState,
  now: number,
  touchActivity: boolean,
): LexUsageTimerState {
  return {
    ...state,
    activeReminderThresholdMs: null,
    activeReminderKind: null,
    lastActivityAt: touchActivity && state.sessionStarted ? now : state.lastActivityAt,
  };
}

export type LexReminderCopy = {
  firstMessage: string;
  repeatMessage: (minutes: number) => string;
  backToReading: string;
  continueChatting: string;
  regionLabel: string;
};

/**
 * Friendly, calm, non-guilting break reminder copy across all supported
 * Lex response languages and interface languages (including nl and fi).
 */
export const LEX_REMINDER_TRANSLATIONS: Record<string, LexReminderCopy> = {
  en: {
    firstMessage:
      "🦕 A little reminder! I'm an AI reading buddy, not a real person. We've been chatting for a while. How about taking a break and enjoying your book?",
    repeatMessage: (minutes) =>
      `📚 Time for a reading break! You've been chatting with me for ${minutes} minutes. Try reading a few pages on your own or taking a short break from the screen.`,
    backToReading: "Back to Reading",
    continueChatting: "Continue Chatting",
    regionLabel: "Friendly reading break reminder",
  },
  "zh-CN": {
    firstMessage:
      "🦕 小提醒！我是 AI 阅读伙伴，不是真人。我们已经聊了一会儿啦，要不要休息一下，继续享受你的书呢？",
    repeatMessage: (minutes) =>
      `📚 该休息一下、回到阅读啦！你已经和我聊了 ${minutes} 分钟。试着自己读几页书，或者让眼睛离开屏幕放松一会儿吧。`,
    backToReading: "回到阅读",
    continueChatting: "继续聊天",
    regionLabel: "友善的阅读休息提醒",
  },
  "zh-TW": {
    firstMessage:
      "🦕 小提醒！我是 AI 閱讀夥伴，不是真人。我們已經聊了一會兒囉，要不要休息一下，繼續享受你的書呢？",
    repeatMessage: (minutes) =>
      `📚 該休息一下、回到閱讀囉！你已經和我聊了 ${minutes} 分鐘。試著自己讀幾頁書，或者讓眼睛離開螢幕放鬆一會兒吧。`,
    backToReading: "回到閱讀",
    continueChatting: "繼續聊天",
    regionLabel: "友善的閱讀休息提醒",
  },
  es: {
    firstMessage:
      "🦕 ¡Un pequeño recordatorio! Soy un compañero de lectura de IA, no una persona real. Llevamos un rato charlando. ¿Qué tal si haces una pausa y disfrutas de tu libro?",
    repeatMessage: (minutes) =>
      `📚 ¡Hora de un descanso para leer! Llevas ${minutes} minutos charlando conmigo. Prueba a leer unas páginas por tu cuenta o descansa un momento de la pantalla.`,
    backToReading: "Volver a leer",
    continueChatting: "Seguir charlando",
    regionLabel: "Recordatorio amable de descanso de lectura",
  },
  fr: {
    firstMessage:
      "🦕 Petit rappel ! Je suis un compagnon de lecture IA, pas une vraie personne. On discute depuis un moment. Et si tu faisais une pause pour profiter de ton livre ?",
    repeatMessage: (minutes) =>
      `📚 C’est l’heure d’une pause lecture ! Tu discutes avec moi depuis ${minutes} minutes. Essaie de lire quelques pages par toi-même ou de faire une courte pause loin de l’écran.`,
    backToReading: "Retour à la lecture",
    continueChatting: "Continuer à discuter",
    regionLabel: "Rappel amical de pause lecture",
  },
  de: {
    firstMessage:
      "🦕 Eine kleine Erinnerung! Ich bin ein KI-Lesebegleiter, kein echter Mensch. Wir plaudern schon eine Weile. Wie wäre es mit einer Pause und ein bisschen Lesezeit?",
    repeatMessage: (minutes) =>
      `📚 Zeit für eine Lesepause! Du chattest schon seit ${minutes} Minuten mit mir. Lies doch ein paar Seiten selbst oder mach eine kurze Pause vom Bildschirm.`,
    backToReading: "Zurück zum Lesen",
    continueChatting: "Weiter chatten",
    regionLabel: "Freundliche Erinnerung an eine Lesepause",
  },
  pt: {
    firstMessage:
      "🦕 Um pequeno lembrete! Sou um companheiro de leitura de IA, não uma pessoa real. Já estamos conversando há um tempinho. Que tal fazer uma pausa e curtir seu livro?",
    repeatMessage: (minutes) =>
      `📚 Hora de uma pausa para ler! Você está conversando comigo há ${minutes} minutos. Tente ler algumas páginas por conta própria ou descanse um pouco da tela.`,
    backToReading: "Voltar a ler",
    continueChatting: "Continuar conversando",
    regionLabel: "Lembrete amigável de pausa para leitura",
  },
  it: {
    firstMessage:
      "🦕 Un piccolo promemoria! Sono un compagno di lettura IA, non una persona reale. Stiamo chiacchierando da un po’. Che ne dici di fare una pausa e goderti il tuo libro?",
    repeatMessage: (minutes) =>
      `📚 È ora di una pausa di lettura! Stai chiacchierando con me da ${minutes} minuti. Prova a leggere qualche pagina da solo o fai una breve pausa dallo schermo.`,
    backToReading: "Torna alla lettura",
    continueChatting: "Continua a chattare",
    regionLabel: "Promemoria gentile per la pausa di lettura",
  },
  ja: {
    firstMessage:
      "🦕 ちょっとしたお知らせです！ぼくはAIの読書パートナーで、本当の人間ではありません。しばらくお話ししましたね。ひと休みして、本を楽しみませんか？",
    repeatMessage: (minutes) =>
      `📚 読書休憩の時間です！ぼくと${minutes}分間お話ししました。自分のペースで数ページ読んでみたり、画面から少し目を休めたりしてみましょう。`,
    backToReading: "読書に戻る",
    continueChatting: "会話を続ける",
    regionLabel: "やさしい読書休憩のお知らせ",
  },
  ko: {
    firstMessage:
      "🦕 작은 알림이에요! 저는 AI 독서 친구이지 실제 사람이 아니에요. 한동안 이야기를 나눴네요. 잠깐 쉬면서 책을 즐겨 보는 건 어떨까요?",
    repeatMessage: (minutes) =>
      `📚 독서 휴식 시간이에요! 저와 ${minutes}분 동안 이야기했어요. 혼자서 몇 페이지를 읽어 보거나 화면에서 잠시 눈을 쉬어 보세요.`,
    backToReading: "책 읽기로 돌아가기",
    continueChatting: "계속 대화하기",
    regionLabel: "다정한 독서 휴식 알림",
  },
  ar: {
    firstMessage:
      "🦕 تذكير لطيف! أنا رفيق قراءة بالذكاء الاصطناعي ولست شخصًا حقيقيًا. لقد تحدثنا لبعض الوقت. ما رأيك أن تأخذ استراحة وتستمتع بكتابك؟",
    repeatMessage: (minutes) =>
      `📚 حان وقت استراحة القراءة! لقد كنت تتحدث معي لمدة ${minutes} دقيقة. جرّب قراءة بضع صفحات بمفردك أو خذ استراحة قصيرة من الشاشة.`,
    backToReading: "العودة إلى القراءة",
    continueChatting: "متابعة الدردشة",
    regionLabel: "تذكير لطيف بأخذ استراحة للقراءة",
  },
  hi: {
    firstMessage:
      "🦕 एक छोटा-सा रिमाइंडर! मैं एक AI पढ़ने का साथी हूँ, असली इंसान नहीं। हम कुछ देर से बात कर रहे हैं। क्यों न थोड़ा ब्रेक लेकर अपनी किताब का आनंद लें?",
    repeatMessage: (minutes) =>
      `📚 पढ़ने के ब्रेक का समय हो गया है! आप मुझसे ${minutes} मिनट से बात कर रहे हैं। कुछ पन्ने खुद पढ़कर देखें या स्क्रीन से छोटा-सा ब्रेक लें।`,
    backToReading: "पढ़ने पर वापस जाएँ",
    continueChatting: "बातचीत जारी रखें",
    regionLabel: "दोस्ताना पठन ब्रेक रिमाइंडर",
  },
  ru: {
    firstMessage:
      "🦕 Небольшое напоминание! Я ИИ-помощник по чтению, а не живой человек. Мы уже какое-то время общаемся. Может, сделаешь перерыв и насладишься своей книгой?",
    repeatMessage: (minutes) =>
      `📚 Время сделать перерыв на чтение! Ты общаешься со мной уже ${minutes} минут. Попробуй почитать несколько страниц самостоятельно или немного отдохнуть от экрана.`,
    backToReading: "Вернуться к чтению",
    continueChatting: "Продолжить чат",
    regionLabel: "Дружеское напоминание о перерыве на чтение",
  },
  nl: {
    firstMessage:
      "🦕 Een kleine herinnering! Ik ben een AI-leesmaatje, geen echt persoon. We kletsen al een tijdje. Zullen we even pauze nemen zodat je van je boek kunt genieten?",
    repeatMessage: (minutes) =>
      `📚 Tijd voor een leespauze! Je chat al ${minutes} minuten met mij. Probeer zelf een paar bladzijden te lezen of neem even pauze van het scherm.`,
    backToReading: "Terug naar lezen",
    continueChatting: "Verder chatten",
    regionLabel: "Vriendelijke herinnering voor een leespauze",
  },
  fi: {
    firstMessage:
      "🦕 Pieni muistutus! Olen tekoälylukukaveri, en oikea ihminen. Olemme jutelleet jo hetken. Entä jos pitäisit pienen tauon ja nauttisit kirjastasi?",
    repeatMessage: (minutes) =>
      `📚 Lukutauon aika! Olet jutellut kanssani ${minutes} minuuttia. Kokeile lukea muutama sivu itse tai pidä pieni tauko ruudulta.`,
    backToReading: "Takaisin lukemaan",
    continueChatting: "Jatka keskustelua",
    regionLabel: "Ystävällinen lukutaukomuistutus",
  },
};

export function getLexReminderCopy(lang?: string | null | undefined): LexReminderCopy {
  const code = (lang ?? "en").trim();
  const exact = LEX_REMINDER_TRANSLATIONS[code];
  if (exact) return exact;
  const lower = code.toLowerCase();
  if (lower.startsWith("zh-tw") || lower.startsWith("zh-hk") || lower.startsWith("zh-hant")) {
    return LEX_REMINDER_TRANSLATIONS["zh-TW"]!;
  }
  if (lower.startsWith("zh")) return LEX_REMINDER_TRANSLATIONS["zh-CN"]!;
  const primary = lower.split(/[-_]/)[0] ?? "en";
  return LEX_REMINDER_TRANSLATIONS[primary] ?? LEX_REMINDER_TRANSLATIONS["en"]!;
}

export function getLexReminderDirection(lang?: string | null | undefined): "ltr" | "rtl" {
  const lower = (lang ?? "en").trim().toLowerCase();
  if (lower === "ar" || lower.startsWith("ar-")) return "rtl";
  return getLexLanguageDirection((lang as LexResponseLanguage) ?? "en");
}

/**
 * Formats a threshold duration in whole minutes for display in repeat reminders.
 * With production intervals, 20 min -> 20, 30 min -> 30, etc.
 * If accelerated in dev/tests (e.g. 2000ms representing 20 min), pass `displayMinutesOverride`.
 */
export function getReminderDisplayMinutes(
  thresholdMs: number,
  config: LexReminderConfig = LEX_REMINDER_CONFIG,
): number {
  if (config.secondReminderMs >= 60_000) {
    return Math.max(1, Math.round(thresholdMs / 60_000));
  }
  // When accelerated during development/testing, map thresholds cleanly to 10/20/30/... minutes
  if (thresholdMs <= config.firstReminderMs) return 10;
  const extraSteps = Math.max(
    0,
    Math.round((thresholdMs - config.secondReminderMs) / Math.max(1, config.repeatIntervalMs)),
  );
  return 20 + extraSteps * 10;
}
