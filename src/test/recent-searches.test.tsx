import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecentSearchesDropdown } from "@/components/RecentSearchesDropdown";
import {
  clearRecentSearches,
  getRecentSearches,
  MAX_RECENT_SEARCHES,
  mergeRecentSearch,
  removeRecentSearch,
  saveRecentSearch,
} from "@/lib/recent-searches";

describe("recent searches storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("saves intentional searches newest-first and persists them in localStorage", () => {
    saveRecentSearch("Agatha");
    saveRecentSearch("Dinosaurs");
    expect(getRecentSearches()).toEqual(["Dinosaurs", "Agatha"]);
  });

  it("prevents case-insensitive duplicates and moves repeated searches to the top", () => {
    saveRecentSearch("Agatha");
    saveRecentSearch("Dinosaurs");
    saveRecentSearch("agatha");
    expect(getRecentSearches()).toEqual(["agatha", "Dinosaurs"]);
  });

  it("trims whitespace and ignores empty or whitespace-only searches", () => {
    expect(saveRecentSearch("")).toEqual([]);
    expect(saveRecentSearch("   \t\n  ")).toEqual([]);
    saveRecentSearch("  Agatha Christie  ");
    expect(getRecentSearches()).toEqual(["Agatha Christie"]);
  });

  it("keeps only the five most recent unique searches", () => {
    ["One", "Two", "Three", "Four", "Five", "Six"].forEach((term) => saveRecentSearch(term));
    const result = getRecentSearches();
    expect(result).toHaveLength(MAX_RECENT_SEARCHES);
    expect(result).toEqual(["Six", "Five", "Four", "Three", "Two"]);
  });

  it("supports Spanish accented terms and Chinese characters", () => {
    saveRecentSearch("El Principito");
    saveRecentSearch("Cañón del colorado");
    saveRecentSearch("西游记");
    saveRecentSearch("龙");
    saveRecentSearch("cañón del colorado");
    expect(getRecentSearches()).toEqual(["cañón del colorado", "龙", "西游记", "El Principito"]);
  });

  it("removes individual entries and clears all history", () => {
    saveRecentSearch("Agatha");
    saveRecentSearch("Dinosaurs");
    saveRecentSearch("Mystery");

    expect(removeRecentSearch("dinosaurs")).toEqual(["Mystery", "Agatha"]);
    expect(getRecentSearches()).toEqual(["Mystery", "Agatha"]);

    expect(clearRecentSearches()).toEqual([]);
    expect(getRecentSearches()).toEqual([]);
  });

  it("isolates search history per user account scope", () => {
    saveRecentSearch("Agatha", "acct-alice");
    saveRecentSearch("Dinosaurs", "acct-bob");

    expect(getRecentSearches("acct-alice")).toEqual(["Agatha"]);
    expect(getRecentSearches("acct-bob")).toEqual(["Dinosaurs"]);

    clearRecentSearches("acct-alice");
    expect(getRecentSearches("acct-alice")).toEqual([]);
    expect(getRecentSearches("acct-bob")).toEqual(["Dinosaurs"]);
  });

  it("does not crash when localStorage throws", () => {
    const getSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    try {
      expect(getRecentSearches()).toEqual([]);
      expect(saveRecentSearch("Agatha")).toEqual(["Agatha"]);
      expect(mergeRecentSearch(["One"], "Two")).toEqual(["Two", "One"]);
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });
});

describe("RecentSearchesDropdown", () => {
  it("renders nothing when there is no search history", () => {
    const { container } = render(
      <RecentSearchesDropdown
        id="recent-test"
        searches={[]}
        activeIndex={-1}
        onActiveIndexChange={vi.fn()}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        onClearAll={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("executes a selected search and keeps delete/clear actions isolated", () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    const onClearAll = vi.fn();
    const onActiveIndexChange = vi.fn();

    render(
      <RecentSearchesDropdown
        id="recent-test"
        searches={["Agatha", "Dinosaurs", "西游记"]}
        activeIndex={1}
        onActiveIndexChange={onActiveIndexChange}
        onSelect={onSelect}
        onRemove={onRemove}
        onClearAll={onClearAll}
      />,
    );

    expect(screen.getByText("Recent Searches")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear All" })).toBeInTheDocument();

    const options = screen.getAllByRole("option");
    expect(options[1]).toHaveAttribute("aria-selected", "true");

    // Clicking X deletes without executing the search
    fireEvent.click(screen.getByRole("button", { name: 'Remove "Agatha" from recent searches' }));
    expect(onRemove).toHaveBeenCalledWith("Agatha");
    expect(onSelect).not.toHaveBeenCalled();

    // Clicking the search text executes that search
    fireEvent.click(screen.getByRole("button", { name: "西游记" }));
    expect(onSelect).toHaveBeenCalledWith("西游记");

    // Clicking Clear All invokes clear without selecting
    fireEvent.click(screen.getByRole("button", { name: "Clear All" }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
