import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_MODE } from "@/lib/demo-mode";
import {
  createDemoState,
  demoClient,
  getDemoState,
  resetDemoState,
  runDemoAction,
  saveDemoState,
} from "@/lib/demo-store";

beforeEach(() => {
  vi.useRealTimers();
  resetDemoState();
});
describe("Temporary demo account", () => {
  it("opens with an onboarded profile and populated account data", () => {
    const state = createDemoState();
    expect(DEMO_MODE).toBe(true);
    expect(state.profiles[0]?.["onboarded"]).toBe(true);
    expect(state.profiles[0]?.["eggs"]).toBe(185);
    expect(state.profiles[0]?.["energy"]).toBe(120);
    for (const key of [
      "user_books",
      "reading_progress",
      "reading_sessions",
      "user_dinosaurs",
      "user_achievements",
    ] as const)
      expect(state[key].length).toBeGreaterThan(0);
  });
  it("converts eggs and persists changes across a new store load", () => {
    expect(runDemoAction("convert_eggs", { p_eggs: 10 })).toEqual({ energy_gained: 30 });
    expect(getDemoState().profiles[0]?.["eggs"]).toBe(175);
    expect(getDemoState().profiles[0]?.["energy"]).toBe(150);
    const saved = sessionStorage.getItem("bibliosaurus-demo-v1");
    resetDemoState();
    if (!saved) throw new Error("Demo changes were not persisted");
    sessionStorage.setItem("bibliosaurus-demo-v1", saved);
    expect(getDemoState().profiles[0]?.["eggs"]).toBe(175);
  });
  it("rejects overspending without changing balances", () => {
    expect(() => runDemoAction("convert_eggs", { p_eggs: 186 })).toThrow("Not enough Dino Eggs");
    expect(getDemoState().profiles[0]?.["eggs"]).toBe(185);
  });
  it("feeds and unlocks an owned dinosaur locally", () => {
    runDemoAction("feed_dinosaur", { p_energy: 5 });
    expect(getDemoState().user_dinosaurs[0]?.["xp"]).toBe(190);
    runDemoAction("unlock_collectible", { p_collectible_id: "pebblesnout" });
    expect(getDemoState().profiles[0]?.["energy"]).toBe(25);
    expect(getDemoState().user_dinosaurs.some((d) => d["species_id"] === "pebblesnout")).toBe(true);
  });
  it("saves profile and bookmark edits without real account access", async () => {
    await demoClient
      .from("profiles")
      .update({ display_name: "FernReader" })
      .eq("id", "demo-reader");
    await demoClient.from("bookmarks").insert({ book_id: 120, page: 3, title: "Treasure Island" });
    expect(getDemoState().profiles[0]?.["display_name"]).toBe("FernReader");
    expect(getDemoState().bookmarks.some((b) => b["book_id"] === 120)).toBe(true);
  });
  it("keeps verified reading requirements and awards a session only once", () => {
    vi.useFakeTimers();
    const sid = runDemoAction("start_reading_session", { p_book_id: 11, p_genre: "Fantasy" });
    vi.advanceTimersByTime(120000);
    expect(
      runDemoAction("finish_reading_session", {
        p_session_id: sid,
        p_active_seconds: 120,
        p_pages_read: 2,
      }),
    ).toMatchObject({ verified: true, eggs: 3 });
    expect(
      runDemoAction("finish_reading_session", {
        p_session_id: sid,
        p_active_seconds: 120,
        p_pages_read: 2,
      }),
    ).toMatchObject({ eggs: 0 });
  });
  it("marks a qualifying book completed and pays only once", () => {
    const state = getDemoState();
    const progress = state.reading_progress.find((p) => p["book_id"] === 11);
    if (!progress) throw new Error("Missing sample progress");
    progress["percent"] = 100;
    saveDemoState(state);
    expect(runDemoAction("complete_book", { p_book_id: 11 })).toMatchObject({ ok: true, eggs: 50 });
    expect(runDemoAction("complete_book", { p_book_id: 11 })).toMatchObject({ ok: true, eggs: 0 });
  });
});
