import { pickWords } from "./paginate";
import type { WordResult } from "./lex";

export type QuizQuestion = {
  id: string;
  kind: "comprehension" | "vocabulary";
  prompt: string;
  contextQuote?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type ChapterQuiz = {
  chapterKey: string;
  chapterTitle: string;
  questions: QuizQuestion[];
};

const STOP_WORDS = new Set(
  "about above after again against almost alone along already also always among another around because before behind below beside between beyond could during either enough every everyone everything first found great having herself himself however inside itself little maybe might never nothing often other outside perhaps quite rather really right round several should since something sometimes still such their them there these thing things think those though through together toward under until upon very where whether which while whose without would your yours yourself".split(
    " ",
  ),
);

const SWAP_PAIRS: [RegExp, string][] = [
  [/\bnever\b/gi, "always"],
  [/\balways\b/gi, "never"],
  [/\bmorning\b/gi, "midnight"],
  [/\bnight\b/gi, "morning"],
  [/\bking\b/gi, "shepherd"],
  [/\bqueen\b/gi, "captain"],
  [/\bship\b/gi, "castle"],
  [/\bsea\b/gi, "desert"],
  [/\bocean\b/gi, "mountain"],
  [/\bfriend\b/gi, "stranger"],
  [/\bhouse\b/gi, "forest"],
  [/\bgold\b/gi, "silver"],
  [/\blaughed\b/gi, "wept"],
  [/\bcried\b/gi, "smiled"],
  [/\bsmall\b/gi, "enormous"],
  [/\blarge\b/gi, "tiny"],
];

function extractSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 45 && s.length <= 220);
}

function deterministicShuffle<T>(
  arr: T[],
  seedStr: string,
): { items: T[]; originalFirstNewIdx: number } {
  let seed = 0;
  for (const ch of seedStr) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const tagged = arr.map((item, idx) => ({ item, isFirst: idx === 0 }));
  for (let i = tagged.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = tagged[i]!;
    tagged[i] = tagged[j]!;
    tagged[j] = tmp;
  }
  return {
    items: tagged.map((t) => t.item),
    originalFirstNewIdx: tagged.findIndex((t) => t.isFirst),
  };
}

function createAlteredSentence(sentence: string, variantOffset: number): string | null {
  for (let i = 0; i < SWAP_PAIRS.length; i++) {
    const [re, replacement] = SWAP_PAIRS[(i + variantOffset) % SWAP_PAIRS.length]!;
    if (re.test(sentence)) {
      re.lastIndex = 0;
      const altered = sentence.replace(re, replacement);
      if (altered !== sentence) return altered;
    }
  }
  return null;
}

function findSentenceWithWord(sentences: string[], word: string): string | undefined {
  const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  return sentences.find((s) => re.test(s));
}

async function fetchDefinition(word: string): Promise<{ definition: string; pos?: string } | null> {
  try {
    const res = await fetch(`/api/lex?word=${encodeURIComponent(word)}&mode=define&from=en&to=en`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as WordResult;
    if (data.ok && data.definition?.definition) {
      const def = data.definition.definition.trim();
      if (def.length >= 8 && def.length <= 150) {
        return { definition: def, pos: data.definition.pos };
      }
    }
  } catch {
    /* optional dictionary fetch */
  }
  return null;
}

const REFERENCE_VOCAB_DEFS: { word: string; definition: string }[] = [
  {
    word: "adventure",
    definition: "An unusual and exciting, typically hazardous, experience or activity.",
  },
  { word: "courage", definition: "The ability to do something that frightens one; bravery." },
  { word: "curious", definition: "Eager to know or learn something new." },
  { word: "journey", definition: "An act of travelling from one place to another." },
  {
    word: "mystery",
    definition: "Something that is difficult or impossible to understand or explain.",
  },
  {
    word: "treasure",
    definition: "A quantity of precious metals, gems, or other valuable objects.",
  },
  { word: "forest", definition: "A large area covered chiefly with trees and undergrowth." },
  {
    word: "companion",
    definition: "A person or animal with whom one spends a lot of time or travels.",
  },
];

export async function generateChapterQuiz(opts: {
  chapterKey: string;
  chapterTitle: string;
  chapterText: string;
  fullBookText?: string;
  isEnglish?: boolean;
}): Promise<ChapterQuiz> {
  const {
    chapterKey,
    chapterTitle,
    chapterText,
    fullBookText = chapterText,
    isEnglish = true,
  } = opts;
  const sentences = extractSentences(chapterText);
  const questions: QuizQuestion[] = [];

  // 1. Vocabulary in context questions (for English text)
  if (isEnglish) {
    const candidateWords = pickWords(chapterText, 10, () => 0.37).filter((w) => !STOP_WORDS.has(w));
    const resolved: { word: string; def: string; sentence: string }[] = [];

    const fetched = await Promise.all(
      candidateWords.slice(0, 6).map(async (word) => {
        const sentence = findSentenceWithWord(sentences, word);
        if (!sentence) return null;
        const info = await fetchDefinition(word);
        if (!info) return null;
        return { word, def: info.definition, sentence };
      }),
    );
    for (const item of fetched) {
      if (item && !resolved.some((r) => r.def === item.def)) {
        resolved.push(item);
      }
    }

    for (let qi = 0; qi < Math.min(2, resolved.length); qi++) {
      const target = resolved[qi]!;
      const distractors: string[] = [];
      for (const other of resolved) {
        if (other.word !== target.word && !distractors.includes(other.def)) {
          distractors.push(other.def);
        }
      }
      for (const fallback of REFERENCE_VOCAB_DEFS) {
        if (distractors.length >= 3) break;
        if (
          fallback.word !== target.word &&
          fallback.definition !== target.def &&
          !distractors.includes(fallback.definition)
        ) {
          distractors.push(fallback.definition);
        }
      }
      if (distractors.length >= 3) {
        const rawOptions = [target.def, ...distractors.slice(0, 3)];
        const shuffled = deterministicShuffle(rawOptions, `${chapterKey}:vocab:${target.word}`);
        questions.push({
          id: `${chapterKey}-vocab-${qi}`,
          kind: "vocabulary",
          prompt: `What does the word “${target.word}” mean in this sentence?`,
          contextQuote: target.sentence,
          options: shuffled.items,
          correctIndex: shuffled.originalFirstNewIdx,
          explanation: `In this passage, “${target.word}” means: ${target.def}`,
        });
      }
    }
  }

  // 2. Cloze reading comprehension question from chapter prose
  const poolWords = Array.from(
    new Set(
      (fullBookText.match(/\b[a-z]{5,12}\b/gi) ?? [])
        .map((w) => w.toLowerCase())
        .filter((w) => !STOP_WORDS.has(w)),
    ),
  );

  for (let sIdx = 0; sIdx < sentences.length && questions.length < 3; sIdx++) {
    const sentence = sentences[Math.floor(((sIdx + 1) * sentences.length) / 5) % sentences.length]!;
    const wordsInSentence = (sentence.match(/\b[a-z]{5,11}\b/gi) ?? []).filter(
      (w) => !STOP_WORDS.has(w.toLowerCase()),
    );
    const answer = wordsInSentence[Math.floor(wordsInSentence.length / 2)];
    if (!answer) continue;

    const blanked = sentence.replace(new RegExp(`\\b${answer}\\b`), "______");
    if (blanked === sentence) continue;

    const distractors = poolWords
      .filter((w) => w !== answer.toLowerCase() && Math.abs(w.length - answer.length) <= 3)
      .slice(0, 3);
    if (distractors.length < 3) continue;

    const formattedDistractors = distractors.map((d) =>
      answer[0] === answer[0]!.toUpperCase() ? d[0]!.toUpperCase() + d.slice(1) : d,
    );
    const shuffled = deterministicShuffle(
      [answer, ...formattedDistractors],
      `${chapterKey}:cloze:${sIdx}`,
    );
    questions.push({
      id: `${chapterKey}-comp-cloze-${sIdx}`,
      kind: "comprehension",
      prompt: "Which word correctly completes this passage from what you just read?",
      contextQuote: blanked,
      options: shuffled.items,
      correctIndex: shuffled.originalFirstNewIdx,
      explanation: `Original line: “${sentence}”`,
    });
  }

  // 3. True-from-chapter comprehension check (works for all languages including Chinese/Spanish/French/German)
  if (sentences.length >= 2 && questions.length < 4) {
    const trueIdx = Math.floor(sentences.length / 3);
    const trueSentence = sentences[trueIdx]!;
    const distractors: string[] = [];

    for (let offset = 0; offset < sentences.length && distractors.length < 3; offset++) {
      const candidate = sentences[(trueIdx + offset + 1) % sentences.length]!;
      const altered = createAlteredSentence(candidate, offset);
      if (altered && altered !== trueSentence && !distractors.includes(altered)) {
        distractors.push(altered);
      }
    }

    // Fallback distractors for non-English or short chapters: use modified snippets from later/other sentences
    if (distractors.length < 3 && sentences.length >= 3) {
      for (const s of sentences) {
        if (distractors.length >= 3) break;
        if (s !== trueSentence && s.length > 45) {
          const inverted =
            s.slice(0, Math.floor(s.length * 0.55)).trim() +
            " … (different event not in this passage)";
          if (!distractors.includes(inverted)) distractors.push(inverted);
        }
      }
    }

    if (distractors.length >= 3) {
      const shuffled = deterministicShuffle(
        [trueSentence, ...distractors.slice(0, 3)],
        `${chapterKey}:detail:${trueIdx}`,
      );
      questions.push({
        id: `${chapterKey}-comp-detail`,
        kind: "comprehension",
        prompt: "Which passage accurately appears in this section of the book?",
        options: shuffled.items,
        correctIndex: shuffled.originalFirstNewIdx,
        explanation: `That exact detail appears in ${chapterTitle || "this section"}.`,
      });
    }
  }

  return {
    chapterKey,
    chapterTitle,
    questions,
  };
}
