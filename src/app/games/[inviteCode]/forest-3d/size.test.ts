import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";

import { species, treeSpecies, type SpeciesId } from "../../../../game/engine/cards";
import { TREE_SPACING } from "../../../../game/engine/forest-layout";
import { naturalSize, scaleFor, shownSize } from "./size";

/** The length on screen of a model, whatever size its recipe gave it. */
const shown = (id: SpeciesId, built = 1.3) => built * scaleFor(id, new BoxGeometry(built, 0.3, 0.4));

describe("sizes in the forest", () => {
  it("knows the size of everything that is not a tree", () => {
    const trees: readonly SpeciesId[] = treeSpecies;
    expect(Object.keys(naturalSize).sort()).toEqual(Object.keys(species).filter((id) => !trees.includes(id as SpeciesId)).sort());
  });

  it("keeps the order that the animals have in nature", () => {
    const order: SpeciesId[] = ["red-deer", "wolf", "red-fox", "european-hare", "red-squirrel", "chaffinch", "peacock-butterfly", "wood-ant"];
    const lengths = order.map((id) => shown(id));
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
  });

  it("makes ants tiny next to a hare and a deer", () => {
    expect(shown("european-hare") / shown("wood-ant")).toBeGreaterThan(3);
    expect(shown("red-deer") / shown("wood-ant")).toBeGreaterThan(6);
  });

  it("does not depend on how large a recipe is", () => {
    expect(shown("wolf", 0.5)).toBeCloseTo(shown("wolf", 7));
  });

  it("lets every dweller fit beside its tree", () => {
    expect(Math.max(...Object.values(naturalSize).map(shownSize))).toBeLessThan(TREE_SPACING / 2);
  });

  it("shows trees and saplings as they were built", () => {
    expect(scaleFor("oak", new BoxGeometry(5, 5, 5))).toBe(1);
    expect(scaleFor(null, new BoxGeometry(5, 5, 5))).toBe(1);
  });
});
