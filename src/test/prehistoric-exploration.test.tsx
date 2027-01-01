import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CollectionJournal } from "@/components/CollectionJournal";
import { PrehistoricMapDetail, PrehistoricMapGallery } from "@/components/PrehistoricMapExplorer";
import {
  _resetAccountSwitcherMemoryForTests,
  createLocalFamilyAccount,
} from "@/lib/account-switcher";
import {
  getActivitiesForMap,
  getMapExplorationStats,
  getOverallExplorationStats,
  readDiscoveredCreatureIds,
  recordCreatureDiscovery,
  recordLandmarkVisit,
} from "@/lib/prehistoric-exploration";
import { getPrehistoricMapById, PREHISTORIC_MAPS } from "@/lib/prehistoric-maps";

describe("prehistoric exploration tracking helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
  });

  it("computes accurate per-map and overall completion percentages", () => {
    const emptyOverall = getOverallExplorationStats(new Set(), new Set(), new Set());
    expect(emptyOverall.creaturesFound).toBe(0);
    expect(emptyOverall.creaturesTotal).toBe(17);
    expect(emptyOverall.creaturesPercent).toBe(0);
    expect(emptyOverall.mapsCompleted).toBe(0);

    const triassicComplete = new Set(["coelophysis", "plateosaurus", "herrerasaurus"]);
    const triassicStats = getMapExplorationStats(
      "triassic",
      triassicComplete,
      new Set(),
      new Set(),
    );
    expect(triassicStats.creaturesFound).toBe(3);
    expect(triassicStats.creaturesPercent).toBe(100);
    expect(triassicStats.isComplete).toBe(true);

    const jurassicPartial = getMapExplorationStats(
      "jurassic",
      new Set(["stegosaurus"]),
      new Set(),
      new Set(),
    );
    expect(jurassicPartial.creaturesFound).toBe(1);
    expect(jurassicPartial.creaturesTotal).toBe(4);
    expect(jurassicPartial.creaturesPercent).toBe(25);
    expect(jurassicPartial.isComplete).toBe(false);

    const partialOverall = getOverallExplorationStats(
      new Set(["coelophysis", "plateosaurus", "herrerasaurus", "stegosaurus"]),
      new Set(),
      new Set(),
    );
    expect(partialOverall.creaturesFound).toBe(4);
    expect(partialOverall.creaturesPercent).toBe(24);
    expect(partialOverall.mapsCompleted).toBe(1);
  });

  it("defines 2 optional discovery activities for every prehistoric map", () => {
    for (const map of PREHISTORIC_MAPS) {
      if (map.id === "valley") continue;
      const activities = getActivitiesForMap(map.id);
      expect(activities).toHaveLength(2);
      expect(activities.some((a) => a.kind === "clue")).toBe(true);
      expect(activities.some((a) => a.kind === "landmarks")).toBe(true);
    }
  });

  it("persists creature discoveries and isolates progress between accounts", async () => {
    recordCreatureDiscovery("stegosaurus");
    expect(readDiscoveredCreatureIds().has("stegosaurus")).toBe(true);

    // Create and switch to a separate family account
    await createLocalFamilyAccount({
      username: "second_reader",
      displayName: "Second Reader",
      password: "password123",
    });
    expect(readDiscoveredCreatureIds().size).toBe(0);

    recordCreatureDiscovery("mosasaurus");
    expect(readDiscoveredCreatureIds().has("mosasaurus")).toBe(true);
    expect(readDiscoveredCreatureIds().has("stegosaurus")).toBe(false);
  });

  it("auto-completes the optional landmark spotter activity after visiting 3 landmarks", () => {
    const triassic = getPrehistoricMapById("triassic");
    recordLandmarkVisit(triassic.landmarks[0]!.id, "triassic");
    recordLandmarkVisit(triassic.landmarks[1]!.id, "triassic");
    let stats = getMapExplorationStats(
      "triassic",
      new Set(),
      new Set([triassic.landmarks[0]!.id, triassic.landmarks[1]!.id]),
      new Set(),
    );
    expect(stats.activitiesDone).toBe(0);

    const meta = recordLandmarkVisit(triassic.landmarks[2]!.id, "triassic");
    stats = getMapExplorationStats(
      "triassic",
      new Set(),
      new Set(meta.visitedLandmarkIds),
      new Set(meta.completedActivityIds),
    );
    expect(stats.landmarksVisited).toBe(3);
    expect(stats.activitiesDone).toBe(1);
  });
});

describe("visual distinction, progress bars, and optional activities UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
  });

  it("visually distinguishes undiscovered creatures from discovered creatures and updates percentages", () => {
    const triassic = getPrehistoricMapById("triassic");
    render(
      <PrehistoricMapDetail
        map={triassic}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
        onOpenJournal={vi.fn()}
      />,
    );

    // Before discovery: hidden silhouette labels & 0%
    expect(screen.getAllByText("Undiscovered creature")).toHaveLength(3);
    expect(screen.getAllByText("Hidden")).toHaveLength(3);
    expect(screen.getByText(/0 of 3 creatures · 0% complete/i)).toBeInTheDocument();

    // Discover Coelophysis via map pin
    fireEvent.click(screen.getByRole("button", { name: "Discover Coelophysis" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /close/i }));

    // After discovery: Coelophysis is revealed while the other 2 remain hidden
    expect(screen.getByText(/1 of 3 creatures · 33% complete/i)).toBeInTheDocument();
    expect(screen.getAllByText("Undiscovered creature")).toHaveLength(2);
    expect(screen.getAllByText("Hidden")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Revisit Coelophysis (discovered)" }),
    ).toBeInTheDocument();
  });

  it("handles optional clue activities with friendly retries and persists completion", () => {
    const oceans = getPrehistoricMapById("oceans");
    const { unmount } = render(
      <PrehistoricMapDetail
        map={oceans}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
      />,
    );

    // Wrong guess shows encouraging retry copy without locking out
    fireEvent.click(screen.getByRole("button", { name: /true — they were sea dinosaurs/i }));
    expect(screen.getByText(/good guess! try another option/i)).toBeInTheDocument();

    // Correct guess explains the science and completes the optional activity
    fireEvent.click(screen.getByRole("button", { name: /false — they were marine reptiles/i }));
    expect(
      screen.getByText(/breathed air and lived in ancient seas, but they were not dinosaurs/i),
    ).toBeInTheDocument();
    expect(screen.getByText("1 of 2 completed")).toBeInTheDocument();

    // Remount and confirm saved progress persists
    unmount();
    render(
      <PrehistoricMapDetail
        map={oceans}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
      />,
    );
    expect(screen.getByText("1 of 2 completed")).toBeInTheDocument();
  });

  it("shows overall and per-map completion indicators in the map gallery", () => {
    recordCreatureDiscovery("coelophysis");
    recordCreatureDiscovery("plateosaurus");
    recordCreatureDiscovery("herrerasaurus");

    render(
      <PrehistoricMapGallery
        onSelectMap={vi.fn()}
        onReturnToValley={vi.fn()}
        onOpenJournal={vi.fn()}
      />,
    );

    expect(screen.getByText(/3 of 17 creatures · 18%/i)).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 maps complete/i)).toBeInTheDocument();
    expect(screen.getByText("3 of 3 discovered")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });
});

describe("CollectionJournal integrated with existing dinosaur collection", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
  });

  it("lets students revisit discovered creatures, filter statuses, jump to undiscovered maps, and inspect existing companions", () => {
    recordCreatureDiscovery("velociraptor");
    const onSelectMap = vi.fn();
    const onReturnToValley = vi.fn();

    render(
      <CollectionJournal
        collectibles={[
          {
            id: "sproutling",
            kind: "species",
            name: "Sproutling",
            description: "Gentle leaf-crested triceratops.",
            cost_energy: 0,
          },
          {
            id: "emberwing",
            kind: "species",
            name: "Emberwing",
            description: "Soaring pterosaur companion.",
            cost_energy: 60,
          },
        ]}
        ownedIds={new Set(["sproutling"])}
        userDinos={[
          { id: "d1", species_id: "sproutling", nickname: "Sprout", xp: 100, skin_id: null },
        ]}
        activeDinoId="d1"
        onSelectMap={onSelectMap}
        onOpenGallery={vi.fn()}
        onReturnToValley={onReturnToValley}
      />,
    );

    // Filter to discovered and revisit Velociraptor's facts
    fireEvent.click(screen.getByRole("button", { name: "Discovered (1)" }));
    expect(screen.getByRole("heading", { name: "Velociraptor" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /velociraptor/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/quill knobs/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /close/i }));

    // Filter to undiscovered and jump straight to its map
    fireEvent.click(screen.getByRole("button", { name: "Undiscovered (16)" }));
    fireEvent.click(screen.getAllByRole("button", { name: /undiscovered creature/i })[0]!);
    expect(onSelectMap).toHaveBeenCalledWith("triassic");

    // Switch to existing Companions tab (zero duplication)
    fireEvent.click(screen.getByRole("tab", { name: /companions \(1\/2\)/i }));
    expect(screen.getByText(/1 of 2 unlocked · 50%/i)).toBeInTheDocument();
    expect(screen.getByText("Active companion")).toBeInTheDocument();
    expect(screen.getByText(/60 energy in valley/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /manage in dinosaur valley/i }));
    expect(onReturnToValley).toHaveBeenCalledTimes(1);
  });
});
