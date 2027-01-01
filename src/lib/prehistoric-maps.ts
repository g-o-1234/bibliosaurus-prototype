import classicValleyImg from "@/assets/world-bg.jpg";
import triassicLg from "@/assets/maps-opt/triassic-lg.webp";
import triassicSm from "@/assets/maps-opt/triassic-sm.webp";
import jurassicLg from "@/assets/maps-opt/jurassic-lg.webp";
import jurassicSm from "@/assets/maps-opt/jurassic-sm.webp";
import cretaceousLg from "@/assets/maps-opt/cretaceous-lg.webp";
import cretaceousSm from "@/assets/maps-opt/cretaceous-sm.webp";
import oceansLg from "@/assets/maps-opt/oceans-lg.webp";
import oceansSm from "@/assets/maps-opt/oceans-sm.webp";
import skiesLg from "@/assets/maps-opt/skies-lg.webp";
import skiesSm from "@/assets/maps-opt/skies-sm.webp";

export type PrehistoricMapId =
  "valley" | "triassic" | "jurassic" | "cretaceous" | "oceans" | "skies";

export type HotspotKind = "Vegetation" | "Terrain" | "Water" | "Sky" | "Geology" | "Wildlife";

export type PrehistoricMapLandmark = {
  id: string;
  kind: HotspotKind;
  title: string;
  /** Percentage coordinates relative to the 16:9 landscape image */
  x: number;
  y: number;
  note: string;
};

export type PrehistoricMapEnvironment = {
  vegetation: string;
  terrain: string;
  waterOrSkyLabel: string;
  waterOrSky: string;
  geology: string;
};

export type PrehistoricMapTheme = {
  /** Card and field-notes surface color */
  surface: string;
  /** Soft hairline border color */
  border: string;
  /** High-contrast primary ink on surface */
  ink: string;
  /** Secondary body text ink on surface */
  mutedInk: string;
  /** Primary interactive button / pin fill */
  accent: string;
  /** Text/icon color placed on accent fill */
  accentInk: string;
  /** CSS gradient used if the illustration ever fails to load */
  fallbackGradient: string;
};

export type PrehistoricMap = {
  id: PrehistoricMapId;
  name: string;
  eraLabel: string;
  timeSpan: string;
  climateNote: string;
  landscapeNote: string;
  atmosphereLabel: string;
  shortDescription: string;
  worldIntro: string;
  coverImage: string;
  coverThumb: string;
  coverAlt: string;
  theme: PrehistoricMapTheme;
  environment: PrehistoricMapEnvironment;
  landmarks: PrehistoricMapLandmark[];
};

export const CLASSIC_VALLEY_MAP: PrehistoricMap = {
  id: "valley",
  name: "Dinosaur Valley",
  eraLabel: "Classic World",
  timeSpan: "Home Habitat",
  climateNote: "Warm coastal breeze",
  landscapeNote: "Fern meadow & volcano bay",
  atmosphereLabel: "Calm sunlit valley",
  shortDescription:
    "Your original Bibliosaurus valley where you care for, feed, and grow your active dinosaur.",
  worldIntro:
    "This is your home habitat in Bibliosaurus—a sunlit valley framed by towering ferns, a calm bay, and a gentle volcano on the horizon.",
  coverImage: classicValleyImg,
  coverThumb: classicValleyImg,
  coverAlt: "Sunlit green prehistoric valley overlooking a calm bay and distant smoking volcano",
  theme: {
    surface: "#f5f2e8",
    border: "#d8ceb8",
    ink: "#1f3c27",
    mutedInk: "#4c6252",
    accent: "#256a3e",
    accentInk: "#fcf5e6",
    fallbackGradient: "linear-gradient(135deg, #c9dfb5 0%, #86b4a8 55%, #e8d2a6 100%)",
  },
  environment: {
    vegetation: "Palm-like tree ferns, curling fiddleheads, and grassy meadows",
    terrain: "Gentle coastal clearing rising into wooded ridges",
    waterOrSkyLabel: "Water",
    waterOrSky: "Calm sheltered bay lapping sandy coves",
    geology: "Volcanic mountain peak enriching the valley soil",
  },
  landmarks: [
    {
      id: "valley-clearing",
      kind: "Terrain",
      title: "Fern Clearing",
      x: 50,
      y: 74,
      note: "A quiet grassy clearing right in the middle of the valley where your dinosaur likes to rest between reading sessions.",
    },
    {
      id: "valley-bay",
      kind: "Water",
      title: "Sheltered Bay",
      x: 56,
      y: 44,
      note: "Shallow sparkling water bends inland around rocky headlands, cooling the warm afternoon air.",
    },
    {
      id: "valley-volcano",
      kind: "Geology",
      title: "Beacon Volcano",
      x: 80,
      y: 25,
      note: "Rich volcanic soil feeds the thick fern groves and palm-like trees all around the valley.",
    },
  ],
};

export const PREHISTORIC_MAPS: PrehistoricMap[] = [
  {
    id: "triassic",
    name: "Triassic Period",
    eraLabel: "Early Mesozoic",
    timeSpan: "252–201 million years ago",
    climateNote: "Hot, dry & seasonal",
    landscapeNote: "Red-rock mesas & oasis rivers",
    atmosphereLabel: "Drifting volcanic ash & warm haze",
    shortDescription:
      "Cross sun-baked sandstone canyons, oasis streams, and steaming volcanic ridges at the dawn of the dinosaur age.",
    worldIntro:
      "During the Triassic Period, Earth's continents formed one giant landmass called Pangaea. Dry red-rock canyons stretched between curving oasis rivers where early conifers, cycads, and horsetails took root.",
    coverImage: triassicLg,
    coverThumb: triassicSm,
    coverAlt:
      "Red-rock desert mesas and winding oasis river under a warm amber sunset sky with distant smoking volcanoes",
    theme: {
      surface: "#fdf3e7",
      border: "#e6c6a8",
      ink: "#4a2414",
      mutedInk: "#7a4a31",
      accent: "#b84f24",
      accentInk: "#fff8f1",
      fallbackGradient: "linear-gradient(135deg, #f3c48a 0%, #c96d3b 55%, #8f3f26 100%)",
    },
    environment: {
      vegetation: "Early cycads, tough rust-colored ferns, and riverbank horsetails",
      terrain: "Sun-baked desert flats, sandstone plateaus, and winding canyons",
      waterOrSkyLabel: "Water",
      waterOrSky: "Seasonal braided oasis streams carving across the dry basin",
      geology: "Iron-rich red mesas and active smoking cinder cone volcanoes",
    },
    landmarks: [
      {
        id: "triassic-mesas",
        kind: "Geology",
        title: "Crimson Mesas",
        x: 17,
        y: 34,
        note: "Flat-topped sandstone cliffs colored by iron minerals towered above the dry canyon floor.",
      },
      {
        id: "triassic-volcanoes",
        kind: "Geology",
        title: "Cinder Cones",
        x: 72,
        y: 23,
        note: "Restless volcanoes sent pale ribbons of smoke across the amber sky as Pangaea slowly pulled apart.",
      },
      {
        id: "triassic-oasis",
        kind: "Water",
        title: "Horsetail Oasis",
        x: 52,
        y: 58,
        note: "Shallow seasonal rivers carved cool corridors through the desert, feeding green strips along both banks.",
      },
      {
        id: "triassic-cycads",
        kind: "Vegetation",
        title: "Early Cycad Grove",
        x: 78,
        y: 56,
        note: "Hardy cycads and stiff horsetails thrived near the water long before flowering trees existed.",
      },
      {
        id: "triassic-fern-ridge",
        kind: "Terrain",
        title: "Sun-Baked Flats",
        x: 24,
        y: 78,
        note: "Dry rust-brown ferns framed dusty gravel flats baked by hot interior winds far from the ocean.",
      },
    ],
  },
  {
    id: "jurassic",
    name: "Jurassic Period",
    eraLabel: "Middle Mesozoic",
    timeSpan: "201–145 million years ago",
    climateNote: "Warm, misty & humid",
    landscapeNote: "Ancient conifer forests & lagoons",
    atmosphereLabel: "Drifting valley mist & forest pollen",
    shortDescription:
      "Wander through misty emerald valleys lined with towering monkey-puzzle pines, giant tree ferns, and quiet lagoons.",
    worldIntro:
      "As Pangaea began to split apart in the Jurassic Period, seas crept inward and turned dry deserts into lush green valleys draped in morning mist and giant fern canopies.",
    coverImage: jurassicLg,
    coverThumb: jurassicSm,
    coverAlt:
      "Misty emerald-green valley with towering monkey-puzzle conifers, giant tree ferns, and a shimmering teal lagoon",
    theme: {
      surface: "#edf6ef",
      border: "#b8d6c0",
      ink: "#163925",
      mutedInk: "#3d664f",
      accent: "#246642",
      accentInk: "#f4fbf6",
      fallbackGradient: "linear-gradient(135deg, #b8dfbd 0%, #4d8f69 55%, #27584a 100%)",
    },
    environment: {
      vegetation: "Towering monkey-puzzle conifers, giant tree ferns, and mossy fiddleheads",
      terrain: "Layered emerald valleys rising into cloud-draped mountain ridges",
      waterOrSkyLabel: "Water",
      waterOrSky: "Calm teal lagoons and slow forest rivers fed by mountain rain",
      geology: "Jagged forested peaks catching humid ocean winds and valley mist",
    },
    landmarks: [
      {
        id: "jurassic-canopy",
        kind: "Vegetation",
        title: "Monkey-Puzzle Ridge",
        x: 26,
        y: 25,
        note: "Tall Araucaria conifers rose high above the valley floor, casting cool shade over tangled fern thickets.",
      },
      {
        id: "jurassic-peaks",
        kind: "Geology",
        title: "Cloud Peaks",
        x: 74,
        y: 22,
        note: "Warm ocean winds climbed these steep mossy mountains, forming drifting blankets of cool valley mist.",
      },
      {
        id: "jurassic-lagoon",
        kind: "Water",
        title: "Mist Lagoon",
        x: 47,
        y: 62,
        note: "Calm mineral-rich lagoons mirrored the peaks and kept the surrounding riverbanks lush all year.",
      },
      {
        id: "jurassic-fiddleheads",
        kind: "Vegetation",
        title: "Fiddlehead Floor",
        x: 13,
        y: 78,
        note: "Curling fern fronds unrolled across damp moss rocks where sunlight broke through the forest canopy.",
      },
      {
        id: "jurassic-moss-slope",
        kind: "Terrain",
        title: "Mossy Basin",
        x: 84,
        y: 72,
        note: "Soft mossy boulders sloped down into wide humid clearings cushioned by fallen conifer needles.",
      },
    ],
  },
  {
    id: "cretaceous",
    name: "Cretaceous Period",
    eraLabel: "Late Mesozoic",
    timeSpan: "145–66 million years ago",
    climateNote: "Mild, bright & breezy",
    landscapeNote: "Flowering meadows & chalk cliffs",
    atmosphereLabel: "Drifting blossoms & sunlit river glints",
    shortDescription:
      "Explore sunlit river deltas where the very first flowering trees bloomed beside dramatic white chalk coastlines.",
    worldIntro:
      "The Cretaceous Period transformed the planet with color. Flowering plants like magnolias spread across broad floodplains while wide river deltas wound past towering chalk cliffs into open seas.",
    coverImage: cretaceousLg,
    coverThumb: cretaceousSm,
    coverAlt:
      "Bright coastal floodplain with blooming pink magnolia trees, tall redwoods, winding blue river delta, and white chalk cliffs",
    theme: {
      surface: "#edf5fb",
      border: "#b8d4e6",
      ink: "#12344b",
      mutedInk: "#3c627b",
      accent: "#196694",
      accentInk: "#f2f9fd",
      fallbackGradient: "linear-gradient(135deg, #9ed3f0 0%, #4b94c2 55%, #b5cf7e 100%)",
    },
    environment: {
      vegetation: "Early flowering magnolias, wildflowers, tall redwoods, and broad-leaf trees",
      terrain: "Open sunlit floodplains, grassy meadows, and lush coastal wetlands",
      waterOrSkyLabel: "Water",
      waterOrSky: "Broad winding river delta draining out to a sunlit inland sea",
      geology: "Bright white chalk cliffs formed from millions of tiny ancient sea shells",
    },
    landmarks: [
      {
        id: "cretaceous-magnolias",
        kind: "Vegetation",
        title: "Blossom Grove",
        x: 15,
        y: 52,
        note: "Early flowering trees such as magnolias dotted the forest edge with cream and pale-pink petals.",
      },
      {
        id: "cretaceous-redwoods",
        kind: "Vegetation",
        title: "Redwood Watch",
        x: 77,
        y: 34,
        note: "Towering coastal conifers shared the sunlit hills with newer broad-leaved deciduous trees.",
      },
      {
        id: "cretaceous-cliffs",
        kind: "Geology",
        title: "White Chalk Cliffs",
        x: 61,
        y: 31,
        note: "The Cretaceous gets its name from thick chalk beds—built over millions of years from microscopic sea shells.",
      },
      {
        id: "cretaceous-delta",
        kind: "Water",
        title: "Sunlit River Delta",
        x: 50,
        y: 62,
        note: "Winding wetland channels carried silt and nutrients from forested hills out toward the open sea.",
      },
      {
        id: "cretaceous-meadow",
        kind: "Terrain",
        title: "Wildflower Meadow",
        x: 24,
        y: 80,
        note: "Low open floodplains bloomed with yellow, violet, and pink petals alongside soft ferns.",
      },
    ],
  },
  {
    id: "oceans",
    name: "Prehistoric Oceans",
    eraLabel: "Mesozoic Seas",
    timeSpan: "252–66 million years ago",
    climateNote: "Warm sunlit currents",
    landscapeNote: "Kelp forests, reefs & marine reptiles",
    atmosphereLabel: "Shimmering sunbeams & rising bubbles",
    shortDescription:
      "Dive beneath shimmering ocean waves where plesiosaurs and ichthyosaurs glide past golden kelp forests and ammonite reefs.",
    worldIntro:
      "Warm shallow seas covered huge stretches of the Mesozoic world. Long-necked plesiosaurs and swift ichthyosaurs swam through shafts of sunlight above swaying kelp forests, coiled ammonites, and feathery reef gardens.",
    coverImage: oceansLg,
    coverThumb: oceansSm,
    coverAlt:
      "Underwater prehistoric ocean scene with a long-necked plesiosaur, streamlined ichthyosaur, coiled ammonites, golden sunbeams, swaying kelp, and coral reefs",
    theme: {
      surface: "#e9f4f5",
      border: "#add2d7",
      ink: "#0b343b",
      mutedInk: "#2f6169",
      accent: "#0d6673",
      accentInk: "#f0fbfc",
      fallbackGradient: "linear-gradient(135deg, #7cd0cf 0%, #1d8a96 55%, #0c4d63 100%)",
    },
    environment: {
      vegetation: "Towering golden kelp forests swaying gently in warm tidal currents",
      terrain: "Pale sandy basins framed by terraced underwater limestone ledges",
      waterOrSkyLabel: "Water",
      waterOrSky: "Crystal-clear turquoise shallows sloping toward deeper sapphire seas",
      geology: "Layered fossil-rich carbonate reefs sheltering coiled ammonite shells",
    },
    landmarks: [
      {
        id: "oceans-plesiosaur",
        kind: "Wildlife",
        title: "Gliding Plesiosaur",
        x: 71,
        y: 35,
        note: "Plesiosaurs used four broad paddle-like flippers to fly gracefully through warm sunlit water, hunting small fish.",
      },
      {
        id: "oceans-ichthyosaur",
        kind: "Wildlife",
        title: "Cruising Ichthyosaur",
        x: 25,
        y: 48,
        note: "Shaped like fast modern dolphins, ichthyosaurs were marine reptiles built for speed across open seas.",
      },
      {
        id: "oceans-sunbeams",
        kind: "Water",
        title: "Surface Sunbeams",
        x: 50,
        y: 18,
        note: "Bright golden rays pierced clear shallow water, warming the reef and fueling ancient marine food webs.",
      },
      {
        id: "oceans-kelp",
        kind: "Vegetation",
        title: "Golden Kelp Forest",
        x: 11,
        y: 32,
        note: "Tall waving kelp fronds bent smoothly with every tide, creating sheltered lanes along the reef edge.",
      },
      {
        id: "oceans-ammonites",
        kind: "Geology",
        title: "Ammonite Reef Bed",
        x: 32,
        y: 80,
        note: "Coiled ammonites and feathery crinoids thrived on warm limestone rocks, later leaving behind famous spiral fossils.",
      },
    ],
  },
  {
    id: "skies",
    name: "Prehistoric Skies",
    eraLabel: "Coastal Heights",
    timeSpan: "228–66 million years ago",
    climateNote: "Crisp high-altitude winds",
    landscapeNote: "Chalk cliffs, islands & soaring skies",
    atmosphereLabel: "Drifting cloud banks & gliding wings",
    shortDescription:
      "Stand atop windswept white sea cliffs beneath soaring pterosaurs, turquoise coves, volcanic islands, and towering clouds.",
    worldIntro:
      "High above sparkling coastal bays, warm sunlight heated white chalk cliffs and offshore islands to create smooth rising winds—lifting soaring pterosaurs between towering cumulus clouds.",
    coverImage: skiesLg,
    coverThumb: skiesSm,
    coverAlt:
      "High cliff overlook above turquoise coastal coves and distant volcanic islands with three soaring pterosaurs beneath golden cumulus clouds",
    theme: {
      surface: "#f3f1f9",
      border: "#cdc9e2",
      ink: "#232649",
      mutedInk: "#50547c",
      accent: "#4d5594",
      accentInk: "#f7f6fc",
      fallbackGradient: "linear-gradient(135deg, #f7d6b5 0%, #a9b4df 55%, #4f88a8 100%)",
    },
    environment: {
      vegetation: "Hardy wind-sculpted coastal pines and salt-tolerant cliff shrubs",
      terrain: "Steep white chalk headlands curving down to sandy turquoise coves",
      waterOrSkyLabel: "Sky & coast",
      waterOrSky: "Broad golden-peach skies filled with towering sunlit cloud canyons",
      geology: "Eroded sea cliffs, limestone ledges, and distant volcanic offshore islands",
    },
    landmarks: [
      {
        id: "skies-pterosaurs",
        kind: "Wildlife",
        title: "Soaring Pterosaurs",
        x: 74,
        y: 25,
        note: "With lightweight hollow bones and wide leathery wings, pterosaurs rode warm updrafts for miles without flapping.",
      },
      {
        id: "skies-clouds",
        kind: "Sky",
        title: "Cumulus Canyons",
        x: 34,
        y: 24,
        note: "Rising sea air built tall sunlit clouds above the coast, marking invisible highways of warm thermal wind.",
      },
      {
        id: "skies-island",
        kind: "Geology",
        title: "Volcanic Island Chain",
        x: 27,
        y: 44,
        note: "Misty volcanic islands rose far offshore, catching ocean swells and guiding travelers across the open bay.",
      },
      {
        id: "skies-cliffs",
        kind: "Terrain",
        title: "Chalk Sea Cliffs",
        x: 68,
        y: 56,
        note: "Pale cliffs plunged straight down to sheltered sandy coves carved slowly by thousands of years of waves.",
      },
      {
        id: "skies-pines",
        kind: "Vegetation",
        title: "Wind-Swept Cliff Pines",
        x: 13,
        y: 74,
        note: "Twisted ancient conifers gripped the rocky rim, leaning inland with the steady coastal breeze.",
      },
    ],
  },
];

export const ALL_MAPS: PrehistoricMap[] = [CLASSIC_VALLEY_MAP, ...PREHISTORIC_MAPS];

export function isPrehistoricMapId(value: unknown): value is PrehistoricMapId {
  return (
    value === "valley" ||
    value === "triassic" ||
    value === "jurassic" ||
    value === "cretaceous" ||
    value === "oceans" ||
    value === "skies"
  );
}

export function getPrehistoricMapById(id: PrehistoricMapId): PrehistoricMap {
  return ALL_MAPS.find((m) => m.id === id) ?? CLASSIC_VALLEY_MAP;
}
