import { describe, expect, it } from "vitest";

import { fromClearing, fromNeighbours, type Environment } from "./environment";
import { layoutForest } from "./forest-layout";
import { gridPlaceOf, MAX_SPOTS, openSpots, placeOf, SQUEEZE } from "./forest-spots";
import { seededRandom } from "./testing";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const slots = { top: [], bottom: [], left: [], right: [] };

/** The way between two places in the honeycomb, before it was squeezed. */
const wayBetween = ([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => [(bx - ax) / SQUEEZE.x, (bz - az) / SQUEEZE.z];

function randomForest(seed: number, trees: number, environment?: Environment): number[] {
  const random = seededRandom(seed);
  const taken: number[] = [];
  for (let planted = 0; planted < trees; planted += 1) {
    const open = openSpots(taken, environment);
    taken.push(open[random(open.length)]);
  }
  return taken;
}

describe("spots for trees", () => {
  it("offers the old spiral first, for longer than any game lasts", () => {
    for (let count = 0; count <= 55; count += 1) {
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
    const ring = range(MAX_SPOTS).filter((spot) => Math.abs(Math.hypot(...wayBetween(gridPlaceOf(spot), gridPlaceOf(1))) - 5.8) < 0.1);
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
    // Less than the grass around a tree reaches, so the next one stands in it.
    expect(nearest.reduce((sum, value) => sum + value, 0) / nearest.length).toBeLessThan(3.8);
    expect(Math.min(...nearest)).toBeGreaterThanOrEqual(3.3);
  });

  it("scatters the trees instead of planting them in rows", () => {
    // In rows, every neighbour stands equally far away and in one of six directions.
    const near = range(37).flatMap((spot) =>
      range(37).flatMap((other) => {
        const [grid, places] = [wayBetween(gridPlaceOf(spot), gridPlaceOf(other)), wayBetween(placeOf(spot), placeOf(other))];
        return spot < other && Math.hypot(grid[0], grid[1]) < 5.9 ? [{ apart: Math.hypot(places[0], places[1]), turned: Math.abs(Math.sin(Math.atan2(places[1], places[0]) - Math.atan2(grid[1], grid[0]))) }] : [];
      })
    );
    const apart = near.map((pair) => pair.apart);
    const mean = apart.reduce((sum, value) => sum + value, 0) / apart.length;
    expect(Math.sqrt(apart.reduce((sum, value) => sum + (value - mean) ** 2, 0) / apart.length)).toBeGreaterThan(5.8 * 0.1);
    expect(near.filter(({ turned }) => turned > 0.12).length).toBeGreaterThan(near.length / 3);
  });
});

describe("spots for trees in the meadow", () => {
  /** A forest whose player always takes the usual spot. */
  const usual = (trees: number) => range(trees).reduce<number[]>((taken) => [...taken, openSpots(taken, "meadow")[0]], []);
  const depths = (forest: number[]) => forest.map((spot) => fromClearing(...placeOf(spot)));

  it("begins with the same tree as in the canyon", () => {
    expect(openSpots([], "meadow")).toEqual([0]);
  });

  it("fills the land from the clearing towards the back", () => {
    const depth = depths(usual(30));
    const mean = (from: number) => depth.slice(from, from + 10).reduce((sum, value) => sum + value, 0) / 10;
    expect(mean(0)).toBeLessThan(mean(10));
    expect(mean(10)).toBeLessThan(mean(20));
    expect(Math.max(...depth.slice(0, 12))).toBeLessThan(33);
  });

  it("never leaves the player without a choice, and never crosses a stream", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const forest = randomForest(seed, 40, "meadow");
      expect(new Set(forest).size).toBe(40);
      for (const spot of forest) {
        expect(fromNeighbours(...placeOf(spot))).toBeGreaterThan(5);
      }
      expect(openSpots(forest, "meadow").length).toBeGreaterThan(0);
    }
  });

  it("still has a spot when the whole land is full", () => {
    expect(openSpots(randomForest(1, 75, "meadow"), "meadow").length).toBeGreaterThan(0);
  });
});
