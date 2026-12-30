import { describe, expect, it } from "vitest";

import { caveSize, denFloor, denHalf, eyePairs } from "./den";

describe("the cave", () => {
  it("grows with every card, up to a point", () => {
    const sizes = Array.from({ length: 31 }, (_, cards) => caveSize(cards));
    sizes.slice(1).forEach((size, index) => expect(size).toBeGreaterThanOrEqual(sizes[index]));
    expect(sizes[30]).toBe(sizes[24]);
  });

  it("leads down behind its opening, and closes again under the rock", () => {
    const way = Array.from({ length: 30 }, (_, step) => denFloor(0.72 - step * 0.045));
    way.slice(1).forEach((deep, step) => expect(deep).toBeLessThanOrEqual(way[step]));
    expect(way[0]).toBe(-0);
    expect(way.at(-1)).toBeLessThan(-0.3);
    expect(denHalf(0.72)).toBe(0);
    expect(denHalf(0)).toBeGreaterThan(0.6);
    expect(denHalf(-1.2)).toBe(0);
  });

  it.each([1, 2, 8, 20, 45, 60])("lets %i animals look out side by side, seen from the front and from above", (cards) => {
    const pairs = eyePairs(cards);
    expect(pairs).toHaveLength(cards);
    pairs.forEach((pair, index) => {
      expect(Math.abs(pair.z)).toBeLessThan(0.8);
      // Inside the cave and above the ground, so the edge of the hole hides nobody.
      expect(pair.x).toBeLessThan(0.4);
      expect(pair.y).toBeGreaterThan(0.12);
      // The camera looks down at this slope, past the upper edge of the opening.
      expect(pair.y).toBeLessThan(1.13 - (0.88 - pair.x) * 0.42);
      for (const other of pairs.slice(index + 1)) {
        expect(Math.hypot(pair.x - other.x, pair.y - other.y, pair.z - other.z)).toBeGreaterThan(0.09);
      }
    });
  });
});
