import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRecordedHistoryPaths,
  executeBackNavigation,
  FALLBACK_BACK_PATH,
  getBackLabelForPath,
  getHistoryIndex,
  getRecordedHistoryPath,
  isSafeInAppBackPath,
  recordHistoryPath,
  resolveBackTarget,
} from "@/lib/back-navigation";

describe("back navigation helpers", () => {
  beforeEach(() => {
    clearRecordedHistoryPaths();
    window.history.replaceState({ __TSR_index: 0 }, "", "/explore");
  });

  it("maps routes to friendly back labels", () => {
    expect(getBackLabelForPath("/explore")).toBe("Explore Library");
    expect(getBackLabelForPath("/shelf")).toBe("My Library");
    expect(getBackLabelForPath("/dashboard")).toBe("Dashboard");
    expect(getBackLabelForPath("/book/11")).toBe("Book details");
    expect(getBackLabelForPath("/read/11")).toBe("Reader");
    expect(getBackLabelForPath("/world")).toBe("Dinosaur World");
    expect(getBackLabelForPath("/unknown")).toBe("Back");
    expect(getBackLabelForPath(undefined)).toBe("Back");
  });

  it("excludes auth and onboarding routes from safe back destinations", () => {
    expect(isSafeInAppBackPath("/explore")).toBe(true);
    expect(isSafeInAppBackPath("/shelf")).toBe(true);
    expect(isSafeInAppBackPath("/book/1342")).toBe(true);
    expect(isSafeInAppBackPath("/auth")).toBe(false);
    expect(isSafeInAppBackPath("/child-login")).toBe(false);
    expect(isSafeInAppBackPath("/reset-password")).toBe(false);
    expect(isSafeInAppBackPath("/welcome")).toBe(false);
    expect(isSafeInAppBackPath("")).toBe(false);
    expect(isSafeInAppBackPath(null)).toBe(false);
  });

  it("reads TanStack Router history indices safely", () => {
    expect(getHistoryIndex({ __TSR_index: 3 })).toBe(3);
    expect(getHistoryIndex({ __TSR_index: 0 })).toBe(0);
    expect(getHistoryIndex({ __TSR_index: -1 })).toBe(0);
    expect(getHistoryIndex({})).toBe(0);
    expect(getHistoryIndex(null)).toBe(0);
  });

  it("falls back to Explore Library when opening a book directly with no history", () => {
    const target = resolveBackTarget({ historyIndex: 0, canGoBack: false });
    expect(target).toEqual({
      shouldGoBack: false,
      fallbackPath: FALLBACK_BACK_PATH,
      label: "Explore Library",
    });

    const back = vi.fn();
    const navigate = vi.fn();
    window.history.replaceState({ __TSR_index: 0 }, "", "/book/11");
    executeBackNavigation({ history: { canGoBack: () => false, back }, navigate });

    expect(back).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith({ to: "/explore" });
  });

  it("falls back to Explore Library instead of returning to an auth route", () => {
    recordHistoryPath(0, "/auth");
    recordHistoryPath(1, "/book/11");
    window.history.replaceState({ __TSR_index: 1 }, "", "/book/11");

    const back = vi.fn();
    const navigate = vi.fn();
    const target = executeBackNavigation({ history: { canGoBack: () => true, back }, navigate });

    expect(target.shouldGoBack).toBe(false);
    expect(target.label).toBe("Explore Library");
    expect(back).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith({ to: "/explore" });
  });

  it("pops native router history for multi-level Explore -> Book A -> Book B -> Reader flows", () => {
    recordHistoryPath(0, "/explore?q=alice&topic=Adventure");
    recordHistoryPath(1, "/book/11");
    recordHistoryPath(2, "/book/12");
    recordHistoryPath(3, "/read/12");

    expect(getRecordedHistoryPath(0)).toBe("/explore");

    const back = vi.fn();
    const navigate = vi.fn();

    // Reader -> Book B
    window.history.replaceState({ __TSR_index: 3 }, "", "/read/12");
    let target = executeBackNavigation({ history: { canGoBack: () => true, back }, navigate });
    expect(target.shouldGoBack).toBe(true);
    expect(target.label).toBe("Book details");

    // Book B -> Book A
    window.history.replaceState({ __TSR_index: 2 }, "", "/book/12");
    target = executeBackNavigation({ history: { canGoBack: () => true, back }, navigate });
    expect(target.shouldGoBack).toBe(true);
    expect(target.label).toBe("Book details");

    // Book A -> Explore Library
    window.history.replaceState({ __TSR_index: 1 }, "", "/book/11");
    target = executeBackNavigation({ history: { canGoBack: () => true, back }, navigate });
    expect(target.shouldGoBack).toBe(true);
    expect(target.label).toBe("Explore Library");

    expect(back).toHaveBeenCalledTimes(3);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("returns My Library label when entering a book from /shelf", () => {
    recordHistoryPath(0, "/shelf");
    recordHistoryPath(1, "/book/84");
    window.history.replaceState({ __TSR_index: 1 }, "", "/book/84");

    const back = vi.fn();
    const navigate = vi.fn();
    const target = executeBackNavigation({ history: { canGoBack: () => true, back }, navigate });

    expect(target.shouldGoBack).toBe(true);
    expect(target.label).toBe("My Library");
    expect(back).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("still pops history cleanly with a generic Back label when prior path is unrecorded", () => {
    window.history.replaceState({ __TSR_index: 2 }, "", "/book/11");
    const target = resolveBackTarget({ historyIndex: 2, canGoBack: true });
    expect(target).toEqual({
      shouldGoBack: true,
      fallbackPath: FALLBACK_BACK_PATH,
      label: "Back",
    });
  });

  it("preserves recorded history paths across module hydration via sessionStorage", () => {
    recordHistoryPath(0, "/explore");
    recordHistoryPath(1, "/book/11");
    const raw = window.sessionStorage.getItem("bibliosaurus:history-paths:v1");
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toEqual({ "0": "/explore", "1": "/book/11" });
  });
});
