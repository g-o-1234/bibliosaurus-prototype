import sproutling from "@/assets/dino-sproutling.png";
import emberwing from "@/assets/dino-emberwing.png";
import pebblesnout from "@/assets/dino-pebblesnout.png";
import tidefin from "@/assets/dino-tidefin.png";

export const SPECIES_ART: Record<string, string> = { sproutling, emberwing, pebblesnout, tidefin };

/** CSS filters that give each skin its look on any species. */
export const SKIN_FILTERS: Record<string, string> = {
  skin_sunset: "hue-rotate(-40deg) saturate(1.3)",
  skin_midnight: "hue-rotate(150deg) saturate(0.9) brightness(0.8)",
  skin_glacier: "hue-rotate(90deg) saturate(0.7) brightness(1.1)",
  skin_golden: "sepia(0.6) saturate(2.2) hue-rotate(-10deg) brightness(1.08)",
};

export const STAGES = ["Egg", "Hatchling", "Juvenile", "Adult", "Elder"] as const;

export type Rules = Record<string, number>;

export function stageInfo(xp: number, rules: Rules) {
  const thresholds = [
    0,
    rules["stage_1_xp"] ?? 30,
    rules["stage_2_xp"] ?? 120,
    rules["stage_3_xp"] ?? 300,
    rules["stage_4_xp"] ?? 600,
  ];
  let stage = 0;
  for (let i = 0; i < thresholds.length; i++) if (xp >= thresholds[i]!) stage = i;
  const next = thresholds[stage + 1];
  const base = thresholds[stage]!;
  return {
    stage,
    name: STAGES[stage]!,
    next: next ?? null,
    progress: next ? Math.min(100, ((xp - base) / (next - base)) * 100) : 100,
    toNext: next ? next - xp : 0,
    scale: [0.55, 0.7, 0.82, 0.94, 1.05][stage]!,
  };
}

export function levelInfo(xp: number, rules: Rules) {
  const per = rules["level_xp"] || 100;
  const level = Math.floor(xp / per) + 1;
  return { level, progress: ((xp % per) / per) * 100, toNext: per - (xp % per) };
}

export function lexGreeting(
  name: string,
  ctx: { streak: number; hasReading: boolean; hour: number },
) {
  const time = ctx.hour < 12 ? "Good morning" : ctx.hour < 18 ? "Good afternoon" : "Good evening";
  if (ctx.streak >= 3)
    return `${time}, ${name}! ${ctx.streak} days in a row — your streak is roaring! 🔥`;
  if (ctx.streak > 0) return `${time}, ${name}! Let's keep your reading trail going today.`;
  if (ctx.hasReading)
    return `${time}, ${name}! Your book misses you. Shall we pick up where you left off?`;
  return `${time}, ${name}! I'm Lex. Let's dig up your first great book together!`;
}

export const ENCOURAGEMENTS = [
  "Every page is a footprint on your reading trail!",
  "Big readers start with small pages. You're doing great!",
  "Did you know? Some dinosaurs were as small as chickens. Small steps count!",
  "Stuck on a word? Highlight it and I'll explain it.",
  "Reading a little every day keeps your streak strong.",
  "Your dinosaur grows a bit every time you read!",
];
