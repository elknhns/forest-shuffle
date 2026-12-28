import { describe, expect, it } from "vitest";

import { caveSize, eyePairs } from "./den";

describe("the cave", () => {
  it("grows with every card, up to a point", () => {
    const sizes = Array.from({ length: 31 }, (_, cards) => caveSize(cards));
    sizes.slice(1).forEach((size, index) => expect(size).toBeGreaterThanOrEqual(sizes[index]));
    expect(sizes[30]).toBe(sizes[24]);
  });

  it.each([1, 2, 8, 20, 45])("lets %i pairs of eyes look out side by side", (cards) => {
    const pairs = eyePairs(cards);
    expect(pairs).toHaveLength(cards);
    pairs.forEach((pair, index) => {
      expect(Math.abs(pair.z)).toBeLessThan(0.6);
      expect(pair.y).toBeGreaterThan(0.1);
      expect(pair.y).toBeLessThan(1);
      for (const other of pairs.slice(index + 1)) {
        expect(Math.hypot(pair.y - other.y, pair.z - other.z)).toBeGreaterThan(0.08);
      }
    });
  });
});
