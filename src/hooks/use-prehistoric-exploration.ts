import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ACCOUNT_CHANGE_EVENT,
  EXPLORATION_CHANGE_EVENT,
  getMapExplorationStats,
  getOverallExplorationStats,
  readDiscoveredCreatureIds,
  readExplorationMeta,
  recordActivityCompletion,
  recordCreatureDiscovery,
  recordLandmarkVisit,
  type MapExplorationStats,
  type PrehistoricMapKey,
} from "@/lib/prehistoric-exploration";
import type { PrehistoricMapId } from "@/lib/prehistoric-maps";

/**
 * Reactive hook for prehistoric map discovery progress, visited landmarks,
 * discovery dates, and optional activities. Stays synchronized across routes
 * and isolates state per active account (including Guest/Private memory mode).
 */
export function usePrehistoricExploration() {
  const [discoveredIds, setDiscoveredIds] = useState<Set<string>>(() => new Set());
  const [visitedLandmarkIds, setVisitedLandmarkIds] = useState<Set<string>>(() => new Set());
  const [completedActivityIds, setCompletedActivityIds] = useState<Set<string>>(() => new Set());
  const [discoveryDates, setDiscoveryDates] = useState<Record<string, string>>({});

  const syncFromStorage = useCallback(() => {
    const ids = readDiscoveredCreatureIds();
    const meta = readExplorationMeta();
    setDiscoveredIds(ids);
    setVisitedLandmarkIds(new Set(meta.visitedLandmarkIds));
    setCompletedActivityIds(new Set(meta.completedActivityIds));
    setDiscoveryDates(meta.discoveryDates);
  }, []);

  useEffect(() => {
    syncFromStorage();
    window.addEventListener(ACCOUNT_CHANGE_EVENT, syncFromStorage);
    window.addEventListener(EXPLORATION_CHANGE_EVENT, syncFromStorage);
    return () => {
      window.removeEventListener(ACCOUNT_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener(EXPLORATION_CHANGE_EVENT, syncFromStorage);
    };
  }, [syncFromStorage]);

  const markCreatureDiscovered = useCallback((creatureId: string) => {
    const { ids, meta, isNew } = recordCreatureDiscovery(creatureId);
    setDiscoveredIds(new Set(ids));
    setDiscoveryDates({ ...meta.discoveryDates });
    return isNew;
  }, []);

  const markLandmarkVisited = useCallback((landmarkId: string, mapId: PrehistoricMapId) => {
    const meta = recordLandmarkVisit(landmarkId, mapId);
    setVisitedLandmarkIds(new Set(meta.visitedLandmarkIds));
    setCompletedActivityIds(new Set(meta.completedActivityIds));
  }, []);

  const markActivityCompleted = useCallback((activityId: string) => {
    const meta = recordActivityCompletion(activityId);
    setCompletedActivityIds(new Set(meta.completedActivityIds));
  }, []);

  const getMapStats = useCallback(
    (mapId: PrehistoricMapKey): MapExplorationStats =>
      getMapExplorationStats(mapId, discoveredIds, visitedLandmarkIds, completedActivityIds),
    [discoveredIds, visitedLandmarkIds, completedActivityIds],
  );

  const overallStats = useMemo(
    () => getOverallExplorationStats(discoveredIds, visitedLandmarkIds, completedActivityIds),
    [discoveredIds, visitedLandmarkIds, completedActivityIds],
  );

  return {
    discoveredIds,
    visitedLandmarkIds,
    completedActivityIds,
    discoveryDates,
    markCreatureDiscovered,
    markLandmarkVisited,
    markActivityCompleted,
    getMapStats,
    overallStats,
  };
}
