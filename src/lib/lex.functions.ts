import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { WORD_LANGUAGES } from "./lex";
import { lookupPublicWord } from "./lex.server";

export const lookupWord = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const data = z
      .object({
        word: z.string().trim().min(1).max(60),
        mode: z.enum(["define", "translate"]),
        from: z.string(),
        to: z.string(),
      })
      .parse(input);
    // Only words, not personal details, sentences, email addresses or arbitrary text.
    if (!/^[\p{L}\p{M}'’-]+$/u.test(data.word))
      throw new Error("Type one word, without spaces or numbers.");
    if (![data.from, data.to].every((code) => WORD_LANGUAGES.some((l) => l.code === code)))
      throw new Error("Choose a supported language.");
    if (data.mode === "define" && !/^[a-z'’-]+$/i.test(data.word))
      throw new Error("Definitions use English words. Choose Translate for another language.");
    if (data.mode === "translate" && data.from === data.to)
      throw new Error("Choose two different languages.");
    return { ...data, word: data.word.toLowerCase() };
  })
  .handler(({ data }) => lookupPublicWord(data));
