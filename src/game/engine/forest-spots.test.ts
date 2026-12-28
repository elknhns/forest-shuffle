import { describe, expect, it } from "vitest";

import { layoutForest } from "./forest-layout";
import { gridPlaceOf, MAX_SPOTS, openSpots, placeOf } from "./forest-spots";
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

  it("still has room in a forest that already encloses an empty spot", () => {
    // The six cells around the one at spot 1, which older rules may have let a forest close.
    const ring = range(MAX_SPOTS).filter((spot) => Math.abs(Math.hypot(gridPlaceOf(spot)[0] - gridPlaceOf(1)[0], gridPlaceOf(spot)[1] - gridPlaceOf(1)[1]) - 5.8) < 0.1);
    const open = openSpots(ring);
    expect(open).toContain(1);
    expect(open.length).toBeGreaterThan(3);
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

  it("stands the trees so close that their crowns meet", () => {
    const nearest = range(37).map((spot) => Math.min(...range(37).filter((other) => other !== spot).map((other) => Math.hypot(placeOf(spot)[0] - placeOf(other)[0], placeOf(spot)[1] - placeOf(other)[1]))));
    expect(nearest.reduce((sum, value) => sum + value, 0) / nearest.length).toBeLessThan(5.2);
    expect(Math.min(...nearest)).toBeGreaterThanOrEqual(4.9);
  });

  it("scatters the trees instead of planting them in rows", () => {
    // In rows, every neighbour stands equally far away and in one of six directions.
    const near = range(37).flatMap((spot) =>
      range(37).flatMap((other) => {
        const [grid, places] = [[gridPlaceOf(spot), gridPlaceOf(other)], [placeOf(spot), placeOf(other)]].map(([a, b]) => [b[0] - a[0], b[1] - a[1]]);
        return spot < other && Math.hypot(grid[0], grid[1]) < 5.9 ? [{ apart: Math.hypot(places[0], places[1]), turned: Math.abs(Math.sin(Math.atan2(places[1], places[0]) - Math.atan2(grid[1], grid[0]))) }] : [];
      })
    );
    const apart = near.map((pair) => pair.apart);
    const mean = apart.reduce((sum, value) => sum + value, 0) / apart.length;
    expect(Math.sqrt(apart.reduce((sum, value) => sum + (value - mean) ** 2, 0) / apart.length)).toBeGreaterThan(5.8 * 0.1);
    expect(near.filter(({ turned }) => turned > 0.12).length).toBeGreaterThan(near.length / 3);
  });
});
