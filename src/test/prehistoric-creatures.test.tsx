import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PrehistoricMapDetail, PrehistoricMapGallery } from "@/components/PrehistoricMapExplorer";
import { _resetAccountSwitcherMemoryForTests } from "@/lib/account-switcher";
import {
  PREHISTORIC_CREATURES,
  getCreatureById,
  getCreaturesForMap,
} from "@/lib/prehistoric-creatures";
import { getPrehistoricMapById } from "@/lib/prehistoric-maps";

describe("prehistoric creatures dataset & scientific accuracy", () => {
  it("populates every map with the required creatures and preserves classic Dinosaur Valley", () => {
    const triassicNames = getCreaturesForMap("triassic").map((c) => c.name);
    expect(triassicNames).toContain("Coelophysis");
    expect(triassicNames).toContain("Plateosaurus");

    const jurassicNames = getCreaturesForMap("jurassic").map((c) => c.name);
    expect(jurassicNames).toEqual(
      expect.arrayContaining(["Stegosaurus", "Diplodocus", "Brachiosaurus", "Allosaurus"]),
    );

    const cretaceousNames = getCreaturesForMap("cretaceous").map((c) => c.name);
    expect(cretaceousNames).toEqual(
      expect.arrayContaining([
        "Tyrannosaurus rex",
        "Triceratops",
        "Velociraptor",
        "Parasaurolophus",
      ]),
    );

    const oceanNames = getCreaturesForMap("oceans").map((c) => c.name);
    expect(oceanNames).toEqual(
      expect.arrayContaining(["Mosasaurus", "Plesiosaurus", "Ichthyosaurus"]),
    );

    const skyNames = getCreaturesForMap("skies").map((c) => c.name);
    expect(skyNames).toEqual(expect.arrayContaining(["Pteranodon", "Quetzalcoatlus"]));

    // Classic Dinosaur Valley stays completely untouched
    expect(getCreaturesForMap("valley")).toEqual([]);
  });

  it("never classifies marine reptiles or pterosaurs as dinosaurs", () => {
    const oceans = getCreaturesForMap("oceans");
    expect(oceans.length).toBeGreaterThanOrEqual(3);
    for (const c of oceans) {
      expect(c.isDinosaur).toBe(false);
      expect(c.classification).toMatch(/marine reptile/i);
      expect(c.classification).toMatch(/not a dinosaur/i);
    }

    const skies = getCreaturesForMap("skies");
    expect(skies.length).toBeGreaterThanOrEqual(2);
    for (const c of skies) {
      expect(c.isDinosaur).toBe(false);
      expect(c.classification).toMatch(/pterosaur/i);
      expect(c.classification).toMatch(/not a dinosaur/i);
    }

    // Land prehistoric creatures on Triassic/Jurassic/Cretaceous are dinosaurs
    for (const mapId of ["triassic", "jurassic", "cretaceous"] as const) {
      for (const c of getCreaturesForMap(mapId)) {
        expect(c.isDinosaur).toBe(true);
      }
    }
  });

  it("includes complete scientific metadata, 3 educational facts, and lightweight artwork for every creature", () => {
    const creatureDir = path.resolve(process.cwd(), "src/assets/creatures");
    const ids = new Set<string>();

    for (const creature of PREHISTORIC_CREATURES) {
      expect(ids.has(creature.id)).toBe(false);
      ids.add(creature.id);
      expect(getCreatureById(creature.id)?.name).toBe(creature.name);

      expect(creature.name.length).toBeGreaterThan(2);
      expect(creature.pronunciation.length).toBeGreaterThan(2);
      expect(creature.period.length).toBeGreaterThan(8);
      expect(creature.dietDetail.length).toBeGreaterThan(5);
      expect(creature.habitat.length).toBeGreaterThan(10);
      expect(creature.approximateSize.length).toBeGreaterThan(8);
      expect(creature.facts).toHaveLength(3);
      for (const fact of creature.facts) {
        expect(fact.length).toBeGreaterThan(20);
      }

      const webpPath = path.join(creatureDir, `${creature.id}.webp`);
      expect(fs.existsSync(webpPath)).toBe(true);
      expect(fs.statSync(webpPath).size).toBeLessThan(30 * 1024);
    }

    // Velociraptor stays scientifically accurate (small & feathered)
    const raptor = getCreatureById("velociraptor")!;
    expect(raptor.classification).toMatch(/feathered/i);
    expect(raptor.approximateSize).toMatch(/turkey/i);
  });
});

describe("Prehistoric creature discovery interactions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    _resetAccountSwitcherMemoryForTests();
  });

  it("shows creature counts alongside landmark counts in the map gallery", () => {
    render(<PrehistoricMapGallery onSelectMap={vi.fn()} onReturnToValley={vi.fn()} />);

    expect(screen.getAllByText(/3 creatures · 5 landmarks/i).length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText(/4 creatures · 5 landmarks/i).length).toBe(2);
  });

  it("opens the full field-guide dialog when clicking a creature pin, navigates next/previous, and tracks discovery", () => {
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
      />,
    );

    expect(screen.getByText("0 of 4 discovered")).toBeInTheDocument();

    // Click Stegosaurus pin on the map
    fireEvent.click(screen.getByRole("button", { name: "Discover Stegosaurus" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Stegosaurus" })).toBeInTheDocument();
    expect(within(dialog).getByText("Geological period")).toBeInTheDocument();
    expect(within(dialog).getByText("Diet")).toBeInTheDocument();
    expect(within(dialog).getByText("Habitat")).toBeInTheDocument();
    expect(within(dialog).getByText("Approximate size")).toBeInTheDocument();
    expect(within(dialog).getByText("Interesting facts")).toBeInTheDocument();
    expect(within(dialog).getByText(/17 bony plates/i)).toBeInTheDocument();
    expect(screen.getByText("1 of 4 discovered")).toBeInTheDocument();

    // Navigate to next creature (Diplodocus) and verify discovery increments
    fireEvent.click(within(dialog).getByRole("button", { name: /diplodocus/i }));
    expect(within(dialog).getByRole("heading", { name: "Diplodocus" })).toBeInTheDocument();
    expect(screen.getByText("2 of 4 discovered")).toBeInTheDocument();

    // Close dialog, then toggle to Landmarks layer and back to Creatures
    fireEvent.click(within(dialog).getByRole("button", { name: /close/i }));
    fireEvent.click(screen.getByRole("button", { name: /landmarks \(5\)/i }));
    expect(screen.queryByRole("button", { name: "Discover Stegosaurus" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /creatures \(4\)/i }));
    expect(screen.getByRole("button", { name: "Discover Stegosaurus" })).toBeInTheDocument();
  });

  it("explicitly marks ocean marine reptiles and sky pterosaurs as 'Not a dinosaur' in the UI", () => {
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

    expect(
      screen.getByText(/marine reptiles swam in prehistoric seas and were not dinosaurs/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discover Mosasaurus" }));
    const oceanDialog = screen.getByRole("dialog");
    expect(within(oceanDialog).getAllByText(/not a dinosaur/i).length).toBeGreaterThanOrEqual(1);
    unmount();

    const skies = getPrehistoricMapById("skies");
    render(
      <PrehistoricMapDetail
        map={skies}
        dinoSpecies="sproutling"
        dinoStage={2}
        dinoScale={1}
        onSelectMap={vi.fn()}
        onOpenGallery={vi.fn()}
        onReturnToValley={vi.fn()}
      />,
    );

    expect(screen.getByText(/pterosaurs were flying reptiles, not dinosaurs/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discover Pteranodon" }));
    const skyDialog = screen.getByRole("dialog");
    expect(within(skyDialog).getAllByText(/not a dinosaur/i).length).toBeGreaterThanOrEqual(1);
  });
});
