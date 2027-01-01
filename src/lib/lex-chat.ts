import type { LexLearningUpdate, LexMemoryContextPayload } from "./lex-memory";

export const LEX_CHAT_MODEL = "gemini-3.5-flash-lite";
export const MAX_LEX_HISTORY_MESSAGES = 12;
export const MAX_LEX_MESSAGE_CHARS = 800;
export const MAX_LEX_HISTORY_ITEM_CHARS = 1200;
export const MAX_LEX_CONTEXT_CHARS = 4500;

export const LEX_SUPPORTED_LANGUAGE_CODES = [
  "en",
  "zh-CN",
  "zh-TW",
  "es",
  "fr",
  "de",
  "pt",
  "it",
  "ja",
  "ko",
  "ar",
  "hi",
  "ru",
] as const;

export type LexResponseLanguage = (typeof LEX_SUPPORTED_LANGUAGE_CODES)[number];

export type LexLanguageOption = {
  value: LexResponseLanguage;
  label: string;
  englishName: string;
  dir: "ltr" | "rtl";
};

export const LEX_LANGUAGE_OPTIONS: LexLanguageOption[] = [
  { value: "en", label: "English", englishName: "English", dir: "ltr" },
  { value: "zh-CN", label: "简体中文", englishName: "Simplified Chinese", dir: "ltr" },
  { value: "zh-TW", label: "繁體中文", englishName: "Traditional Chinese", dir: "ltr" },
  { value: "es", label: "Español", englishName: "Spanish", dir: "ltr" },
  { value: "fr", label: "Français", englishName: "French", dir: "ltr" },
  { value: "de", label: "Deutsch", englishName: "German", dir: "ltr" },
  { value: "pt", label: "Português", englishName: "Portuguese", dir: "ltr" },
  { value: "it", label: "Italiano", englishName: "Italian", dir: "ltr" },
  { value: "ja", label: "日本語", englishName: "Japanese", dir: "ltr" },
  { value: "ko", label: "한국어", englishName: "Korean", dir: "ltr" },
  { value: "ar", label: "العربية", englishName: "Arabic", dir: "rtl" },
  { value: "hi", label: "हिन्दी", englishName: "Hindi", dir: "ltr" },
  { value: "ru", label: "Русский", englishName: "Russian", dir: "ltr" },
];

export function isSupportedLexLanguage(raw?: string | undefined): raw is LexResponseLanguage {
  if (!raw) return false;
  return (LEX_SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(raw);
}

export function normalizeLexLanguage(raw?: string | undefined): LexResponseLanguage | undefined {
  if (!raw) return undefined;
  const code = raw.trim().toLowerCase().replace(/_/g, "-");
  if (!code) return undefined;
  if (code === "zh-tw" || code === "zh-hk" || code === "zh-mo" || code.startsWith("zh-hant")) {
    return "zh-TW";
  }
  if (code === "zh" || code === "zh-cn" || code === "zh-sg" || code.startsWith("zh-hans")) {
    return "zh-CN";
  }
  if (code === "es" || code.startsWith("es-") || code === "spa") return "es";
  if (code === "en" || code.startsWith("en-") || code === "eng") return "en";
  if (code === "fr" || code.startsWith("fr-") || code === "fra" || code === "fre") return "fr";
  if (code === "de" || code.startsWith("de-") || code === "deu" || code === "ger") return "de";
  if (code === "pt" || code.startsWith("pt-") || code === "por") return "pt";
  if (code === "it" || code.startsWith("it-") || code === "ita") return "it";
  if (code === "ja" || code.startsWith("ja-") || code === "jpn" || code === "jp") return "ja";
  if (code === "ko" || code.startsWith("ko-") || code === "kor") return "ko";
  if (code === "ar" || code.startsWith("ar-") || code === "ara") return "ar";
  if (code === "hi" || code.startsWith("hi-") || code === "hin") return "hi";
  if (code === "ru" || code.startsWith("ru-") || code === "rus") return "ru";
  return undefined;
}

export function resolveLexLanguage(
  bookLanguage?: string | undefined,
  preferredLanguage?: string | undefined,
): LexResponseLanguage {
  const manual = normalizeLexLanguage(preferredLanguage);
  if (manual) return manual;
  return normalizeLexLanguage(bookLanguage) ?? "en";
}

const TURN_LANGUAGE_NAME_MAP: Array<[RegExp, LexResponseLanguage]> = [
  [/simplified\s+chinese|简体中文|简体/i, "zh-CN"],
  [/traditional\s+chinese|繁體中文|繁体中文|繁體|繁体/i, "zh-TW"],
  [/\b(?:chinese|mandarin)\b|中文/i, "zh-CN"],
  [/\bspanish\b|español|espanol|西班牙语|西班牙語/i, "es"],
  [/\bjapanese\b|日本語|日语|日語/i, "ja"],
  [/\bkorean\b|한국어|韩语|韓語/i, "ko"],
  [/\bfrench\b|français|francais|法语|法語/i, "fr"],
  [/\bgerman\b|deutsch|德语|德語/i, "de"],
  [/\bportuguese\b|português|portugues|葡萄牙语|葡萄牙語/i, "pt"],
  [/\bitalian\b|italiano|意大利语|義大利語/i, "it"],
  [/\barabic\b|العربية|阿拉伯语|阿拉伯語/i, "ar"],
  [/\bhindi\b|हिन्दी|हिंदी|印地语|印地語/i, "hi"],
  [/\brussian\b|русский|俄语|俄語/i, "ru"],
  [/\benglish\b|英语|英語/i, "en"],
];

const TURN_LANGUAGE_TRIGGER_RE =
  /\b(?:explain|translate|summarize|answer|reply|respond|say|tell|write|describe|paraphrase|rephrase|read|put)\b.{0,45}\b(?:in|into)\s+(simplified\s+chinese|traditional\s+chinese|chinese|mandarin|spanish|japanese|korean|french|german|portuguese|italian|arabic|hindi|russian|english)\b|\b(?:en\s+espa[nñ]ol|en\s+fran[cç]ais|auf\s+deutsch|em\s+portugu[eê]s|in\s+italiano)\b|(?:用|以)\s*(简体中文|繁體中文|繁体中文|中文|西班牙语|西班牙語|日语|日語|韩语|韓語|法语|法語|德语|德語|葡萄牙语|葡萄牙語|意大利语|義大利語|阿拉伯语|阿拉伯語|印地语|印地語|俄语|俄語|英语|英語)|(?:日本語|한국어)で(?:説明|教え|答え|訳)/i;

/**
 * Detects an explicit per-turn response-language request such as
 * "Can you explain this passage in Spanish?" without changing saved settings.
 */
export function detectRequestedTurnLanguage(message: string): LexResponseLanguage | undefined {
  const m = TURN_LANGUAGE_TRIGGER_RE.exec(message);
  if (!m) return undefined;
  const target = (m[1] ?? m[2] ?? m[0]).trim();
  for (const [re, code] of TURN_LANGUAGE_NAME_MAP) {
    if (re.test(target)) return code;
  }
  return undefined;
}

export function getLexLanguageDirection(lang: LexResponseLanguage): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}

export function getLexLanguageName(lang: LexResponseLanguage): string {
  switch (lang) {
    case "zh-CN":
      return "Simplified Chinese (简体中文)";
    case "zh-TW":
      return "Traditional Chinese (繁體中文)";
    case "es":
      return "Spanish (Español)";
    case "fr":
      return "French (Français)";
    case "de":
      return "German (Deutsch)";
    case "pt":
      return "Portuguese (Português)";
    case "it":
      return "Italian (Italiano)";
    case "ja":
      return "Japanese (日本語)";
    case "ko":
      return "Korean (한국어)";
    case "ar":
      return "Arabic (العربية)";
    case "hi":
      return "Hindi (हिन्दी)";
    case "ru":
      return "Russian (Русский)";
    default:
      return "English";
  }
}

export function getLexLanguageScriptRule(lang: LexResponseLanguage): string {
  switch (lang) {
    case "zh-CN":
      return "Write strictly in Simplified Chinese (简体中文). Never mix in Traditional Chinese characters.";
    case "zh-TW":
      return "Write strictly in Traditional Chinese (繁體中文). Never mix in Simplified Chinese characters.";
    case "es":
      return "Write in natural, warm, student-friendly neutral Spanish (Español) with correct accents and agreement.";
    case "fr":
      return "Write in natural, warm, grammatically correct French (Français) using friendly 'tu' form and proper accents.";
    case "de":
      return "Write in natural, warm, grammatically correct German (Deutsch) using friendly 'du' form and accurate cases/umlauts.";
    case "pt":
      return "Write in natural, warm, grammatically correct Portuguese (Português) that is clear and approachable for students.";
    case "it":
      return "Write in natural, warm, grammatically correct Italian (Italiano) using friendly 'tu' form and proper accents.";
    case "ja":
      return "Write in natural, warm, polite Japanese (日本語, です・ます form) with readable kanji/kana phrasing suited for students.";
    case "ko":
      return "Write in natural, warm, polite Korean (한국어, 해요체) with smooth, idiomatic phrasing suited for students.";
    case "ar":
      return "Write in clear, natural, modern standard Arabic (العربية الفصحى المبسطة) that is warm and easy for students to read.";
    case "hi":
      return "Write in natural, warm, easy-to-read Hindi (हिन्दी) in Devanagari script with accurate grammar and clear idioms.";
    case "ru":
      return "Write in natural, warm, grammatically correct Russian (Русский) using friendly 'ты' form and accurate cases.";
    default:
      return "Write in natural, warm English.";
  }
}

export type LexCitation = {
  label: string;
  chapterTitle?: string | undefined;
  pageNumber: number;
  excerpt: string;
  source: "retrieved" | "current_page";
};

export type LexCompanionContext = {
  bookId: number;
  bookTitle?: string | undefined;
  authors?: string | undefined;
  bookLanguage?: string | undefined;
  chapterTitle?: string | undefined;
  pageNumber?: number | undefined;
  totalPages?: number | undefined;
  readerName?: string | null | undefined;
  profileId?: string | null | undefined;
};

export type LexChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export const LEX_LITERARY_LENS_IDS = [
  "character",
  "theme",
  "conflict",
  "figurative",
  "purpose",
  "perspective",
  "context",
] as const;

export type LexLiteraryLens = (typeof LEX_LITERARY_LENS_IDS)[number];

export type LexLiteraryLensOption = {
  id: LexLiteraryLens;
  label: string;
  shortLabel: string;
  description: string;
  starterPrompt: string;
};

export const LEX_LITERARY_LENSES: LexLiteraryLensOption[] = [
  {
    id: "character",
    label: "Character development",
    shortLabel: "Characters",
    description: "How a character acts, feels, or begins to change.",
    starterPrompt: "How is a character acting or changing in this part of the book?",
  },
  {
    id: "theme",
    label: "Themes and symbolism",
    shortLabel: "Themes",
    description: "Big ideas, patterns, or objects that stand for something deeper.",
    starterPrompt: "What theme or symbol stands out in this chapter, and what clues point to it?",
  },
  {
    id: "conflict",
    label: "Conflict and plot structure",
    shortLabel: "Conflict",
    description: "Problems, choices, and turning points moving the story forward.",
    starterPrompt: "What main problem or turning point is happening here?",
  },
  {
    id: "figurative",
    label: "Figurative language",
    shortLabel: "Language",
    description: "Similes, metaphors, imagery, and playful or vivid wording.",
    starterPrompt: "Can we look at a vivid phrase, simile, or metaphor on this page?",
  },
  {
    id: "purpose",
    label: "Author's purpose",
    shortLabel: "Purpose",
    description: "Why the author may have chosen this scene, tone, or detail.",
    starterPrompt: "Why might the author have written this moment the way they did?",
  },
  {
    id: "perspective",
    label: "Narrative perspective",
    shortLabel: "Perspective",
    description: "Who tells the story and how that shapes what we know.",
    starterPrompt: "How does the narrator's point of view affect what we notice here?",
  },
  {
    id: "context",
    label: "Historical and cultural context",
    shortLabel: "Context",
    description: "The time period, customs, and real-world background behind the book.",
    starterPrompt: "What historical or cultural context helps explain this part of the story?",
  },
];

export function getLexLiteraryLensOption(
  id?: LexLiteraryLens | undefined,
): LexLiteraryLensOption | undefined {
  if (!id) return undefined;
  return LEX_LITERARY_LENSES.find((lens) => lens.id === id);
}

export function buildLiteraryStarterPrompt(
  lens: LexLiteraryLens,
  chapterTitle?: string | undefined,
  pageNumber?: number | undefined,
): string {
  const opt = getLexLiteraryLensOption(lens);
  if (!opt) return "";
  const where = chapterTitle?.trim()
    ? `in ${chapterTitle.trim()}${pageNumber ? ` (page ${pageNumber})` : ""}`
    : pageNumber
      ? `on page ${pageNumber}`
      : "";
  if (!where) return opt.starterPrompt;
  return `${opt.starterPrompt.replace(/\?$/, "")} ${where}?`;
}

export type LexChatRequest = {
  messages: LexChatTurn[];
  context?: {
    bookId?: number | undefined;
    bookTitle?: string | undefined;
    authors?: string | undefined;
    bookLanguage?: string | undefined;
    responseLanguage?: string | undefined;
    allowSpoilers?: boolean | undefined;
    literaryMode?: boolean | undefined;
    literaryLens?: LexLiteraryLens | undefined;
    chapterTitle?: string | undefined;
    pageNumber?: number | undefined;
    totalPages?: number | undefined;
    readerName?: string | undefined;
    memory?: LexMemoryContextPayload | undefined;
  };
};

export type LexChatResponse =
  | {
      ok: true;
      reply: string;
      model: string;
      citations?: LexCitation[] | undefined;
      grounded?: boolean | undefined;
      bookTitle?: string | undefined;
      moderated?: boolean | undefined;
      safetyCategory?: string | undefined;
      responseLanguage?: LexResponseLanguage | undefined;
      unsupportedRequestedLanguage?: string | undefined;
      fallbackLanguageUsed?: boolean | undefined;
      spoilerDetected?: boolean | undefined;
      pendingSpoilerQuestion?: boolean | undefined;
      learningUpdate?: LexLearningUpdate | undefined;
    }
  | {
      ok: false;
      kind: "invalid" | "config" | "auth" | "rate_limit" | "unavailable";
      message: string;
    };

export function buildLexGreeting(
  context: LexCompanionContext,
  overrideLanguage?: string | undefined,
): string {
  const lang = resolveLexLanguage(context.bookLanguage, overrideLanguage);
  const firstName = context.readerName?.trim().split(/\s+/)[0];
  const title = context.bookTitle?.trim();
  const chapter = context.chapterTitle?.trim();
  const hasPage =
    typeof context.pageNumber === "number" &&
    typeof context.totalPages === "number" &&
    context.totalPages > 0;

  const locationJoin = (pageLabel: string) => {
    const parts: string[] = [];
    if (chapter) parts.push(chapter);
    if (hasPage) parts.push(pageLabel);
    return parts.length > 0 ? parts.join(" · ") : "";
  };

  switch (lang) {
    case "zh-CN": {
      const hello = firstName ? `你好，${firstName}！` : "你好！";
      if (title) {
        const loc = locationJoin(`第 ${context.pageNumber} / ${context.totalPages} 页`);
        return `${hello}我是你的阅读伙伴 Lex。你正在阅读《${title}》${loc ? `（${loc}）` : ""}。关于人物、生词或故事里的任何疑问，都可以随时问我！`;
      }
      return `${hello}我是你的阅读伙伴 Lex。关于人物、生词或故事里的任何疑问，都可以随时问我！`;
    }
    case "zh-TW": {
      const hello = firstName ? `你好，${firstName}！` : "你好！";
      if (title) {
        const loc = locationJoin(`第 ${context.pageNumber} / ${context.totalPages} 頁`);
        return `${hello}我是你的閱讀夥伴 Lex。你正在閱讀《${title}》${loc ? `（${loc}）` : ""}。關於人物、生詞或故事裡的任何疑問，都可以隨時問我！`;
      }
      return `${hello}我是你的閱讀夥伴 Lex。關於人物、生詞或故事裡的任何疑問，都可以隨時問我！`;
    }
    case "es": {
      const hello = firstName ? `¡Hola, ${firstName}!` : "¡Hola!";
      if (title) {
        const loc = locationJoin(`página ${context.pageNumber} de ${context.totalPages}`);
        return `${hello} Soy Lex, tu compañero de lectura. Estás leyendo “${title}”${loc ? ` (${loc})` : ""}. ¡Pregúntame sobre un personaje, una palabra difícil o cualquier cosa que te dé curiosidad!`;
      }
      return `${hello} Soy Lex, tu compañero de lectura. ¡Pregúntame sobre un personaje, una palabra difícil o cualquier cosa que te dé curiosidad!`;
    }
    case "fr": {
      const hello = firstName ? `Salut ${firstName} !` : "Salut !";
      if (title) {
        const loc = locationJoin(`page ${context.pageNumber} sur ${context.totalPages}`);
        return `${hello} Je suis Lex, ton compagnon de lecture. Tu lis « ${title} »${loc ? ` (${loc})` : ""}. Pose-moi tes questions sur un personnage, un mot difficile ou tout ce qui t’intrigue !`;
      }
      return `${hello} Je suis Lex, ton compagnon de lecture. Pose-moi tes questions sur un personnage, un mot difficile ou tout ce qui t’intrigue !`;
    }
    case "de": {
      const hello = firstName ? `Hallo ${firstName}!` : "Hallo!";
      if (title) {
        const loc = locationJoin(`Seite ${context.pageNumber} von ${context.totalPages}`);
        return `${hello} Ich bin Lex, dein Lesebegleiter. Du liest gerade „${title}“${loc ? ` (${loc})` : ""}. Frag mich gern nach einer Figur, einem schwierigen Wort oder allem, was dich neugierig macht!`;
      }
      return `${hello} Ich bin Lex, dein Lesebegleiter. Frag mich gern nach einer Figur, einem schwierigen Wort oder allem, was dich neugierig macht!`;
    }
    case "pt": {
      const hello = firstName ? `Olá, ${firstName}!` : "Olá!";
      if (title) {
        const loc = locationJoin(`página ${context.pageNumber} de ${context.totalPages}`);
        return `${hello} Sou o Lex, seu companheiro de leitura. Você está lendo “${title}”${loc ? ` (${loc})` : ""}. Pergunte sobre um personagem, uma palavra difícil ou qualquer coisa que desperte sua curiosidade!`;
      }
      return `${hello} Sou o Lex, seu companheiro de leitura. Pergunte sobre um personagem, uma palavra difícil ou qualquer coisa que desperte sua curiosidade!`;
    }
    case "it": {
      const hello = firstName ? `Ciao ${firstName}!` : "Ciao!";
      if (title) {
        const loc = locationJoin(`pagina ${context.pageNumber} di ${context.totalPages}`);
        return `${hello} Sono Lex, il tuo compagno di lettura. Stai leggendo «${title}»${loc ? ` (${loc})` : ""}. Chiedimi pure di un personaggio, di una parola difficile o di qualsiasi cosa ti incuriosisca!`;
      }
      return `${hello} Sono Lex, il tuo compagno di lettura. Chiedimi pure di un personaggio, di una parola difficile o di qualsiasi cosa ti incuriosisca!`;
    }
    case "ja": {
      const hello = firstName ? `${firstName}さん、こんにちは！` : "こんにちは！";
      if (title) {
        const loc = locationJoin(`${context.pageNumber} / ${context.totalPages} ページ`);
        return `${hello}ぼくは読書パートナーの Lex です。いま『${title}』${loc ? `（${loc}）` : ""}を読んでいますね。登場人物やむずかしい言葉など、気になったことは何でも聞いてください！`;
      }
      return `${hello}ぼくは読書パートナーの Lex です。登場人物やむずかしい言葉など、気になったことは何でも聞いてください！`;
    }
    case "ko": {
      const hello = firstName ? `안녕하세요, ${firstName}님!` : "안녕하세요!";
      if (title) {
        const loc = locationJoin(`${context.pageNumber} / ${context.totalPages}쪽`);
        return `${hello} 저는 독서 친구 Lex예요. 지금 《${title}》${loc ? ` (${loc})` : ""}을(를) 읽고 계시네요. 등장인물이나 어려운 단어 등 궁금한 게 있으면 언제든 물어보세요!`;
      }
      return `${hello} 저는 독서 친구 Lex예요. 등장인물이나 어려운 단어 등 궁금한 게 있으면 언제든 물어보세요!`;
    }
    case "ar": {
      const hello = firstName ? `مرحبًا يا ${firstName}!` : "مرحبًا!";
      if (title) {
        const loc = locationJoin(`صفحة ${context.pageNumber} من ${context.totalPages}`);
        return `${hello} أنا ليكس (Lex)، رفيقك في القراءة. أنت تقرأ الآن «${title}»${loc ? ` (${loc})` : ""}. اسألني عن أي شخصية أو كلمة صعبة أو أي شيء يثير فضولك!`;
      }
      return `${hello} أنا ليكس (Lex)، رفيقك في القراءة. اسألني عن أي شخصية أو كلمة صعبة أو أي شيء يثير فضولك!`;
    }
    case "hi": {
      const hello = firstName ? `नमस्ते ${firstName}!` : "नमस्ते!";
      if (title) {
        const loc = locationJoin(`पृष्ठ ${context.pageNumber} / ${context.totalPages}`);
        return `${hello} मैं Lex हूँ, आपका पढ़ाई का साथी। आप अभी “${title}”${loc ? ` (${loc})` : ""} पढ़ रहे हैं। किसी पात्र, कठिन शब्द या कहानी से जुड़े किसी भी सवाल के लिए बेझिझक पूछिए!`;
      }
      return `${hello} मैं Lex हूँ, आपका पढ़ाई का साथी। किसी पात्र, कठिन शब्द या कहानी से जुड़े किसी भी सवाल के लिए बेझिझक पूछिए!`;
    }
    case "ru": {
      const hello = firstName ? `Привет, ${firstName}!` : "Привет!";
      if (title) {
        const loc = locationJoin(`страница ${context.pageNumber} из ${context.totalPages}`);
        return `${hello} Я Lex, твой помощник по чтению. Ты читаешь «${title}»${loc ? ` (${loc})` : ""}. Спрашивай о персонажах, трудных словах или обо всём, что тебя заинтересовало!`;
      }
      return `${hello} Я Lex, твой помощник по чтению. Спрашивай о персонажах, трудных словах или обо всём, что тебя заинтересовало!`;
    }
    default: {
      const hello = firstName ? `Hi ${firstName}!` : "Hi there!";
      if (title) {
        const loc = locationJoin(`page ${context.pageNumber} of ${context.totalPages}`);
        return `${hello} I’m Lex, your reading companion. You’re reading “${title}”${loc ? ` (${loc})` : ""}. Ask me about a character, a tricky word, or anything you’re wondering about as you read!`;
      }
      return `${hello} I’m Lex, your reading companion. Ask me about a character, a tricky word, or anything you’re wondering about as you read!`;
    }
  }
}
