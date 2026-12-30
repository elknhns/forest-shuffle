import { describe, expect, it } from "vitest";

import { caveSize, denFloor, denHalf, eyePairs } from "./den";

describe("the cave", () => {
  it("grows with every card, up to a point", () => {
    const sizes = Array.from({ length: 31 }, (_, cards) => caveSize(cards));
    sizes.slice(1).forEach((size, index) => expect(size).toBeGreaterThanOrEqual(sizes[index]));
    expect(sizes[30]).toBe(sizes[24]);
  });

  it("leads down behind its opening, and closes again under the rock", () => {
    const way = Array.from({ length: 30 }, (_, step) => denFloor(1.12 - step * 0.05));
    way.slice(1).forEach((deep, step) => expect(deep).toBeLessThanOrEqual(way[step]));
    expect(way[0]).toBe(-0);
    expect(way.at(-1)).toBeLessThan(-0.55);
    expect(denHalf(1.12)).toBe(0);
    expect(denHalf(0)).toBeGreaterThan(0.6);
    expect(denHalf(-1.2)).toBe(0);
  });

  it.each([1, 2, 8, 20, 45, 60])("keeps %i animals on the floor of the den, side by side and out of sight from above", (cards) => {
    const pairs = eyePairs(cards);
    expect(pairs).toHaveLength(cards);
    pairs.forEach((pair, index) => {
      expect(Math.abs(pair.z)).toBeLessThan(denHalf(pair.x));
      // Behind the edge of the opening, below the ground and above the floor.
      expect(pair.x).toBeLessThan(0);
      expect(pair.y).toBeLessThan(0);
      expect(pair.y).toBeGreaterThan(denFloor(pair.x) + 0.1);
      for (const other of pairs.slice(index + 1)) {
        expect(Math.hypot(pair.x - other.x, pair.y - other.y, pair.z - other.z)).toBeGreaterThan(0.09);
      }
    });
  });
});
