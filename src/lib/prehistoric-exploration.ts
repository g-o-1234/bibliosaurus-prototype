import { ACCOUNT_CHANGE_EVENT, scopedStorageGet, scopedStorageSet } from "./account-switcher";
import { getCreaturesForMap, PREHISTORIC_CREATURES } from "./prehistoric-creatures";
import { getPrehistoricMapById, PREHISTORIC_MAPS, type PrehistoricMapId } from "./prehistoric-maps";

export const DISCOVERED_CREATURES_KEY = "bibliosaurus:discovered-creatures:v1";
export const MAP_EXPLORATION_KEY = "bibliosaurus:map-exploration:v1";
export const EXPLORATION_CHANGE_EVENT = "bibliosaurus:exploration-change";

export type PrehistoricMapKey = Exclude<PrehistoricMapId, "valley">;

export type ExplorationMeta = {
  visitedLandmarkIds: string[];
  completedActivityIds: string[];
  discoveryDates: Record<string, string>;
};

export type ClueActivity = {
  id: string;
  mapId: PrehistoricMapKey;
  kind: "clue";
  title: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type LandmarkActivity = {
  id: string;
  mapId: PrehistoricMapKey;
  kind: "landmarks";
  title: string;
  description: string;
  requiredCount: number;
};

export type MapDiscoveryActivity = ClueActivity | LandmarkActivity;

export type MapExplorationStats = {
  mapId: PrehistoricMapKey;
  creaturesFound: number;
  creaturesTotal: number;
  creaturesPercent: number;
  landmarksVisited: number;
  landmarksTotal: number;
  activitiesDone: number;
  activitiesTotal: number;
  isComplete: boolean;
};

export type OverallExplorationStats = {
  creaturesFound: number;
  creaturesTotal: number;
  creaturesPercent: number;
  mapsCompleted: number;
  mapsTotal: number;
  landmarksVisited: number;
  landmarksTotal: number;
  activitiesDone: number;
  activitiesTotal: number;
};

/**
 * Optional, unhurried discovery activities for each of the five prehistoric maps.
 * None of these gate map access or alter the existing dinosaur reward system.
 */
export const MAP_DISCOVERY_ACTIVITIES: MapDiscoveryActivity[] = [
  /* Triassic Period */
  {
    id: "triassic-clue-hollow-bones",
    mapId: "triassic",
    kind: "clue",
    title: "Fossil Clue: Light as a Bird",
    prompt: "Which early Triassic dinosaur had hollow bones that helped it run fast?",
    options: ["Coelophysis", "Plateosaurus", "Stegosaurus"],
    correctIndex: 0,
    explanation:
      "Coelophysis means 'hollow form'—its lightweight hollow bones helped it sprint quickly along dry river canyons.",
  },
  {
    id: "triassic-landmarks-3",
    mapId: "triassic",
    kind: "landmarks",
    title: "Canyon & Volcano Spotter",
    description: "Inspect any 3 landmarks on the Triassic map to learn how Pangaea looked.",
    requiredCount: 3,
  },

  /* Jurassic Period */
  {
    id: "jurassic-clue-tall-reach",
    mapId: "jurassic",
    kind: "clue",
    title: "Fossil Clue: Reaching the Canopy",
    prompt: "Which Jurassic giant had front legs longer than its back legs?",
    options: ["Allosaurus", "Diplodocus", "Brachiosaurus"],
    correctIndex: 2,
    explanation:
      "Brachiosaurus had longer front legs, sloping its back upward like a giraffe so it could eat leaves high in conifer trees.",
  },
  {
    id: "jurassic-landmarks-3",
    mapId: "jurassic",
    kind: "landmarks",
    title: "Fern Valley Scout",
    description: "Visit any 3 landmarks in the misty Jurassic valley.",
    requiredCount: 3,
  },

  /* Cretaceous Period */
  {
    id: "cretaceous-clue-feathers",
    mapId: "cretaceous",
    kind: "clue",
    title: "Fossil Clue: Surprising Size",
    prompt: "Which Cretaceous dinosaur was about the size of a large turkey and wore feathers?",
    options: ["Tyrannosaurus rex", "Velociraptor", "Triceratops"],
    correctIndex: 1,
    explanation:
      "Real Velociraptor was roughly 0.5 m tall at the hip and had quill knobs on its arm bones proving it had wing-like feathers.",
  },
  {
    id: "cretaceous-landmarks-3",
    mapId: "cretaceous",
    kind: "landmarks",
    title: "Blossom & Cliff Explorer",
    description: "Inspect any 3 landmarks across the Cretaceous river delta and meadows.",
    requiredCount: 3,
  },

  /* Prehistoric Oceans */
  {
    id: "oceans-clue-not-dinosaurs",
    mapId: "oceans",
    kind: "clue",
    title: "Science Check: Dinosaurs or Not?",
    prompt: "True or false: Mosasaurus and Plesiosaurus were types of swimming dinosaurs.",
    options: ["True — they were sea dinosaurs", "False — they were marine reptiles"],
    correctIndex: 1,
    explanation:
      "Marine reptiles like Mosasaurus, Plesiosaurus, and Ichthyosaurus breathed air and lived in ancient seas, but they were not dinosaurs.",
  },
  {
    id: "oceans-landmarks-3",
    mapId: "oceans",
    kind: "landmarks",
    title: "Reef & Kelp Diver",
    description: "Explore any 3 landmarks beneath the waves of Prehistoric Oceans.",
    requiredCount: 3,
  },

  /* Prehistoric Skies */
  {
    id: "skies-clue-wingspan",
    mapId: "skies",
    kind: "clue",
    title: "Sky Clue: Giant Glider",
    prompt: "Which pterosaur could reach a wingspan of 10–11 m (33–36 ft)?",
    options: ["Dimorphodon", "Quetzalcoatlus", "Pteranodon"],
    correctIndex: 1,
    explanation:
      "Quetzalcoatlus was one of the largest flying animals ever known—and as a pterosaur, it was a flying reptile, not a dinosaur.",
  },
  {
    id: "skies-landmarks-3",
    mapId: "skies",
    kind: "landmarks",
    title: "Coastal Cliff Lookout",
    description: "Inspect any 3 landmarks above the cliffs and clouds of Prehistoric Skies.",
    requiredCount: 3,
  },
];

export function getActivitiesForMap(mapId: PrehistoricMapId): MapDiscoveryActivity[] {
  if (mapId === "valley") return [];
  return MAP_DISCOVERY_ACTIVITIES.filter((a) => a.mapId === mapId);
}

export function readDiscoveredCreatureIds(): Set<string> {
  try {
    const raw = scopedStorageGet(DISCOVERED_CREATURES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set();
  }
}

export function writeDiscoveredCreatureIds(ids: Set<string>) {
  scopedStorageSet(DISCOVERED_CREATURES_KEY, JSON.stringify([...ids]));
}

export function readExplorationMeta(): ExplorationMeta {
  const empty: ExplorationMeta = {
    visitedLandmarkIds: [],
    completedActivityIds: [],
    discoveryDates: {},
  };
  try {
    const raw = scopedStorageGet(MAP_EXPLORATION_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ExplorationMeta>;
    return {
      visitedLandmarkIds: Array.isArray(parsed.visitedLandmarkIds)
        ? parsed.visitedLandmarkIds.filter((x): x is string => typeof x === "string")
        : [],
      completedActivityIds: Array.isArray(parsed.completedActivityIds)
        ? parsed.completedActivityIds.filter((x): x is string => typeof x === "string")
        : [],
      discoveryDates:
        parsed.discoveryDates && typeof parsed.discoveryDates === "object"
          ? Object.fromEntries(
              Object.entries(parsed.discoveryDates).filter(
                (entry): entry is [string, string] => typeof entry[1] === "string",
              ),
            )
          : {},
    };
  } catch {
    return empty;
  }
}

export function writeExplorationMeta(meta: ExplorationMeta) {
  scopedStorageSet(MAP_EXPLORATION_KEY, JSON.stringify(meta));
}

export function emitExplorationChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EXPLORATION_CHANGE_EVENT));
  }
}

export function recordCreatureDiscovery(creatureId: string): {
  ids: Set<string>;
  meta: ExplorationMeta;
  isNew: boolean;
} {
  const ids = readDiscoveredCreatureIds();
  const meta = readExplorationMeta();
  const isNew = !ids.has(creatureId);
  if (isNew) {
    ids.add(creatureId);
    writeDiscoveredCreatureIds(ids);
    if (!meta.discoveryDates[creatureId]) {
      meta.discoveryDates[creatureId] = new Date().toISOString();
      writeExplorationMeta(meta);
    }
    emitExplorationChange();
  }
  return { ids, meta, isNew };
}

export function recordLandmarkVisit(landmarkId: string, mapId: PrehistoricMapId): ExplorationMeta {
  const meta = readExplorationMeta();
  let changed = false;

  if (!meta.visitedLandmarkIds.includes(landmarkId)) {
    meta.visitedLandmarkIds = [...meta.visitedLandmarkIds, landmarkId];
    changed = true;
  }

  // Automatically complete the map's optional landmark spotter goal when reached
  if (mapId !== "valley") {
    const map = getPrehistoricMapById(mapId);
    const mapVisitedCount = map.landmarks.filter((lm) =>
      meta.visitedLandmarkIds.includes(lm.id),
    ).length;
    for (const act of getActivitiesForMap(mapId)) {
      if (
        act.kind === "landmarks" &&
        mapVisitedCount >= act.requiredCount &&
        !meta.completedActivityIds.includes(act.id)
      ) {
        meta.completedActivityIds = [...meta.completedActivityIds, act.id];
        changed = true;
      }
    }
  }

  if (changed) {
    writeExplorationMeta(meta);
    emitExplorationChange();
  }
  return meta;
}

export function recordActivityCompletion(activityId: string): ExplorationMeta {
  const meta = readExplorationMeta();
  if (!meta.completedActivityIds.includes(activityId)) {
    meta.completedActivityIds = [...meta.completedActivityIds, activityId];
    writeExplorationMeta(meta);
    emitExplorationChange();
  }
  return meta;
}

export function getMapExplorationStats(
  mapId: PrehistoricMapKey,
  discoveredIds: Set<string>,
  visitedLandmarkIds: Set<string>,
  completedActivityIds: Set<string>,
): MapExplorationStats {
  const creatures = getCreaturesForMap(mapId);
  const creaturesFound = creatures.filter((c) => discoveredIds.has(c.id)).length;
  const creaturesTotal = creatures.length;
  const creaturesPercent =
    creaturesTotal > 0 ? Math.round((creaturesFound / creaturesTotal) * 100) : 0;

  const map = getPrehistoricMapById(mapId);
  const landmarksVisited = map.landmarks.filter((lm) => visitedLandmarkIds.has(lm.id)).length;
  const landmarksTotal = map.landmarks.length;

  const activities = getActivitiesForMap(mapId);
  const activitiesDone = activities.filter((a) => completedActivityIds.has(a.id)).length;
  const activitiesTotal = activities.length;

  return {
    mapId,
    creaturesFound,
    creaturesTotal,
    creaturesPercent,
    landmarksVisited,
    landmarksTotal,
    activitiesDone,
    activitiesTotal,
    isComplete: creaturesTotal > 0 && creaturesFound === creaturesTotal,
  };
}

export function getOverallExplorationStats(
  discoveredIds: Set<string>,
  visitedLandmarkIds: Set<string>,
  completedActivityIds: Set<string>,
): OverallExplorationStats {
  let mapsCompleted = 0;
  let landmarksVisited = 0;
  let landmarksTotal = 0;
  let activitiesDone = 0;
  let activitiesTotal = 0;

  for (const map of PREHISTORIC_MAPS) {
    if (map.id === "valley") continue;
    const stats = getMapExplorationStats(
      map.id,
      discoveredIds,
      visitedLandmarkIds,
      completedActivityIds,
    );
    if (stats.isComplete) mapsCompleted += 1;
    landmarksVisited += stats.landmarksVisited;
    landmarksTotal += stats.landmarksTotal;
    activitiesDone += stats.activitiesDone;
    activitiesTotal += stats.activitiesTotal;
  }

  const creaturesTotal = PREHISTORIC_CREATURES.length;
  const creaturesFound = PREHISTORIC_CREATURES.filter((c) => discoveredIds.has(c.id)).length;
  const creaturesPercent =
    creaturesTotal > 0 ? Math.round((creaturesFound / creaturesTotal) * 100) : 0;

  return {
    creaturesFound,
    creaturesTotal,
    creaturesPercent,
    mapsCompleted,
    mapsTotal: PREHISTORIC_MAPS.length,
    landmarksVisited,
    landmarksTotal,
    activitiesDone,
    activitiesTotal,
  };
}

export function formatDiscoveryDate(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export { ACCOUNT_CHANGE_EVENT };
