import { Converter } from "opencc-js";

export type ChineseScript = "original" | "simplified" | "traditional";

let toSimplifiedConverter: ((input: string) => string) | null = null;
let toTraditionalConverter: ((input: string) => string) | null = null;

export function containsChinese(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

export function convertChineseText(text: string, script: ChineseScript): string {
  if (!text || script === "original") return text;
  if (!containsChinese(text)) return text;
  if (script === "simplified") {
    toSimplifiedConverter ??= Converter({ from: "t", to: "cn" });
    return toSimplifiedConverter(text);
  }
  toTraditionalConverter ??= Converter({ from: "cn", to: "t" });
  return toTraditionalConverter(text);
}
