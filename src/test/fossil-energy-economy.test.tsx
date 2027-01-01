import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnlockConfirmDialog } from "@/components/UnlockConfirmDialog";
import {
  clearDemoStateCache,
  getDemoState,
  resetDemoState,
  runDemoAction,
  saveDemoState,
} from "@/lib/demo-store";

function setEnergyBalance(amount: number) {
  const state = getDemoState();
  const profile = state.profiles[0];
  if (!profile) throw new Error("Missing demo profile");
  profile["energy"] = amount;
  saveDemoState(state);
}

describe("Fossil Energy economy", () => {
  beforeEach(() => {
    vi.useRealTimers();
    resetDemoState();
  });

  it("deducts cost when unlocking a paid item from 250 -> 150 -> 50 -> 0 and blocks negative balances", () => {
    setEnergyBalance(250);

    // Unlock Golden Fossil (cost 100): 250 -> 150
    runDemoAction("unlock_collectible", { p_collectible_id: "skin_golden" });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(150);
    expect(
      getDemoState().dinosaur_inventory.some((i) => i["collectible_id"] === "skin_golden"),
    ).toBe(true);
    expect(
      getDemoState().reward_transactions.find((t) => t["ref"] === "unlock:skin_golden")?.["amount"],
    ).toBe(-100);

    // Unlock Pebblesnout species (cost 90): 150 -> 60
    runDemoAction("unlock_collectible", { p_collectible_id: "pebblesnout" });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(60);
    expect(getDemoState().user_dinosaurs.some((d) => d["species_id"] === "pebblesnout")).toBe(true);

    // Exact balance purchase: set to 150, unlock Tidefin (cost 150) -> 0
    setEnergyBalance(150);
    runDemoAction("unlock_collectible", { p_collectible_id: "tidefin" });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(0);
    expect(getDemoState().user_dinosaurs.some((d) => d["species_id"] === "tidefin")).toBe(true);

    // Set to 50 and try unlocking Glacier Scales? Use Midnight Scales? Add 100-cost check on unowned item
    const state = getDemoState();
    state.collectibles.push({
      id: "test_fossil_hat",
      kind: "skin",
      name: "Test Fossil",
      description: "Temporary test item",
      cost_energy: 100,
      sort: 98,
    });
    state.profiles[0]!["energy"] = 50;
    saveDemoState(state);

    expect(() =>
      runDemoAction("unlock_collectible", { p_collectible_id: "test_fossil_hat" }),
    ).toThrow("Not enough Fossil Energy");
    expect(getDemoState().profiles[0]?.["energy"]).toBe(50);
    expect(
      getDemoState().dinosaur_inventory.some((i) => i["collectible_id"] === "test_fossil_hat"),
    ).toBe(false);
  });

  it("prevents duplicate charges when unlocking the same item twice", () => {
    setEnergyBalance(250);
    runDemoAction("unlock_collectible", { p_collectible_id: "skin_golden" });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(150);

    expect(() => runDemoAction("unlock_collectible", { p_collectible_id: "skin_golden" })).toThrow(
      "You already own this",
    );
    expect(getDemoState().profiles[0]?.["energy"]).toBe(150);
    expect(
      getDemoState().reward_transactions.filter((t) => t["ref"] === "unlock:skin_golden"),
    ).toHaveLength(1);
  });

  it("rejects corrupted negative collectible costs so unlocking can never award energy", () => {
    const state = getDemoState();
    state.collectibles.push({
      id: "bad_negative",
      kind: "skin",
      name: "Corrupted Skin",
      description: "Test negative cost",
      cost_energy: -50,
      sort: 99,
    });
    state.profiles[0]!["energy"] = 100;
    saveDemoState(state);

    expect(() => runDemoAction("unlock_collectible", { p_collectible_id: "bad_negative" })).toThrow(
      "Invalid Fossil Energy cost",
    );
    expect(getDemoState().profiles[0]?.["energy"]).toBe(100);
    expect(
      getDemoState().dinosaur_inventory.some((i) => i["collectible_id"] === "bad_negative"),
    ).toBe(false);
  });

  it("keeps selecting already-unlocked dinosaurs and equipping owned skins free", () => {
    setEnergyBalance(150);
    runDemoAction("unlock_collectible", { p_collectible_id: "pebblesnout" });
    runDemoAction("unlock_collectible", { p_collectible_id: "skin_midnight" });
    const afterUnlocks = getDemoState().profiles[0]?.["energy"];
    expect(afterUnlocks).toBe(20); // 150 - 90 - 40

    const pebbleDino = getDemoState().user_dinosaurs.find(
      (d) => d["species_id"] === "pebblesnout",
    )!;
    runDemoAction("set_active_dinosaur", { p_dinosaur_id: pebbleDino["id"] });
    runDemoAction("equip_skin", { p_dinosaur_id: pebbleDino["id"], p_skin_id: "skin_midnight" });
    runDemoAction("equip_skin", { p_dinosaur_id: pebbleDino["id"], p_skin_id: null });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(20);
  });

  it("persists balance and unlocked items across reloading from sessionStorage", () => {
    setEnergyBalance(250);
    runDemoAction("unlock_collectible", { p_collectible_id: "skin_golden" });
    clearDemoStateCache();

    const reloaded = getDemoState();
    expect(reloaded.profiles[0]?.["energy"]).toBe(150);
    expect(reloaded.dinosaur_inventory.some((i) => i["collectible_id"] === "skin_golden")).toBe(
      true,
    );
  });

  it("continues awarding Fossil Energy for legitimate quiz completion only once per chapter", () => {
    setEnergyBalance(100);
    const res = runDemoAction("submit_quiz", {
      p_book_id: 11,
      p_chapter_key: "ch-test-econ",
      p_chapter_title: "Chapter 1",
      p_score: 3,
      p_total: 3,
    }) as { passed: boolean; energy: number };
    expect(res.passed).toBe(true);
    expect(res.energy).toBe(9); // +3 participation + 6 mastery
    expect(getDemoState().profiles[0]?.["energy"]).toBe(109);

    const dup = runDemoAction("submit_quiz", {
      p_book_id: 11,
      p_chapter_key: "ch-test-econ",
      p_chapter_title: "Chapter 1",
      p_score: 3,
      p_total: 3,
    }) as { energy: number };
    expect(dup.energy).toBe(0);
    expect(getDemoState().profiles[0]?.["energy"]).toBe(109);
  });
});

describe("UnlockConfirmDialog", () => {
  it("shows cost, balance, remaining balance, and allows canceling without spending", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <UnlockConfirmDialog
        item={{ id: "skin_golden", name: "Golden Fossil", kind: "skin", costEnergy: 100 }}
        balance={250}
        pending={false}
        onCancel={onCancel}
        onConfirm={onConfirm}
        onGoRead={vi.fn()}
      />,
    );

    expect(screen.getByText("Unlock Golden Fossil?")).toBeInTheDocument();
    expect(screen.getByText("100 Fossil Energy")).toBeInTheDocument();
    expect(screen.getByText("250 Fossil Energy")).toBeInTheDocument();
    expect(screen.getByText("150 Fossil Energy")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables Unlock while transaction is in flight to block rapid double clicks", () => {
    const onConfirm = vi.fn();
    render(
      <UnlockConfirmDialog
        item={{ id: "emberwing", name: "Emberwing", kind: "species", costEnergy: 60 }}
        balance={120}
        pending={true}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        onGoRead={vi.fn()}
      />,
    );

    const btn = screen.getByRole("button", { name: "Unlocking…" });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("blocks purchase on insufficient energy, shows shortage, and exposes Go Read button", () => {
    const onGoRead = vi.fn();
    render(
      <UnlockConfirmDialog
        item={{ id: "skin_golden", name: "Golden Fossil", kind: "skin", costEnergy: 100 }}
        balance={50}
        pending={false}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
        onGoRead={onGoRead}
      />,
    );

    expect(screen.queryByRole("button", { name: "Unlock" })).not.toBeInTheDocument();
    expect(
      screen.getByText("You need 50 more Fossil Energy. Keep reading to earn more!"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Go Read" }));
    expect(onGoRead).toHaveBeenCalledTimes(1);
  });
});
