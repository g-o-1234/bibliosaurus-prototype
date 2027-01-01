import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  rpc,
  useAchievements,
  useProfile,
  useRefreshMe,
  useTransactions,
  useUserAchievements,
} from "@/hooks/use-data";
import { usePrehistoricExploration } from "@/hooks/use-prehistoric-exploration";
import type { PrehistoricCreature } from "@/lib/prehistoric-creatures";
import type { MapDiscoveryActivity, PrehistoricMapKey } from "@/lib/prehistoric-exploration";
import {
  getPrehistoricMapById,
  PREHISTORIC_MAPS,
  type PrehistoricMapId,
} from "@/lib/prehistoric-maps";
import {
  ACCOUNT_CHANGE_EVENT,
  computeTotalEnergyMilestone,
  evaluateExplorationBadges,
  evaluateMapUnlock,
  MAP_PROGRESSION_CHANGE_EVENT,
  readStoredMapProgression,
  writeStoredMapProgression,
  type ExplorationBadgeStatus,
  type MapUnlockStatus,
  type StoredMapProgression,
} from "@/lib/prehistoric-progression";

const EMPTY_STORED_PROGRESSION: StoredMapProgression = {
  unlockedMapIds: ["triassic"],
  awardedBadgeIds: [],
};

export type MapProgressionSnapshot = {
  statuses: Record<PrehistoricMapId, MapUnlockStatus>;
  unlockedCount: number;
  totalMaps: number;
  energyMilestoneTotal: number;
  currentEnergy: number;
  badges: ExplorationBadgeStatus[];
  earnedBadges: ExplorationBadgeStatus[];
  claimCreatureReward: (creature: PrehistoricCreature) => Promise<void>;
  claimActivityReward: (activity: MapDiscoveryActivity) => Promise<void>;
};

/**
 * Unifies the five prehistoric maps with Bibliosaurus's existing reading
 * achievements, Fossil Energy balance, Dino Eggs, and reward ledger.
 */
export function useMapProgression(): MapProgressionSnapshot {
  const { data: profile, isFetching: profileFetching } = useProfile();
  const { data: userAchievements, isFetching: achievementsFetching } = useUserAchievements();
  const { data: achievementCatalogRows } = useAchievements();
  const { data: transactions } = useTransactions(200);
  const refreshMe = useRefreshMe();
  const { discoveredIds } = usePrehistoricExploration();

  // Start with SSR-safe defaults and hydrate inside useEffect to avoid mismatch
  // and prevent leaking state across accounts during transitions.
  const [stored, setStored] = useState<StoredMapProgression>(EMPTY_STORED_PROGRESSION);
  const [hydrated, setHydrated] = useState(false);
  const skipSelfEventRef = useRef(false);

  const syncStored = useCallback(() => {
    if (skipSelfEventRef.current) {
      skipSelfEventRef.current = false;
      return;
    }
    setStored(readStoredMapProgression());
  }, []);

  const persistStored = useCallback((next: StoredMapProgression) => {
    skipSelfEventRef.current = true;
    writeStoredMapProgression(next);
    skipSelfEventRef.current = false;
    setStored(next);
  }, []);

  useEffect(() => {
    setStored(readStoredMapProgression());
    setHydrated(true);
    const onAccountChange = () => {
      skipSelfEventRef.current = false;
      setStored(readStoredMapProgression());
    };
    window.addEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
    window.addEventListener(MAP_PROGRESSION_CHANGE_EVENT, syncStored);
    return () => {
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, onAccountChange);
      window.removeEventListener(MAP_PROGRESSION_CHANGE_EVENT, syncStored);
    };
  }, [syncStored]);

  const dataReady =
    hydrated &&
    Boolean(profile) &&
    Boolean(userAchievements) &&
    !profileFetching &&
    !achievementsFetching;

  const earnedAchievementIds = useMemo(
    () => new Set((userAchievements ?? []).map((a) => a.achievement_id)),
    [userAchievements],
  );

  const achievementCatalog = useMemo(() => {
    const map = new Map<string, { name: string; description: string }>();
    for (const row of achievementCatalogRows ?? []) {
      map.set(row.id, { name: row.name, description: row.description });
    }
    return map;
  }, [achievementCatalogRows]);

  const energyMilestoneTotal = useMemo(
    () => computeTotalEnergyMilestone(profile?.energy, transactions ?? []),
    [profile?.energy, transactions],
  );

  const previouslyUnlockedIds = useMemo(
    () => new Set<string>(stored.unlockedMapIds),
    [stored.unlockedMapIds],
  );

  const statuses = useMemo(() => {
    const ctx = {
      earnedAchievementIds,
      achievementCatalog,
      energyMilestoneTotal,
      previouslyUnlockedIds,
    };
    const out = {
      valley: evaluateMapUnlock("valley", ctx),
      triassic: evaluateMapUnlock("triassic", ctx),
      jurassic: evaluateMapUnlock("jurassic", ctx),
      cretaceous: evaluateMapUnlock("cretaceous", ctx),
      oceans: evaluateMapUnlock("oceans", ctx),
      skies: evaluateMapUnlock("skies", ctx),
    } satisfies Record<PrehistoricMapId, MapUnlockStatus>;
    return out;
  }, [earnedAchievementIds, achievementCatalog, energyMilestoneTotal, previouslyUnlockedIds]);

  // Persist newly unlocked maps immediately once the active account's data is loaded
  // so spending energy never re-locks them and account switches never leak unlocks.
  useEffect(() => {
    if (!dataReady) return;
    const newlyUnlocked: PrehistoricMapKey[] = [];
    for (const map of PREHISTORIC_MAPS) {
      if (map.id === "valley") continue;
      if (statuses[map.id].unlocked && !previouslyUnlockedIds.has(map.id)) {
        newlyUnlocked.push(map.id);
      }
    }
    if (newlyUnlocked.length > 0) {
      persistStored({
        ...stored,
        unlockedMapIds: [...new Set([...stored.unlockedMapIds, ...newlyUnlocked])],
      });
    }
  }, [dataReady, statuses, previouslyUnlockedIds, stored, persistStored]);

  const badges = useMemo(() => evaluateExplorationBadges(discoveredIds), [discoveredIds]);
  const earnedBadges = useMemo(() => badges.filter((b) => b.earned), [badges]);

  // Award optional exploration badges (one-time +10 Dino Eggs each) via existing ledger.
  useEffect(() => {
    if (!dataReady) return;
    const pendingBadges = earnedBadges.filter((b) => !stored.awardedBadgeIds.includes(b.id));
    if (pendingBadges.length === 0) return;

    const nextAwarded = [
      ...new Set([...stored.awardedBadgeIds, ...pendingBadges.map((b) => b.id)]),
    ];
    persistStored({ ...stored, awardedBadgeIds: nextAwarded });

    void (async () => {
      let anyAwarded = false;
      for (const badge of pendingBadges) {
        try {
          const res = await rpc<{ awarded: boolean; amount: number }>("claim_map_reward", {
            p_kind: "badge",
            p_ref_id: badge.id,
            p_label: `Explorer badge: ${badge.name}`,
          });
          if (res?.awarded) {
            anyAwarded = true;
            toast.success(`Badge earned: ${badge.name}!`, {
              description: `+${res.amount} Dino Eggs added to your Dinosaur World.`,
            });
          }
        } catch {
          // Non-demo backend without custom RPC preserves badge locally without erroring.
        }
      }
      if (anyAwarded) refreshMe();
    })();
  }, [dataReady, earnedBadges, stored, persistStored, refreshMe]);

  const claimCreatureReward = useCallback(
    async (creature: PrehistoricCreature) => {
      try {
        const mapName = getPrehistoricMapById(creature.mapId).name;
        const res = await rpc<{ awarded: boolean; amount: number }>("claim_map_reward", {
          p_kind: "creature",
          p_ref_id: creature.id,
          p_label: `Discovered ${creature.name} (${mapName})`,
        });
        if (res?.awarded) {
          refreshMe();
          toast.success(`Discovered ${creature.name}!`, {
            description: `+${res.amount} Fossil Energy added to your balance.`,
          });
        }
      } catch {
        // Keep local discovery saved cleanly when backend RPC is unavailable.
      }
    },
    [refreshMe],
  );

  const claimActivityReward = useCallback(
    async (activity: MapDiscoveryActivity) => {
      try {
        const res = await rpc<{ awarded: boolean; amount: number }>("claim_map_reward", {
          p_kind: "activity",
          p_ref_id: activity.id,
          p_label: `Discovery activity: ${activity.title}`,
        });
        if (res?.awarded) {
          refreshMe();
          toast.success(`Activity completed!`, {
            description: `+${res.amount} Fossil Energy added to your balance.`,
          });
        }
      } catch {
        // Keep local activity progress saved cleanly when backend RPC is unavailable.
      }
    },
    [refreshMe],
  );

  const unlockedCount = PREHISTORIC_MAPS.filter(
    (m) => m.id !== "valley" && statuses[m.id].unlocked,
  ).length;

  return {
    statuses,
    unlockedCount,
    totalMaps: PREHISTORIC_MAPS.length,
    energyMilestoneTotal,
    currentEnergy: Number(profile?.energy ?? 0),
    badges,
    earnedBadges,
    claimCreatureReward,
    claimActivityReward,
  };
}
