import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CollectionJournal } from "@/components/CollectionJournal";
import {
  PrehistoricMapDetail,
  PrehistoricMapGallery,
  PrehistoricWorldStrip,
} from "@/components/PrehistoricMapExplorer";
import { _resetAccountSwitcherMemoryForTests } from "@/lib/account-switcher";
import { clearDemoStateCache, getDemoState, resetDemoState, runDemoAction } from "@/lib/demo-store";
import { getCreaturesForMap } from "@/lib/prehistoric-creatures";
import { recordCreatureDiscovery } from "@/lib/prehistoric-exploration";
import { getPrehistoricMapById, PREHISTORIC_MAPS } from "@/lib/prehistoric-maps";
import {
  computeTotalEnergyMilestone,
  evaluateExplorationBadges,
  evaluateMapUnlock,
} from "@/lib/prehistoric-progression";

describe("prehistoric map unlock calculation & Fossil Energy milestones", () => {
  it("keeps Dinosaur Valley and Triassic open for brand-new readers and locks the remaining 4 maps", () => {
    const emptyCtx = {
      earnedAchievementIds: new Set<string>(),
      energyMilestoneTotal: 0,
      previouslyUnlockedIds: new Set<string>(),
    };

    expect(evaluateMapUnlock("valley", emptyCtx).unlocked).toBe(true);
    expect(evaluateMapUnlock("triassic", emptyCtx).unlocked).toBe(true);
    expect(evaluateMapUnlock("jurassic", emptyCtx).unlocked).toBe(false);
    expect(evaluateMapUnlock("cretaceous", emptyCtx).unlocked).toBe(false);
    expect(evaluateMapUnlock("oceans", emptyCtx).unlocked).toBe(false);
    expect(evaluateMapUnlock("skies", emptyCtx).unlocked).toBe(false);
  });

  it("matches the StarReader demo profile cleanly (4 unlocked, Prehistoric Skies locked at 80%)", () => {
    const starCtx = {
      earnedAchievementIds: new Set(["first_session", "first_book", "genres_3"]),
      energyMilestoneTotal: 120,
      previouslyUnlockedIds: new Set<string>(),
    };

    expect(evaluateMapUnlock("triassic", starCtx).unlocked).toBe(true);
    expect(evaluateMapUnlock("jurassic", starCtx).unlocked).toBe(true);
    expect(evaluateMapUnlock("cretaceous", starCtx).unlocked).toBe(true);
    expect(evaluateMapUnlock("oceans", starCtx).unlocked).toBe(true);

    const skies = evaluateMapUnlock("skies", starCtx);
    expect(skies.unlocked).toBe(false);
    expect(skies.energyCurrent).toBe(120);
    expect(skies.energyRequired).toBe(150);
    expect(skies.energyPercent).toBe(80);
    expect(skies.achievementName).toBe("Bookworm Bronto");
  });

  it("unlocks via EITHER reading achievement OR Fossil Energy milestone without losing progress on spend", () => {
    // Unlock via achievement alone (0 energy)
    expect(
      evaluateMapUnlock("cretaceous", {
        earnedAchievementIds: new Set(["first_book"]),
        energyMilestoneTotal: 0,
        previouslyUnlockedIds: new Set(),
      }).unlocked,
    ).toBe(true);

    // Unlock via Fossil Energy milestone alone (no achievements)
    expect(
      evaluateMapUnlock("cretaceous", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 60,
        previouslyUnlockedIds: new Set(),
      }).unlocked,
    ).toBe(true);

    // Non-regressing milestone: even if current energy is 10 after feeding, earned history preserves 95
    expect(
      computeTotalEnergyMilestone(10, [
        { currency: "energy", amount: 60 },
        { currency: "energy", amount: -50 },
        { currency: "energy", amount: 35 },
      ]),
    ).toBe(95);

    // Previously unlocked maps stay open even if criteria dip
    expect(
      evaluateMapUnlock("skies", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 10,
        previouslyUnlockedIds: new Set(["skies"]),
      }).unlocked,
    ).toBe(true);
  });

  it("evaluates optional map completion and scientific creature group badges accurately", () => {
    const discovered = new Set([
      "coelophysis",
      "plateosaurus",
      "herrerasaurus",
      "mosasaurus",
      "plesiosaurus",
      "ichthyosaurus",
    ]);
    const badges = evaluateExplorationBadges(discovered);
    const triassicBadge = badges.find((b) => b.id === "badge-triassic-explorer")!;
    const oceanBadge = badges.find((b) => b.id === "badge-oceans-explorer")!;
    const notDinoBadge = badges.find((b) => b.id === "badge-not-a-dino-expert")!;
    const jurassicBadge = badges.find((b) => b.id === "badge-jurassic-explorer")!;

    expect(triassicBadge.earned).toBe(true);
    expect(oceanBadge.earned).toBe(true);
    expect(notDinoBadge.earned).toBe(true);
    expect(jurassicBadge.earned).toBe(false);
    expect(jurassicBadge.progress).toBe(0);
  });
});

describe("idempotent claim_map_reward integration with existing demo-store ledger", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
    resetDemoState();
  });

  it("never awards Fossil Energy for creature discovery while preserving activity and badge rewards once per item", () => {
    const before = getDemoState();
    const startEnergy = Number(before.profiles[0]!["energy"]);
    const startEggs = Number(before.profiles[0]!["eggs"]);
    const startDinoCount = before.user_dinosaurs.length;

    const r1 = runDemoAction("claim_map_reward", {
      p_kind: "creature",
      p_ref_id: "stegosaurus",
      p_label: "Discovered Stegosaurus (Jurassic Period)",
    }) as { awarded: boolean; amount: number; currency: string };
    expect(r1).toMatchObject({ awarded: false, currency: "energy", amount: 0 });
    expect(Number(getDemoState().profiles[0]!["energy"])).toBe(startEnergy);
    expect(
      getDemoState().reward_transactions.some((t) => t["ref"] === "map-discovery:stegosaurus"),
    ).toBe(false);

    // Duplicate claim also awards nothing
    const rDup = runDemoAction("claim_map_reward", {
      p_kind: "creature",
      p_ref_id: "stegosaurus",
      p_label: "Discovered Stegosaurus (Jurassic Period)",
    }) as { awarded: boolean; amount: number };
    expect(rDup).toMatchObject({ awarded: false, amount: 0 });
    expect(Number(getDemoState().profiles[0]!["energy"])).toBe(startEnergy);

    const rAct = runDemoAction("claim_map_reward", {
      p_kind: "activity",
      p_ref_id: "triassic-clue-hollow-bones",
      p_label: "Discovery activity: Fossil Clue",
    }) as { awarded: boolean; amount: number; currency: string };
    expect(rAct).toMatchObject({ awarded: true, currency: "energy", amount: 5 });

    const rBadge = runDemoAction("claim_map_reward", {
      p_kind: "badge",
      p_ref_id: "badge-triassic-explorer",
      p_label: "Explorer badge: Triassic Trailblazer",
    }) as { awarded: boolean; amount: number; currency: string };
    expect(rBadge).toMatchObject({ awarded: true, currency: "eggs", amount: 10 });

    const after = getDemoState();
    expect(Number(after.profiles[0]!["energy"])).toBe(startEnergy + 5);
    expect(Number(after.profiles[0]!["eggs"])).toBe(startEggs + 10);
    expect(after.user_dinosaurs.length).toBe(startDinoCount);

    expect(() =>
      runDemoAction("claim_map_reward", {
        p_kind: "creature",
        p_ref_id: "fake-dragon",
        p_label: "Fake",
      }),
    ).toThrow(/unknown prehistoric creature/i);
  });

  it("never increases Fossil Energy when clicking undiscovered, repeated, or rapid pins across multiple maps", () => {
    const startEnergy = Number(getDemoState().profiles[0]!["energy"]);
    const onDiscovered = vi.fn((creature: { id: string; name: string }) => {
      runDemoAction("claim_map_reward", {
        p_kind: "creature",
        p_ref_id: creature.id,
        p_label: `Discovered ${creature.name}`,
      });
    });

    const triassic = getPrehistoricMapById("triassic");
    const { unmount } = render(
      <PrehistoricMapDetail
        map={triassic}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
        onCreatureDiscovered={onDiscovered}
      />,
    );

    // Ensure removed "+3 energy per creature" text is not displayed
    expect(screen.queryByText(/energy per creature/i)).not.toBeInTheDocument();

    // Rapidly click Coelophysis pin 3 times on Triassic map
    const coeloPin = screen.getByRole("button", { name: "Discover Coelophysis" });
    fireEvent.click(coeloPin);
    fireEvent.click(coeloPin);
    fireEvent.click(coeloPin);
    expect(onDiscovered).toHaveBeenCalledTimes(1);
    expect(Number(getDemoState().profiles[0]!["energy"])).toBe(startEnergy);

    // Click already-discovered Coelophysis again -> still 0 cost, 0 reward
    fireEvent.click(coeloPin);
    expect(onDiscovered).toHaveBeenCalledTimes(1);
    expect(Number(getDemoState().profiles[0]!["energy"])).toBe(startEnergy);
    unmount();

    // Switch to a second map (Jurassic) and click Stegosaurus pin
    const jurassic = getPrehistoricMapById("jurassic");
    render(
      <PrehistoricMapDetail
        map={jurassic}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
        onCreatureDiscovered={onDiscovered}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Discover Stegosaurus" }));
    expect(onDiscovered).toHaveBeenCalledTimes(2);
    expect(Number(getDemoState().profiles[0]!["energy"])).toBe(startEnergy);

    // Simulate reload: verify persistence and no delayed discovery reward
    clearDemoStateCache();
    const reloaded = getDemoState();
    expect(Number(reloaded.profiles[0]!["energy"])).toBe(startEnergy);
    expect(
      reloaded.reward_transactions.filter((t) =>
        String(t["ref"] ?? "").startsWith("map-discovery:"),
      ),
    ).toHaveLength(0);
  });
});

describe("locked map previews and optional badges UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
  });

  it("displays locked map preview with unlock instructions and hides creature pins until unlocked", () => {
    const lockedSkies = evaluateMapUnlock("skies", {
      earnedAchievementIds: new Set(),
      energyMilestoneTotal: 120,
      previouslyUnlockedIds: new Set(),
    });
    const mapStatuses = {
      valley: evaluateMapUnlock("valley", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 120,
        previouslyUnlockedIds: new Set(),
      }),
      triassic: evaluateMapUnlock("triassic", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 120,
        previouslyUnlockedIds: new Set(),
      }),
      jurassic: evaluateMapUnlock("jurassic", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 120,
        previouslyUnlockedIds: new Set(),
      }),
      cretaceous: evaluateMapUnlock("cretaceous", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 120,
        previouslyUnlockedIds: new Set(),
      }),
      oceans: evaluateMapUnlock("oceans", {
        earnedAchievementIds: new Set(),
        energyMilestoneTotal: 120,
        previouslyUnlockedIds: new Set(),
      }),
      skies: lockedSkies,
    };

    const { unmount } = render(
      <PrehistoricMapGallery
        onSelectMap={vi.fn()}
        onReturnToValley={vi.fn()}
        mapStatuses={mapStatuses}
        energyMilestoneTotal={120}
      />,
    );

    expect(screen.getByText(/4 of 5 maps unlocked/i)).toBeInTheDocument();
    expect(screen.getByText("Locked preview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /see how to unlock/i })).toBeInTheDocument();
    unmount();

    render(
      <PrehistoricMapDetail
        map={getPrehistoricMapById("skies")}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        unlockStatus={lockedSkies}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /how to unlock prehistoric skies/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Bookworm Bronto")).toBeInTheDocument();
    expect(screen.getByText(/120 of 150 fossil energy/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /discover pteranodon/i })).not.toBeInTheDocument();
  });

  it("renders earned and in-progress explorer badges inside the CollectionJournal Badges tab", () => {
    recordCreatureDiscovery("coelophysis");
    recordCreatureDiscovery("plateosaurus");
    recordCreatureDiscovery("herrerasaurus");

    render(
      <CollectionJournal
        collectibles={[]}
        ownedIds={new Set()}
        userDinos={[]}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /badges \(1\/8\)/i }));
    expect(screen.getByText("Triassic Trailblazer")).toBeInTheDocument();
    expect(screen.getByText(/earned · \+10 eggs/i)).toBeInTheDocument();
    expect(screen.getByText("Beyond the Dinosaurs")).toBeInTheDocument();
  });

  it("shows accurate achievement-or-energy copy on locked strip thumbnails", () => {
    const emptyCtx = {
      earnedAchievementIds: new Set<string>(),
      energyMilestoneTotal: 0,
      previouslyUnlockedIds: new Set<string>(),
    };
    const mapStatuses = {
      valley: evaluateMapUnlock("valley", emptyCtx),
      triassic: evaluateMapUnlock("triassic", emptyCtx),
      jurassic: evaluateMapUnlock("jurassic", emptyCtx),
      cretaceous: evaluateMapUnlock("cretaceous", emptyCtx),
      oceans: evaluateMapUnlock("oceans", emptyCtx),
      skies: evaluateMapUnlock("skies", emptyCtx),
    };

    render(
      <PrehistoricWorldStrip
        onOpenGallery={vi.fn()}
        onSelectMap={vi.fn()}
        mapStatuses={mapStatuses}
      />,
    );

    expect(screen.getByText(/locked · achievement or 150 energy/i)).toBeInTheDocument();
    expect(screen.queryByText(/energy or badge/i)).not.toBeInTheDocument();
  });

  it("keeps creature pins separated from each other and clear of the centered DinoArt zone", () => {
    for (const map of PREHISTORIC_MAPS) {
      const creatures = getCreaturesForMap(map.id);
      for (let i = 0; i < creatures.length; i++) {
        const a = creatures[i]!;
        const inCenterDinoZone = a.mapX >= 38 && a.mapX <= 62 && a.mapY >= 55 && a.mapY <= 98;
        expect(inCenterDinoZone, `${a.name} overlaps centered DinoArt`).toBe(false);

        for (let j = i + 1; j < creatures.length; j++) {
          const b = creatures[j]!;
          const dist = Math.hypot(a.mapX - b.mapX, a.mapY - b.mapY);
          expect(dist, `${a.name} and ${b.name} pins are too close`).toBeGreaterThanOrEqual(16);
        }
      }
    }
  });
});
