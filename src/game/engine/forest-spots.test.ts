import { describe, expect, it } from "vitest";

import { layoutForest } from "./forest-layout";
import { MAX_SPOTS, openSpots, placeOf } from "./forest-spots";
import { seededRandom } from "./testing";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const slots = { top: [], bottom: [], left: [], right: [] };

function randomForest(seed: number, trees: number): number[] {
  const random = seededRandom(seed);
  const taken: number[] = [];
  for (let planted = 0; planted < trees; planted += 1) {
    const open = openSpots(taken);
    taken.push(open[random(open.length)]);
  }
  return taken;
}

describe("spots for trees", () => {
  it("offers the old spiral first", () => {
    for (let count = 0; count <= 60; count += 1) {
      expect(openSpots(range(count))[0]).toBe(count);
    }
  });

  it("begins in the middle and always leaves a choice after that", () => {
    expect(openSpots([])).toEqual([0]);
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(openSpots(randomForest(seed, 45)).length).toBeGreaterThan(0);
    }
  });

  it("keeps the trees of an old game in place", () => {
    const forest = range(8).map((index) => ({ id: `t${index}`, cardId: null, slots }));
    expect(layoutForest(forest)).toEqual(layoutForest(forest.map((tree, spot) => ({ ...tree, spot }))));
  });

  it("stands a tree on its own spot, whatever was planted before", () => {
    const [, second] = layoutForest([{ id: "a", cardId: null, slots, spot: 0 }, { id: "b", cardId: null, slots, spot: 4 }]);
    expect([second.position[0], second.position[2]]).toEqual(placeOf(4));
  });

  it("knows a place for every spot", () => {
    expect(placeOf(MAX_SPOTS - 1).every(Number.isFinite)).toBe(true);
  });
});
