import { ACCOUNT_CHANGE_EVENT, scopedStorageGet, scopedStorageSet } from "./account-switcher";
import { getCreaturesForMap, PREHISTORIC_CREATURES } from "./prehistoric-creatures";
import type { PrehistoricMapKey } from "./prehistoric-exploration";
import type { PrehistoricMapId } from "./prehistoric-maps";

export const MAP_PROGRESSION_KEY = "bibliosaurus:map-progression:v1";
export const MAP_PROGRESSION_CHANGE_EVENT = "bibliosaurus:map-progression-change";

/**
 * Unified exploration reward amounts credited directly into the existing
 * Fossil Energy and Dino Eggs ledger (reward_transactions).
 * Discovering or clicking a creature on a prehistoric map never awards Fossil Energy.
 */
export const EXPLORATION_REWARD_AMOUNTS = {
  creatureDiscoveryEnergy: 0,
  activityCompletionEnergy: 5,
  badgeEggs: 10,
} as const;

export type MapUnlockRule = {
  mapId: PrehistoricMapKey;
  /** Starter maps are always open so brand-new readers can explore immediately. */
  isStarter: boolean;
  /** Existing library achievement ID that unlocks this map (OR energy milestone). */
  achievementId: string | null;
  achievementFallbackName: string;
  achievementFallbackDesc: string;
  /** Total Fossil Energy milestone (never deducted!) that unlocks this map. */
  energyMilestone: number;
  /** Calm, encouraging tip emphasizing unhurried reading. */
  unlockNote: string;
};

/**
 * Clear, balanced unlock requirements tied directly to Bibliosaurus's existing
 * reading achievements and Fossil Energy milestones. Unlocking a map never spends
 * Fossil Energy or Eggs, and previously unlocked maps stay open permanently.
 */
export const MAP_UNLOCK_RULES: Record<PrehistoricMapKey, MapUnlockRule> = {
  triassic: {
    mapId: "triassic",
    isStarter: true,
    achievementId: null,
    achievementFallbackName: "",
    achievementFallbackDesc: "",
    energyMilestone: 0,
    unlockNote: "Open from the start so you can begin exploring right away.",
  },
  jurassic: {
    mapId: "jurassic",
    isStarter: false,
    achievementId: "first_session",
    achievementFallbackName: "First Footprints",
    achievementFallbackDesc: "Finish your first verified reading session.",
    energyMilestone: 25,
    unlockNote:
      "Earn the First Footprints reading achievement or reach a 25 Fossil Energy milestone. No energy is spent to unlock.",
  },
  cretaceous: {
    mapId: "cretaceous",
    isStarter: false,
    achievementId: "first_book",
    achievementFallbackName: "First Fossil Found",
    achievementFallbackDesc: "Finish your very first book.",
    energyMilestone: 60,
    unlockNote:
      "Earn the First Fossil Found achievement by finishing a book at your own pace, or reach a 60 Fossil Energy milestone.",
  },
  oceans: {
    mapId: "oceans",
    isStarter: false,
    achievementId: "genres_3",
    achievementFallbackName: "Genre Explorer",
    achievementFallbackDesc: "Read books from 3 different topics.",
    energyMilestone: 100,
    unlockNote:
      "Try stories from 3 different topics for Genre Explorer, or reach a 100 Fossil Energy milestone.",
  },
  skies: {
    mapId: "skies",
    isStarter: false,
    achievementId: "books_3",
    achievementFallbackName: "Bookworm Bronto",
    achievementFallbackDesc: "Finish 3 books.",
    energyMilestone: 150,
    unlockNote:
      "Enjoy 3 books at your own pace for Bookworm Bronto, or reach a 150 Fossil Energy milestone.",
  },
};

export type ExplorationBadge = {
  id: string;
  name: string;
  description: string;
  category: "Map Completion" | "Creature Group";
  mapId?: PrehistoricMapKey;
  creatureIds: string[];
  requiredCount: number;
  rewardEggs: number;
  note?: string;
};

/**
 * Optional badges for completing maps or discovering scientific groups of creatures.
 * Uses the existing creature dataset without duplicating facts or names.
 */
export const EXPLORATION_BADGES: ExplorationBadge[] = [
  {
    id: "badge-triassic-explorer",
    name: "Triassic Trailblazer",
    description: "Discover all 3 early dinosaurs in the Triassic Period.",
    category: "Map Completion",
    mapId: "triassic",
    creatureIds: getCreaturesForMap("triassic").map((c) => c.id),
    requiredCount: getCreaturesForMap("triassic").length,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
  },
  {
    id: "badge-jurassic-explorer",
    name: "Jurassic Naturalist",
    description: "Discover all 4 dinosaurs in the Jurassic Period.",
    category: "Map Completion",
    mapId: "jurassic",
    creatureIds: getCreaturesForMap("jurassic").map((c) => c.id),
    requiredCount: getCreaturesForMap("jurassic").length,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
  },
  {
    id: "badge-cretaceous-explorer",
    name: "Cretaceous Scout",
    description: "Discover all 4 dinosaurs in the Cretaceous Period.",
    category: "Map Completion",
    mapId: "cretaceous",
    creatureIds: getCreaturesForMap("cretaceous").map((c) => c.id),
    requiredCount: getCreaturesForMap("cretaceous").length,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
  },
  {
    id: "badge-oceans-explorer",
    name: "Ancient Sea Diver",
    description: "Discover all 3 marine reptiles in Prehistoric Oceans.",
    category: "Map Completion",
    mapId: "oceans",
    creatureIds: getCreaturesForMap("oceans").map((c) => c.id),
    requiredCount: getCreaturesForMap("oceans").length,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
    note: "Marine reptiles swam in prehistoric seas—they were not dinosaurs.",
  },
  {
    id: "badge-skies-explorer",
    name: "Sky Watcher",
    description: "Discover all 3 pterosaurs in Prehistoric Skies.",
    category: "Map Completion",
    mapId: "skies",
    creatureIds: getCreaturesForMap("skies").map((c) => c.id),
    requiredCount: getCreaturesForMap("skies").length,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
    note: "Pterosaurs were flying reptiles, not dinosaurs.",
  },
  {
    id: "badge-herbivore-historian",
    name: "Herbivore Historian",
    description: "Discover any 4 plant-eating dinosaurs across the prehistoric maps.",
    category: "Creature Group",
    creatureIds: PREHISTORIC_CREATURES.filter((c) => c.isDinosaur && c.diet === "Herbivore").map(
      (c) => c.id,
    ),
    requiredCount: 4,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
  },
  {
    id: "badge-carnivore-tracker",
    name: "Predator Tracker",
    description: "Discover any 4 meat-eating dinosaurs across the land eras.",
    category: "Creature Group",
    creatureIds: PREHISTORIC_CREATURES.filter((c) => c.isDinosaur && c.diet === "Carnivore").map(
      (c) => c.id,
    ),
    requiredCount: 4,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
  },
  {
    id: "badge-not-a-dino-expert",
    name: "Beyond the Dinosaurs",
    description: "Discover 3 marine reptiles or pterosaurs and learn why they aren't dinosaurs.",
    category: "Creature Group",
    creatureIds: PREHISTORIC_CREATURES.filter((c) => !c.isDinosaur).map((c) => c.id),
    requiredCount: 3,
    rewardEggs: EXPLORATION_REWARD_AMOUNTS.badgeEggs,
    note: "Helps separate true land dinosaurs from flying pterosaurs and swimming marine reptiles.",
  },
];

export type StoredMapProgression = {
  unlockedMapIds: PrehistoricMapKey[];
  awardedBadgeIds: string[];
};

export function readStoredMapProgression(): StoredMapProgression {
  const fallback: StoredMapProgression = { unlockedMapIds: ["triassic"], awardedBadgeIds: [] };
  try {
    const raw = scopedStorageGet(MAP_PROGRESSION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredMapProgression>;
    const unlocked = Array.isArray(parsed.unlockedMapIds)
      ? parsed.unlockedMapIds.filter(
          (id): id is PrehistoricMapKey =>
            id === "triassic" ||
            id === "jurassic" ||
            id === "cretaceous" ||
            id === "oceans" ||
            id === "skies",
        )
      : [];
    if (!unlocked.includes("triassic")) unlocked.unshift("triassic");
    return {
      unlockedMapIds: [...new Set(unlocked)],
      awardedBadgeIds: Array.isArray(parsed.awardedBadgeIds)
        ? parsed.awardedBadgeIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return fallback;
  }
}

export function writeStoredMapProgression(data: StoredMapProgression) {
  scopedStorageSet(MAP_PROGRESSION_KEY, JSON.stringify(data));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MAP_PROGRESSION_CHANGE_EVENT));
  }
}

export type TransactionLite = {
  currency: string;
  amount: number;
  ref?: string | null;
};

/**
 * Computes a non-regressing Fossil Energy milestone by comparing the student's
 * current balance with total positive Fossil Energy ever earned in reward_transactions.
 * Feeding dinosaurs or unlocking skins will never lock a map or drop milestone progress.
 */
export function computeTotalEnergyMilestone(
  currentEnergy: number | undefined | null,
  transactions: TransactionLite[] = [],
): number {
  const safeCurrent = Math.max(0, Number(currentEnergy) || 0);
  const earnedFromHistory = transactions
    .filter((t) => t.currency === "energy" && Number(t.amount) > 0)
    .reduce((sum, t) => sum + Number(t.amount), 0);
  return Math.max(safeCurrent, earnedFromHistory);
}

export type MapUnlockStatus = {
  mapId: PrehistoricMapId;
  unlocked: boolean;
  isStarter: boolean;
  unlockedByAchievement: boolean;
  unlockedByEnergy: boolean;
  previouslyUnlocked: boolean;
  achievementId: string | null;
  achievementName: string;
  achievementDescription: string;
  achievementEarned: boolean;
  energyRequired: number;
  energyCurrent: number;
  energyPercent: number;
  unlockReason: string;
  howToUnlock: string;
};

export function evaluateMapUnlock(
  mapId: PrehistoricMapId,
  ctx: {
    earnedAchievementIds: Set<string>;
    achievementCatalog?: Map<string, { name: string; description: string }>;
    energyMilestoneTotal: number;
    previouslyUnlockedIds: Set<string>;
  },
): MapUnlockStatus {
  if (mapId === "valley") {
    return {
      mapId,
      unlocked: true,
      isStarter: true,
      unlockedByAchievement: false,
      unlockedByEnergy: false,
      previouslyUnlocked: true,
      achievementId: null,
      achievementName: "",
      achievementDescription: "",
      achievementEarned: false,
      energyRequired: 0,
      energyCurrent: ctx.energyMilestoneTotal,
      energyPercent: 100,
      unlockReason: "Home habitat — always open",
      howToUnlock: "Always available.",
    };
  }

  const rule = MAP_UNLOCK_RULES[mapId];
  const catalogMatch = rule.achievementId ? ctx.achievementCatalog?.get(rule.achievementId) : null;
  const achievementName = catalogMatch?.name ?? rule.achievementFallbackName;
  const achievementDescription = catalogMatch?.description ?? rule.achievementFallbackDesc;
  const achievementEarned = Boolean(
    rule.achievementId && ctx.earnedAchievementIds.has(rule.achievementId),
  );
  const unlockedByEnergy = ctx.energyMilestoneTotal >= rule.energyMilestone;
  const previouslyUnlocked = ctx.previouslyUnlockedIds.has(mapId);
  const unlocked = rule.isStarter || achievementEarned || unlockedByEnergy || previouslyUnlocked;

  const energyPercent =
    rule.energyMilestone > 0
      ? Math.min(100, Math.round((ctx.energyMilestoneTotal / rule.energyMilestone) * 100))
      : 100;

  let unlockReason = "Starter prehistoric world";
  if (!rule.isStarter) {
    if (achievementEarned && unlockedByEnergy) {
      unlockReason = `Unlocked via ${achievementName} & ${rule.energyMilestone} Fossil Energy`;
    } else if (achievementEarned) {
      unlockReason = `Unlocked via ${achievementName} achievement`;
    } else if (unlockedByEnergy) {
      unlockReason = `Unlocked via ${rule.energyMilestone} Fossil Energy milestone`;
    } else if (previouslyUnlocked) {
      unlockReason = "Previously unlocked";
    } else {
      unlockReason = `Locked · ${achievementName} or ${rule.energyMilestone} Fossil Energy`;
    }
  }

  return {
    mapId,
    unlocked,
    isStarter: rule.isStarter,
    unlockedByAchievement: achievementEarned,
    unlockedByEnergy,
    previouslyUnlocked,
    achievementId: rule.achievementId,
    achievementName,
    achievementDescription,
    achievementEarned,
    energyRequired: rule.energyMilestone,
    energyCurrent: ctx.energyMilestoneTotal,
    energyPercent,
    unlockReason,
    howToUnlock: rule.unlockNote,
  };
}

export type ExplorationBadgeStatus = ExplorationBadge & {
  progress: number;
  percent: number;
  earned: boolean;
};

export function evaluateExplorationBadges(discoveredIds: Set<string>): ExplorationBadgeStatus[] {
  return EXPLORATION_BADGES.map((badge) => {
    const progress = Math.min(
      badge.requiredCount,
      badge.creatureIds.filter((id) => discoveredIds.has(id)).length,
    );
    const percent =
      badge.requiredCount > 0 ? Math.round((progress / badge.requiredCount) * 100) : 0;
    return {
      ...badge,
      progress,
      percent,
      earned: progress >= badge.requiredCount,
    };
  });
}

export { ACCOUNT_CHANGE_EVENT };
