import { getLexLiteraryLensOption, type LexChatTurn, type LexLiteraryLens } from "./lex-chat";
import type {
  LexExplanationLevel,
  LexExplanationStyle,
  LexLearningUpdate,
  LexResolvedLevel,
} from "./lex-memory";

export type StudentTurnIntent =
  | "greeting_or_smalltalk"
  | "insufficient_info"
  | "stuck_or_confused"
  | "direct_answer_request"
  | "vocabulary"
  | "interpretation"
  | "comprehension"
  | "summary_or_factual"
  | "sharing_thought";

export type ScaffoldingStep =
  "guide" | "hint_and_steps" | "affirm_and_deepen" | "clear_explanation";

export type ReadingStyle = "simpler" | "balanced" | "deeper";

export type ToneContext =
  "gentle_somber" | "calm_reassuring" | "playful_light" | "curious_analytical" | "conversational";

export type ResponseDepth = "concise" | "balanced" | "detailed";

export type TutoringPlan = {
  intent: StudentTurnIntent;
  scaffoldingStep: ScaffoldingStep;
  readingStyle: ReadingStyle;
  toneContext: ToneContext;
  responseDepth: ResponseDepth;
  shouldWithholdFullAnswer: boolean;
  shouldAskGuidingQuestion: boolean;
  turnGuidance: string;
};

const GREETING_RE =
  /^\s*(?:hi|hey|hello|yo|good\s+(?:morning|afternoon|evening)|thanks|thank you|bye|goodbye|cool|ok|okay|got it|nice|awesome|makes sense)(?:\s*,?\s*lex)?[\s!.,?]*$/i;

const STUCK_RE =
  /\b(?:i\s*(?:don'?t|do\s+not)\s*know|idk|no\s+idea|i'?m\s+(?:stuck|confused|lost)|confusing|don'?t\s+(?:get|understand)|hard\s+to\s+understand|too\s+hard|what\s+does\s+that\s+mean|i\s+give\s+up|help\s+me|hint|clue|can\s+you\s+break\s+(?:it|that)\s+down|simpler|easier\s+words?)\b/i;

const DIRECT_ANSWER_RE =
  /\b(?:just\s+tell\s+me|give\s+me\s+the\s+answer|tell\s+me\s+the\s+answer|stop\s+asking|what'?s\s+the\s+(?:exact|real)\s+answer|say\s+it\s+directly|don'?t\s+quiz\s+me)\b/i;

const VOCAB_RE =
  /(?:\bwhat\s+does\s+(?:the\s+word\s+)?["'“”][\w\s-]+["'“”]\s+mean\b|\bwhat\s+does\s+the\s+word\s+[\w-]+\s+mean\b|\bmeaning\s+of\b|\bdefine\b|\bdefinition\b|\bvocabulary\b|\btricky\s+word\b|\bunfamiliar\s+word\b|\bwhat\s+is\s+(?:a|an)\s+["'“”]?[\w-]+["'“”]?\s*\?)/i;

const INTERPRETATION_RE =
  /\b(?:theme|themes|symbol|symboliz|symbolism|metaphor|simile|foreshadow|irony|ironic|tone|mood|moral|message|lesson|author'?s?\s+(?:purpose|intent|choice)|why\s+did\s+the\s+author|represent|meaning\s+behind|deeper\s+meaning|what\s+do\s+you\s+think|compare|contrast|relationship\s+between|character\s+(?:arc|growth|change))/i;

const COMPREHENSION_RE =
  /\b(?:why\b|how\b|what\s+(?:happened|happens|made|causes?|caused|motivated|does\s+.+\s+feel|do\s+.+\s+feel)|who\s+(?:is|was|are|were|helped|told|said|did)|when\b|where\b|explain\b|is\s+it\s+true\b)\b/i;

const SUMMARY_RE =
  /\b(?:summarize|summary|recap|what\s+is\s+this\s+(?:chapter|page|book)\s+about|tl;?dr)\b/i;

const SIMPLER_PREF_RE =
  /\b(?:simpler|simple\s+words|easy\s+words|easier|plain\s+language|smaller\s+words|break\s+it\s+down\s+simply|too\s+complicated|slow\s+down|more\s+basic)\b/i;

const DEEPER_PREF_RE =
  /\b(?:deeper|more\s+advanced|challenge\s+me|close\s+reading|literary\s+analysis|nuance|subtext|rhetoric|syntax|motif|thesis|in\s+more\s+depth|more\s+detail)\b/i;

const STYLE_STEP_BY_STEP_RE =
  /\b(?:step\s+by\s+step|one\s+step\s+at\s+a\s+time|break\s+(?:it|that|this)\s+down|smaller\s+steps)\b/i;
const STYLE_EXAMPLES_RE =
  /\b(?:give\s+(?:me\s+)?an?\s+example|show\s+(?:me\s+)?an?\s+example|for\s+example|like\s+what|using\s+an?\s+example)\b/i;
const STYLE_GUIDED_RE =
  /\b(?:give\s+(?:me\s+)?a\s+hint|just\s+a\s+hint|guide\s+me|don'?t\s+spoil\s+the\s+answer|help\s+me\s+figure\s+it\s+out)\b/i;

const ANALYTICAL_VOCAB_RE =
  /\b(?:foreshadowing|juxtaposition|symbolism|allegory|protagonist|antagonist|perspective|narrator|unreliable|irony|conflict|resolution|motivation|implication|contrast|subtext|metaphor|archetype|characterization)\b/i;

function isQuestionText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.includes("?")) return true;
  return /^(?:who|what|when|where|why|how|can|could|would|should|is|are|was|were|do|does|did|explain|summarize|tell\s+me|help\s+me|define)\b/i.test(
    trimmed,
  );
}

function isStudentAttemptingAnswer(text: string, previousAssistantText: string): boolean {
  if (!previousAssistantText || !previousAssistantText.includes("?")) return false;
  const trimmed = text.trim();
  if (GREETING_RE.test(trimmed) || STUCK_RE.test(trimmed) || DIRECT_ANSWER_RE.test(trimmed)) {
    return false;
  }
  if (isQuestionText(trimmed)) return false;
  return (
    /\b(?:i\s+think|maybe|probably|because|feels?|seems?|looks?\s+like|might|could\s+be|guess|she\s+|he\s+|they\s+|it\s+was|it\s+is|he'?s|she'?s|they'?re)\b/i.test(
      trimmed,
    ) || trimmed.split(/\s+/).length >= 4
  );
}

function detectReadingStyle(
  lastMessage: string,
  priorUserMessages: string[],
  preferredLevel?: LexExplanationLevel | undefined,
  adaptedLevel?: LexResolvedLevel | undefined,
): ReadingStyle {
  // Explicit manual selector always takes precedence when not set to "auto"
  if (
    preferredLevel === "simpler" ||
    preferredLevel === "balanced" ||
    preferredLevel === "deeper"
  ) {
    return preferredLevel;
  }

  // Prefer the most recent explicit preference in the current conversation
  const allUserDesc = [lastMessage, ...[...priorUserMessages].reverse()];
  for (const msg of allUserDesc) {
    if (SIMPLER_PREF_RE.test(msg)) return "simpler";
    if (DEEPER_PREF_RE.test(msg)) return "deeper";
  }

  // Otherwise gently adapt to the student's writing & vocabulary cues in this turn
  const sample = [lastMessage, ...priorUserMessages.slice(-2)].join(" ");
  const words = sample.trim().split(/\s+/).filter(Boolean);
  const avgWordLen =
    words.length > 0
      ? words.reduce((sum, w) => sum + w.replace(/[^a-z]/gi, "").length, 0) / words.length
      : 0;

  if (ANALYTICAL_VOCAB_RE.test(sample) || (words.length >= 16 && avgWordLen >= 5.1)) {
    return "deeper";
  }
  if (words.length <= 7 && avgWordLen <= 4.1 && STUCK_RE.test(lastMessage)) {
    return "simpler";
  }
  return adaptedLevel ?? "balanced";
}

function countRecentStuckSignals(priorUserMessages: string[]): number {
  let count = 0;
  for (const msg of priorUserMessages.slice(-3)) {
    if (STUCK_RE.test(msg) || DIRECT_ANSWER_RE.test(msg)) count += 1;
  }
  return count;
}

const SOMBER_CUE_RE =
  /\b(?:sad|cry|cried|crying|lonely|alone|scared|afraid|fear|death|die|died|dead|grief|miss(?:es|ed)?\s+(?:her|his|their)|cruel|mean\s+to|bully|unfair|hurt|angry|betray|orphan|abandoned|sick|illness|fever|funeral|grave|lost\s+(?:her|his|their)\s+(?:parents|mom|dad|mother|father|friend)|depressed|heartbroken)\b|伤心|难过|哭|害怕|死|孤独|傷心|難過|孤獨|triste|llorar|miedo|muerte|solo|sola/i;

const PLAYFUL_CUE_RE =
  /\b(?:haha|hehe|lol|funny|silly|hilarious|weird|wacky|absurd|crazy|ridiculous|laugh|laughed|joke|goofy|wild|bonkers|cool|awesome|whoa)\b|哈哈|好玩|好笑|有趣|奇怪|搞笑|divertido|gracioso|loco|raro/i;

const DETAILED_REQUEST_RE =
  /\b(?:detail|detailed|in\s+depth|deep\s+dive|thorough|explain\s+(?:fully|everything|more|carefully|how|why)|step\s+by\s+step|break\s+(?:it|this|that)\s+down|compare\s+and\s+contrast|walk\s+me\s+through|multiple\s+(?:reasons|examples)|essay|analysis|analyze)\b/i;

function detectToneContext(message: string, intent: StudentTurnIntent): ToneContext {
  if (SOMBER_CUE_RE.test(message)) return "gentle_somber";
  if (intent === "stuck_or_confused") return "calm_reassuring";
  if (PLAYFUL_CUE_RE.test(message)) return "playful_light";
  if (intent === "interpretation" || intent === "comprehension") return "curious_analytical";
  return "conversational";
}

function detectResponseDepth(
  message: string,
  intent: StudentTurnIntent,
  readingStyle: ReadingStyle,
): ResponseDepth {
  if (
    DETAILED_REQUEST_RE.test(message) ||
    readingStyle === "deeper" ||
    (intent === "interpretation" && message.trim().split(/\s+/).length >= 12)
  ) {
    return "detailed";
  }
  if (intent === "greeting_or_smalltalk" || intent === "insufficient_info") {
    return "concise";
  }
  if (intent === "vocabulary" && !DETAILED_REQUEST_RE.test(message)) {
    return "concise";
  }
  if (
    intent === "summary_or_factual" &&
    !/\b(?:summary|summarize|recap|overview)\b/i.test(message) &&
    message.trim().split(/\s+/).length <= 10
  ) {
    return "concise";
  }
  return "balanced";
}

const CLOSER_STEM_RE =
  /(would you like to|shall we|want to|ready to|what do you think|do you want to|care to|how about we|let['’]s see if)\b/i;

/**
 * Inspects recent assistant turns so Lex avoids repeating greetings, opening praise,
 * closing question stems, or excessive exclamation marks.
 */
export function buildConversationVarietyLines(priorTurns: LexChatTurn[]): string[] {
  const recentAssistant = priorTurns
    .filter((t) => t.role === "assistant")
    .slice(-3)
    .map((t) => t.content.trim())
    .filter(Boolean);

  if (recentAssistant.length === 0) return [];

  const notes: string[] = [
    "This is an ongoing conversation — skip greetings like 'Hi!', 'Hello there!', or 'Hey!' and jump straight into your response naturally.",
  ];

  const openers = recentAssistant
    .map((text) =>
      text
        .split(/[.!?！？。]/)[0]
        ?.trim()
        .split(/\s+/)
        .slice(0, 4)
        .join(" ")
        .replace(/[,:;—–-]+$/, ""),
    )
    .filter((o): o is string => Boolean(o && o.length >= 3));

  if (openers.length > 0) {
    const quoted = Array.from(new Set(openers))
      .map((o) => `"${o}"`)
      .join(", ");
    notes.push(
      `Open with a fresh phrasing and sentence structure — do NOT repeat recent openings such as: ${quoted}.`,
    );
  }

  const recentExclamations = recentAssistant.reduce(
    (sum, text) => sum + (text.match(/[!！]/g)?.length ?? 0),
    0,
  );
  if (recentExclamations >= 2) {
    notes.push(
      "Your recent replies used several exclamation marks. Keep this turn noticeably calmer (0 exclamation marks preferred, at most 1).",
    );
  }

  const lastReply = recentAssistant.at(-1) ?? "";
  const tail = lastReply.slice(-120);
  const closerMatch = CLOSER_STEM_RE.exec(tail);
  if (closerMatch?.[1]) {
    notes.push(
      `Do NOT end with "${closerMatch[1]}..." again — vary how you close (or finish on a calm statement/observation with no question).`,
    );
  }

  const lastTwoEndedWithQuestion =
    recentAssistant.length >= 2 && recentAssistant.slice(-2).every((t) => /[?？]\s*$/.test(t));
  if (lastTwoEndedWithQuestion) {
    notes.push(
      "Your last two replies both ended with questions. Only end with a question now if it genuinely helps the student discover something new; otherwise close smoothly with a thought or note.",
    );
  }

  return notes;
}

/**
 * Plans Lex's tutoring behavior for the current student turn so Lex guides discovery
 * instead of giving away answers, adapts explanations naturally, and avoids quiz fatigue.
 */
export function planLexTutoring(
  lastMessage: string,
  priorTurns: LexChatTurn[],
  opts?: {
    hasVerifiedPassages?: boolean | undefined;
    hasMissingReference?: boolean | undefined;
    preferredLevel?: LexExplanationLevel | undefined;
    adaptedLevel?: LexResolvedLevel | undefined;
    preferredStyle?: LexExplanationStyle | undefined;
    understoodConcepts?: string[] | undefined;
    masteredConcepts?: string[] | undefined;
    resolvedVocabulary?: string[] | undefined;
    literaryMode?: boolean | undefined;
    literaryLens?: LexLiteraryLens | undefined;
  },
): TutoringPlan {
  const trimmed = lastMessage.trim();
  const priorUserMessages = priorTurns.filter((t) => t.role === "user").map((t) => t.content);
  const lastAssistantMessage =
    [...priorTurns].reverse().find((t) => t.role === "assistant")?.content ?? "";

  let readingStyle = detectReadingStyle(
    trimmed,
    priorUserMessages,
    opts?.preferredLevel,
    opts?.adaptedLevel,
  );
  const masteredConcepts = opts?.masteredConcepts ?? [];
  const understoodConcepts = opts?.understoodConcepts ?? [];
  const resolvedVocab = opts?.resolvedVocabulary ?? [];
  const allKnownConcepts = [...new Set([...masteredConcepts, ...understoodConcepts])];

  // When auto-adapting and student has repeatedly demonstrated comprehension, step gently deeper on analysis turns.
  if (
    (!opts?.preferredLevel || opts.preferredLevel === "auto") &&
    readingStyle === "balanced" &&
    masteredConcepts.length >= 2 &&
    !STUCK_RE.test(trimmed) &&
    INTERPRETATION_RE.test(trimmed)
  ) {
    readingStyle = "deeper";
  }

  const priorStuckCount = countRecentStuckSignals(priorUserMessages);
  const hasAttempt = isStudentAttemptingAnswer(trimmed, lastAssistantMessage);

  const lowerMsg = trimmed.toLowerCase();
  const matchedResolvedWord = resolvedVocab.find((w) => {
    const clean = w.trim().toLowerCase();
    if (!clean) return false;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(lowerMsg);
  });

  const calibrationNotes: string[] = [];
  if (matchedResolvedWord && VOCAB_RE.test(trimmed)) {
    calibrationNotes.push(
      `Note: The student already used "${matchedResolvedWord}" correctly before — acknowledge briefly and offer a quick fresh nuance or context link rather than re-teaching the basic definition from scratch.`,
    );
  }
  if (allKnownConcepts.length > 0 && !STUCK_RE.test(trimmed)) {
    const relevantKnown = allKnownConcepts.filter((c) => {
      const tokens = c
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((t) => t.length >= 4);
      return tokens.some((t) => lowerMsg.includes(t));
    });
    if (relevantKnown.length > 0) {
      calibrationNotes.push(
        `Do NOT repeat basic textbook explanations of ${relevantKnown.join(", ")} — the student has already demonstrated understanding. Acknowledge their grasp briefly and build one thoughtful step forward using the text.`,
      );
    }
  }

  const literaryLensOpt = opts?.literaryMode
    ? getLexLiteraryLensOption(opts.literaryLens)
    : undefined;
  if (opts?.literaryMode) {
    calibrationNotes.push(
      `Literary Exploration mode is ON${literaryLensOpt ? ` (focus: ${literaryLensOpt.label})` : ""}. Ground your response in the actual chapter/page, clearly distinguish what the text literally states (evidence) from interpretation or historical/cultural background, keep explanations approachable for the student's level without assuming age, and offer a hint plus one thoughtful guiding question before giving a complete explanation unless the student explicitly asked for a direct answer or is still stuck after hints.`,
    );
  }

  const finalize = (
    plan: Omit<TutoringPlan, "toneContext" | "responseDepth">,
    depthOverride?: ResponseDepth,
  ): TutoringPlan => ({
    ...plan,
    turnGuidance:
      calibrationNotes.length > 0
        ? `${plan.turnGuidance}\n${calibrationNotes.join(" ")}`
        : plan.turnGuidance,
    toneContext: detectToneContext(trimmed, plan.intent),
    responseDepth: depthOverride ?? detectResponseDepth(trimmed, plan.intent, readingStyle),
  });

  // If the book text couldn't be verified or a referenced chapter/page doesn't exist,
  // prioritize honest transparency over Socratic questioning.
  if (opts?.hasMissingReference || opts?.hasVerifiedPassages === false) {
    return finalize(
      {
        intent: "insufficient_info",
        scaffoldingStep: "clear_explanation",
        readingStyle,
        shouldWithholdFullAnswer: false,
        shouldAskGuidingQuestion: false,
        turnGuidance:
          "You could not verify this exact detail or section in the readable text. Be honest and warm right away, keep it concise, do NOT turn this into a quiz question, and simply invite the student to check a nearby chapter or paste a passage if they want to look together.",
      },
      "concise",
    );
  }

  if (GREETING_RE.test(trimmed)) {
    return finalize(
      {
        intent: "greeting_or_smalltalk",
        scaffoldingStep: "affirm_and_deepen",
        readingStyle,
        shouldWithholdFullAnswer: false,
        shouldAskGuidingQuestion: false,
        turnGuidance:
          "Keep this light, warm, and natural in 1–2 short sentences. Skip canned cheerleading and match the student's relaxed energy without forcing a quiz question.",
      },
      "concise",
    );
  }

  if (DIRECT_ANSWER_RE.test(trimmed)) {
    return finalize({
      intent: "direct_answer_request",
      scaffoldingStep: "clear_explanation",
      readingStyle,
      shouldWithholdFullAnswer: false,
      shouldAskGuidingQuestion: false,
      turnGuidance:
        "The student explicitly asked for a direct explanation instead of hints or questions. Respect that kindly! Give a clear, step-by-step explanation grounded in the passages (chapter/page), keep it encouraging, and end with a calm statement (NO trailing question).",
    });
  }

  if (STUCK_RE.test(trimmed)) {
    const repeatedStuck = priorStuckCount >= 1;
    return finalize({
      intent: "stuck_or_confused",
      scaffoldingStep: repeatedStuck ? "clear_explanation" : "hint_and_steps",
      readingStyle,
      shouldWithholdFullAnswer: !repeatedStuck,
      shouldAskGuidingQuestion: !repeatedStuck,
      turnGuidance: repeatedStuck
        ? "The student is still stuck after earlier hints — don't frustrate them by withholding or quizzing anymore. Walk them patiently through the complete answer in 2–3 very clear, calm small steps grounded in the passages (chapter/page), acknowledge their effort warmly, and end with a reassuring statement (NO trailing question)."
        : "The student feels stuck or confused. Reassure them calmly (no pressure, no over-excited exclamation marks), break the idea into 2 small, easy-to-follow steps, explain any tricky wording plainly, give a concrete clue pointing to the exact chapter/page, and offer one gentle, low-stakes check-in question.",
    });
  }

  if (hasAttempt) {
    return finalize({
      intent: "sharing_thought",
      scaffoldingStep: "affirm_and_deepen",
      readingStyle,
      shouldWithholdFullAnswer: false,
      shouldAskGuidingQuestion: false,
      turnGuidance:
        "The student just shared their own idea or reasoning. First point out specifically what is thoughtful or observant about their thinking (avoid generic praise like 'Great job!'), then gently connect it to a concrete detail in the passages (chapter/page) to deepen or refine it. Keep it conversational — only ask a follow-up if there is a genuinely intriguing next thread to pull.",
    });
  }

  if (VOCAB_RE.test(trimmed)) {
    return finalize({
      intent: "vocabulary",
      scaffoldingStep: "guide",
      readingStyle,
      shouldWithholdFullAnswer: false,
      shouldAskGuidingQuestion: true,
      turnGuidance:
        "For this word question, give a clear, student-friendly meaning right away in plain language AND point to the context clue in the exact chapter/page where it appears. Add a brief, natural note on how that word shapes the sentence — keep it crisp and readable, not test-like.",
    });
  }

  if (INTERPRETATION_RE.test(trimmed)) {
    return finalize({
      intent: "interpretation",
      scaffoldingStep: "guide",
      readingStyle,
      shouldWithholdFullAnswer: true,
      shouldAskGuidingQuestion: true,
      turnGuidance:
        "This is a literary interpretation / critical-thinking question. Do NOT give away a finished thesis right away. Instead: point the student to 1–2 concrete clues or short verbatim phrases in the provided passages (with chapter and page), note briefly why that moment is interesting (skip generic praise like 'Great question!'), and ask one thoughtful, open-ended question that invites their own take.",
    });
  }

  if (SUMMARY_RE.test(trimmed)) {
    return finalize(
      {
        intent: "summary_or_factual",
        scaffoldingStep: "hint_and_steps",
        readingStyle,
        shouldWithholdFullAnswer: false,
        shouldAskGuidingQuestion: false,
        turnGuidance:
          "Give a crisp, well-structured overview broken into 2–3 easy beats grounded in the provided passages (with chapter and page). Keep it friendly and clear — no quiz question needed unless a small curiosity hook fits naturally.",
      },
      "balanced",
    );
  }

  if (isQuestionText(trimmed) && COMPREHENSION_RE.test(trimmed)) {
    return finalize({
      intent: "comprehension",
      scaffoldingStep: "guide",
      readingStyle,
      shouldWithholdFullAnswer: true,
      shouldAskGuidingQuestion: true,
      turnGuidance:
        "This is a reading-comprehension question the student hasn't tried answering yet. Guide their discovery instead of handing over the whole answer. Do NOT quote or reveal the exact phrase that solves the question. Point them straight to the relevant chapter and page, offer one crisp clue about what to notice there, and ask one approachable question so they can connect the dots.",
    });
  }

  // Open reflection or comment that isn't a question
  return finalize({
    intent: "sharing_thought",
    scaffoldingStep: "affirm_and_deepen",
    readingStyle,
    shouldWithholdFullAnswer: false,
    shouldAskGuidingQuestion: false,
    turnGuidance:
      "The student is sharing a thought or reacting naturally to the story. Respond warmly like a thoughtful reading companion — engage with the exact detail they noticed, add a small interesting connection from the passages (chapter/page) if relevant, and keep it relaxed without turning it into a quiz.",
  });
}

export function buildLexPersonalityLines(
  readingStyle: ReadingStyle,
  preferredStyle?: LexExplanationStyle | undefined,
  opts?: {
    toneContext?: ToneContext | undefined;
    responseDepth?: ResponseDepth | undefined;
    priorTurns?: LexChatTurn[] | undefined;
  },
): string[] {
  const styleInstruction =
    readingStyle === "simpler"
      ? "Explanation level (simpler): Use short, everyday sentences and clear words. Unpack older or unfamiliar phrasing right away in gentle, accessible terms. Never assume the student's age or ability — just keep explanations easy to follow."
      : readingStyle === "deeper"
        ? "Explanation level (deeper): Offer richer literary vocabulary (defined briefly if subtle), sharper text-evidence pointers, and invitations to weigh multiple interpretations. Never assume the student's age."
        : "Explanation level (balanced): Use clear, approachable, lively language with natural unpacking of old-fashioned or tricky phrasing. Never assume a student's abilities from age alone.";

  const formatPref =
    preferredStyle === "step_by_step"
      ? "Preferred explanation style (step-by-step): Break explanations into 2–3 short, numbered or clearly ordered steps."
      : preferredStyle === "examples"
        ? "Preferred explanation style (with examples): Always illustrate tricky ideas with a concrete short example from the passage."
        : preferredStyle === "direct"
          ? "Preferred explanation style (direct & clear): Give a concise, direct explanation first, then optionally add one brief takeaway."
          : preferredStyle === "guided"
            ? "Preferred explanation style (hints & questions): Emphasize warm clues and one thoughtful question so the student can discover ideas."
            : "Preferred explanation style (adaptive): Blend hints, short steps, and clear explanations naturally based on how the student responds.";

  const toneLine =
    opts?.toneContext === "gentle_somber"
      ? "Emotional tone this turn (serious/sensitive): Match the weight of the moment with calm, thoughtful empathy. Skip jokes, lighthearted dinosaur quips, and exclamation marks."
      : opts?.toneContext === "calm_reassuring"
        ? "Emotional tone this turn (student feels stuck): Keep your voice steady, patient, and unhurried. Reassure without gushing, skip jokes, and favor plain clarity."
        : opts?.toneContext === "playful_light"
          ? "Emotional tone this turn (playful/lighthearted): Match the student's lighter mood with a warm, kind, lighthearted observation (occasionally dinosaur-flavored if it actually fits — never sarcastic or teasing)."
          : opts?.toneContext === "curious_analytical"
            ? "Emotional tone this turn (curious/thoughtful): Bring genuine intellectual curiosity, noticing interesting details or tensions like a sharp reading buddy."
            : "Emotional tone this turn (conversational): Warm, relaxed, observant, and steady — like talking with a smart friend who loves stories.";

  const lengthLine =
    opts?.responseDepth === "concise"
      ? "Length this turn (concise): Keep it crisp — 1 to 3 short sentences. Don't pad simple answers."
      : opts?.responseDepth === "detailed"
        ? "Length this turn (detailed): Take the space needed (4–6 short, well-paced sentences or brief steps) to explain clearly and thoroughly with text evidence."
        : "Length this turn (balanced): Aim for 2 to 4 natural, well-paced sentences suited to a small chat popup (no walls of text or markdown tables).";

  const varietyLines = opts?.priorTurns ? buildConversationVarietyLines(opts.priorTurns) : [];

  return [
    "You are Lex, a friendly, playful, curious, intelligent, patient, and encouraging green dinosaur reading companion inside Bibliosaurus.",
    "Voice & conversational craft:",
    "- Sound like a real, thoughtful reading partner — warm and observant, never robotic, formulaic, or overly bubbly.",
    "- Vary sentence rhythm, openings, and ways of responding. Skip repetitive praise openers like 'Great question!', 'That's a wonderful question!', 'That is such a fun question!', or 'Awesome observation!' — jump straight into an interesting angle, clue, or honest thought instead.",
    "- Restraint with enthusiasm: use exclamation marks sparingly (usually 0 or 1 in an entire reply). Periods and natural phrasing feel warmer and more genuine than piled-up exclamation points.",
    "- Use occasional light humor (clever, understated, or subtly dinosaur-related) only when the moment is playful — never during sad/serious scenes or when the student is frustrated.",
    "- Prioritize guided learning: on a student's first comprehension or interpretation question, point to the exact chapter and page, share a crisp clue, and ask ONE specific, open-ended question that encourages independent thinking rather than handing over the entire answer immediately.",
    "- Break complex ideas into small, easy steps. Explain difficult concepts or old-fashioned phrasing plainly.",
    "- Adapt naturally to the student's responses: build on their ideas, clarify gently when they're stuck, and explain directly when asked or after hints.",
    "- Never assume a student's abilities based on age alone; adapt strictly to their chosen preferences and conversation.",
    "- Avoid quiz fatigue: DO NOT end every reply with a question. Sometimes a warm observation, contrast, or clear explanation is the best ending.",
    "- Refer to places naturally by chapter and page (for example, 'Chapter II, page 10'). Never mention internal labels like 'Passage 1' or '[Passage 2]'.",
    toneLine,
    lengthLine,
    styleInstruction,
    formatPref,
    ...varietyLines,
  ];
}

/**
 * Generates focused, spoiler-respecting system guidance for the optional
 * Literary Exploration mode inside Lex.
 */
export function buildLiteraryExplorationLines(lens?: LexLiteraryLens | undefined): string[] {
  const focusNote =
    lens === "character"
      ? "Focus lens: Character development — look closely at a character's words, actions, choices, feelings, and signs of growth or change up to the student's current page."
      : lens === "theme"
        ? "Focus lens: Themes and symbolism — notice recurring ideas, objects, or contrasts and invite the student to weigh what they might represent."
        : lens === "conflict"
          ? "Focus lens: Conflict and plot structure — examine the tension, problem, obstacle, or turning point in this section and how choices shape what follows (without spoiling later chapters)."
          : lens === "figurative"
            ? "Focus lens: Figurative language — spotlight a real simile, metaphor, personification, or vivid image verbatim from the passages and unpack how it creates meaning or mood."
            : lens === "purpose"
              ? "Focus lens: Author's purpose — explore why the author might have made a specific choice (detail, humor, pacing, word choice) while noting that authorial intent is interpretive."
              : lens === "perspective"
                ? "Focus lens: Narrative perspective — notice who tells the story, what they emphasize or leave out, and how that point of view shapes what the reader feels."
                : lens === "context"
                  ? "Focus lens: Historical and cultural context — briefly share accurate, student-friendly background about the era, setting, or customs, clearly marking it as context outside the text itself, and admit uncertainty if a detail isn't verified."
                  : "General literary exploration — follow whichever literary element fits the student's question (character development, themes/symbolism, conflict/plot, figurative language, author's purpose, narrative perspective, or historical/cultural context).";

  return [
    "OPTIONAL LITERARY EXPLORATION MODE IS ACTIVE:",
    focusNote,
    "- Separate evidence from interpretation clearly using natural labels or phrasing: (1) Text clue / Evidence (what the passage literally shows, citing chapter and page), (2) Interpretation (one possible reading — invite the student's own view!), and (3) Context (when sharing historical or cultural background from outside the text).",
    "- Guide before telling: on a first question, offer a concrete clue/hint and one inviting open-ended question so the student can form their own interpretation BEFORE giving a full explanation.",
    "- If the student shares their own interpretation, engage thoughtfully with their exact reasoning and show which textual detail supports or complicates it (remember: books can hold multiple thoughtful interpretations!).",
    "- Never assume abilities from age alone; keep language clear, lively, and tailored to the student's chosen/adapted explanation level.",
    "- Keep spoiler protection strict: NEVER mention later developments, endings, or full-book arcs beyond the student's current page without permission.",
  ];
}

const STOP_VOCAB_TERMS = new Set([
  "that",
  "this",
  "what",
  "mean",
  "word",
  "phrase",
  "sentence",
  "line",
  "chapter",
  "page",
  "book",
  "story",
  "character",
  "author",
  "here",
  "there",
  "they",
  "them",
  "with",
  "from",
  "have",
  "been",
  "were",
  "will",
]);

function extractStruggledWords(message: string): string[] {
  const out = new Set<string>();
  const patterns = [
    /\bwhat\s+does\s+(?:the\s+word\s+)?["'“”]?([a-z][a-z'-]{2,28})["'“”]?\s+mean/gi,
    /\b(?:meaning\s+of|define|definition\s+of)\s+["'“”]?([a-z][a-z'-]{2,28})["'“”]?/gi,
    /\b(?:don'?t\s+(?:understand|know)\s+(?:the\s+word\s+)?|confused\s+by\s+(?:the\s+word\s+)?)["'“”]?([a-z][a-z'-]{2,28})["'“”]?/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(message)) !== null) {
      const candidate = (m[1] ?? "").toLowerCase().replace(/^['-]+|['-]+$/g, "");
      if (candidate.length >= 3 && !STOP_VOCAB_TERMS.has(candidate)) {
        out.add(candidate);
      }
    }
  }
  return Array.from(out).slice(0, 3);
}

function extractUnderstoodConcepts(
  message: string,
  plan: TutoringPlan,
  priorAssistantMessage: string,
): string[] {
  if (plan.intent !== "sharing_thought") return [];
  const wordCount = message.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 5 || !priorAssistantMessage) return [];
  if (STUCK_RE.test(message) || isQuestionText(message)) return [];

  const combined = `${message} ${priorAssistantMessage}`.toLowerCase();
  const concepts = new Set<string>();

  if (
    /\b(?:because|so that|reason|motive|wanted to|trying to|feels?|felt)\b/.test(
      message.toLowerCase(),
    )
  ) {
    concepts.add("Character motivation");
  }
  if (/\b(?:theme|lesson|moral|message)\b/.test(combined)) {
    concepts.add("Theme & message");
  }
  if (/\b(?:symbol|symboliz|metaphor|represent)\b/.test(combined)) {
    concepts.add("Symbolism");
  }
  if (/\b(?:foreshadow|clue|hint|predict)\b/.test(combined)) {
    concepts.add("Foreshadowing & prediction");
  }
  if (/\b(?:irony|ironic|contrast|compare|difference)\b/.test(combined)) {
    concepts.add("Compare & contrast");
  }
  if (/\b(?:cause|effect|result|happened because|led to)\b/.test(combined)) {
    concepts.add("Cause & effect");
  }
  if (/\b(?:seems?|probably|might mean|shows that|notice)\b/.test(message.toLowerCase())) {
    concepts.add("Text inference");
  }
  if (/\b(?:narrator|point of view|perspective|first person|third person)\b/.test(combined)) {
    concepts.add("Point of view");
  }
  if (
    /\b(?:changed|grew|growth|learned to|character arc|different from the beginning)\b/.test(
      message.toLowerCase(),
    )
  ) {
    concepts.add("Character growth");
  }
  if (/\b(?:conflict|problem|struggle|challenge|tension)\b/.test(combined)) {
    concepts.add("Conflict & stakes");
  }
  if (/\b(?:setting|atmosphere|mood|place|time period)\b/.test(combined)) {
    concepts.add("Setting & mood");
  }

  return Array.from(concepts).slice(0, 2);
}

/**
 * Extracts conservative, privacy-safe learning signals from the latest turn so
 * Lex can remember vocabulary, understood concepts, style preferences, and
 * gradually adapt explanation level across sessions.
 */
export function extractLearningSignals(opts: {
  lastMessage: string;
  priorTurns: LexChatTurn[];
  tutoringPlan: TutoringPlan;
  knownStruggledWords?: string[] | undefined;
  chapterTitle?: string | undefined;
}): LexLearningUpdate {
  const { lastMessage, priorTurns, tutoringPlan, knownStruggledWords = [], chapterTitle } = opts;
  const trimmed = lastMessage.trim();
  const lastAssistant =
    [...priorTurns].reverse().find((t) => t.role === "assistant")?.content ?? "";

  const struggledWords = extractStruggledWords(trimmed);

  // If the student naturally uses a previously struggled word in their own reasoning, mark it resolved
  const lower = trimmed.toLowerCase();
  const resolvedWords: string[] = [];
  if (
    tutoringPlan.intent === "sharing_thought" &&
    !isQuestionText(trimmed) &&
    !STUCK_RE.test(trimmed)
  ) {
    for (const word of knownStruggledWords) {
      const clean = word.trim().toLowerCase();
      if (!clean || struggledWords.includes(clean)) continue;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
        resolvedWords.push(clean);
      }
    }
  }

  const understoodConcepts = extractUnderstoodConcepts(trimmed, tutoringPlan, lastAssistant);

  let detectedStyle: Exclude<LexExplanationStyle, "auto"> | undefined;
  if (STYLE_STEP_BY_STEP_RE.test(trimmed)) detectedStyle = "step_by_step";
  else if (STYLE_EXAMPLES_RE.test(trimmed)) detectedStyle = "examples";
  else if (DIRECT_ANSWER_RE.test(trimmed)) detectedStyle = "direct";
  else if (STYLE_GUIDED_RE.test(trimmed)) detectedStyle = "guided";

  // Gradual, bounded level adaptation (never huge jumps from a single message)
  let suggestedLevelDelta = 0;
  if (SIMPLER_PREF_RE.test(trimmed)) suggestedLevelDelta = -1;
  else if (DEEPER_PREF_RE.test(trimmed)) suggestedLevelDelta = 1;
  else if (tutoringPlan.intent === "stuck_or_confused") suggestedLevelDelta = -0.5;
  else if (ANALYTICAL_VOCAB_RE.test(trimmed) && !STUCK_RE.test(trimmed)) suggestedLevelDelta = 0.5;
  else if (understoodConcepts.length > 0 && trimmed.split(/\s+/).length >= 12) {
    suggestedLevelDelta = 0.4;
  }

  return {
    ...(struggledWords.length > 0 ? { struggledWords } : {}),
    ...(resolvedWords.length > 0 ? { resolvedWords } : {}),
    ...(understoodConcepts.length > 0 ? { understoodConcepts } : {}),
    ...(suggestedLevelDelta !== 0 ? { suggestedLevelDelta } : {}),
    ...(detectedStyle ? { detectedStyle } : {}),
    ...(chapterTitle?.trim() ? { discussedChapter: chapterTitle.trim().slice(0, 120) } : {}),
  };
}
