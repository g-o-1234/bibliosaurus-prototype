import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  PrehistoricMapDetail,
  PrehistoricMapGallery,
  PrehistoricWorldStrip,
} from "@/components/PrehistoricMapExplorer";
import {
  CLASSIC_VALLEY_MAP,
  PREHISTORIC_MAPS,
  getPrehistoricMapById,
  isPrehistoricMapId,
} from "@/lib/prehistoric-maps";

describe("prehistoric maps catalog & mobile optimization", () => {
  it("defines the five required prehistoric maps with unique visual identities and rich environment guides", () => {
    expect(PREHISTORIC_MAPS.map((m) => m.name)).toEqual([
      "Triassic Period",
      "Jurassic Period",
      "Cretaceous Period",
      "Prehistoric Oceans",
      "Prehistoric Skies",
    ]);

    const surfaces = new Set(PREHISTORIC_MAPS.map((m) => m.theme.surface));
    const accents = new Set(PREHISTORIC_MAPS.map((m) => m.theme.accent));
    const covers = new Set(PREHISTORIC_MAPS.map((m) => m.coverImage));

    expect(surfaces.size).toBe(5);
    expect(accents.size).toBe(5);
    expect(covers.size).toBe(5);

    for (const map of PREHISTORIC_MAPS) {
      expect(map.shortDescription.length).toBeGreaterThan(20);
      expect(map.landmarks).toHaveLength(5);
      expect(map.environment.vegetation.length).toBeGreaterThan(10);
      expect(map.environment.terrain.length).toBeGreaterThan(10);
      expect(map.environment.waterOrSky.length).toBeGreaterThan(10);
      expect(map.environment.geology.length).toBeGreaterThan(10);
      expect(isPrehistoricMapId(map.id)).toBe(true);
    }

    const oceans = getPrehistoricMapById("oceans");
    expect(oceans.landmarks.some((l) => /plesiosaur/i.test(l.title))).toBe(true);
    expect(oceans.landmarks.some((l) => /ichthyosaur/i.test(l.title))).toBe(true);

    const skies = getPrehistoricMapById("skies");
    expect(skies.landmarks.some((l) => /pterosaur/i.test(l.title))).toBe(true);

    expect(CLASSIC_VALLEY_MAP.id).toBe("valley");
    expect(isPrehistoricMapId("valley")).toBe(true);
    expect(isPrehistoricMapId("ice-age")).toBe(false);
  });

  it("keeps optimized WebP assets lightweight for mobile performance", () => {
    const optDir = path.resolve(process.cwd(), "src/assets/maps-opt");
    for (const id of ["triassic", "jurassic", "cretaceous", "oceans", "skies"]) {
      const lgPath = path.join(optDir, `${id}-lg.webp`);
      const smPath = path.join(optDir, `${id}-sm.webp`);
      expect(fs.existsSync(lgPath)).toBe(true);
      expect(fs.existsSync(smPath)).toBe(true);
      expect(fs.statSync(lgPath).size).toBeLessThan(230 * 1024);
      expect(fs.statSync(smPath).size).toBeLessThan(75 * 1024);
    }
  });
});

describe("PrehistoricMapExplorer components", () => {
  it("navigates from the Dinosaur World strip to the gallery or a specific map", () => {
    const onOpenGallery = vi.fn();
    const onSelectMap = vi.fn();

    render(<PrehistoricWorldStrip onOpenGallery={onOpenGallery} onSelectMap={onSelectMap} />);

    fireEvent.click(screen.getByRole("button", { name: /browse all maps/i }));
    expect(onOpenGallery).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /jurassic period/i }));
    expect(onSelectMap).toHaveBeenCalledWith("jurassic");
  });

  it("renders all five prehistoric maps plus the classic valley in the selection screen", () => {
    const onSelectMap = vi.fn();
    const onReturnToValley = vi.fn();

    render(<PrehistoricMapGallery onSelectMap={onSelectMap} onReturnToValley={onReturnToValley} />);

    for (const map of PREHISTORIC_MAPS) {
      expect(screen.getByRole("heading", { name: map.name })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: "Dinosaur Valley" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /open prehistoric skies map/i }));
    expect(onSelectMap).toHaveBeenCalledWith("skies");

    fireEvent.click(screen.getByRole("button", { name: /open home/i }));
    expect(onReturnToValley).toHaveBeenCalledTimes(1);
  });

  it("supports inspecting landmarks, environmental guide, zoom, motion pause, and keyboard switching", () => {
    const onSelectMap = vi.fn();
    const onOpenGallery = vi.fn();
    const onReturnToValley = vi.fn();
    const triassic = getPrehistoricMapById("triassic");

    render(
      <PrehistoricMapDetail
        map={triassic}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        dinoNickname="Sprout"
        onSelectMap={onSelectMap}
        onOpenGallery={onOpenGallery}
        onReturnToValley={onReturnToValley}
      />,
    );

    expect(screen.getByRole("heading", { name: "Triassic Period" })).toBeInTheDocument();
    expect(screen.getByText(/Sprout is visiting Triassic Period/i)).toBeInTheDocument();
    expect(screen.getByText("Vegetation")).toBeInTheDocument();
    expect(screen.getByText("Terrain")).toBeInTheDocument();
    expect(screen.getByText("Geology")).toBeInTheDocument();

    // Switch to landmarks layer and click landmark pin on the map
    fireEvent.click(screen.getByRole("button", { name: /landmarks \(5\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /inspect landmark: cinder cones/i }));
    expect(screen.getByRole("heading", { name: "Cinder Cones" })).toBeInTheDocument();

    // Keyboard navigation moves to the next hotspot
    const tablist = screen.getByRole("tablist", { name: /map landmarks/i });
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Horsetail Oasis" })).toBeInTheDocument();

    // Zoom and pause motion toggles work
    fireEvent.click(screen.getByRole("button", { name: /zoom to hotspot/i }));
    expect(screen.getByRole("button", { name: /reset view/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: /pause motion/i }));
    expect(screen.getByRole("button", { name: /play motion/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Next map button switches to Jurassic Period
    fireEvent.click(screen.getByRole("button", { name: /next map: jurassic period/i }));
    expect(onSelectMap).toHaveBeenCalledWith("jurassic");

    // Current map highlighted in bottom strip
    expect(screen.getByRole("button", { name: "Triassic Period" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // Return buttons work
    fireEvent.click(screen.getByRole("button", { name: /all maps/i }));
    expect(onOpenGallery).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByRole("button", { name: /dinosaur valley/i })[0]!);
    expect(onReturnToValley).toHaveBeenCalledTimes(1);
  });
});
