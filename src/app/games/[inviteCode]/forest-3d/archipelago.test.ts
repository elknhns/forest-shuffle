import { describe, expect, it } from "vitest";

import { berthsFor } from "./archipelago";
import { biomeOf } from "./biomes";
import { WIDEST } from "./outline";

describe("the archipelago", () => {
  it.each([[[12, 12]], [[12, 31]], [[12, 20, 33]], [[31, 12, 31, 12]], [[14, 30, 18, 25, 31]]])("keeps the canyon open between islands of %j", (radii) => {
    const berths = berthsFor(radii);
    berths.forEach((a, first) =>
      berths.slice(first + 1).forEach((b, offset) => {
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((radii[first] + radii[first + 1 + offset]) * WIDEST + 2);
      })
    );
  });

  it("turns the front of every island outwards", () => {
    for (const { x, z, rotation } of berthsFor([12, 15, 20])) {
      expect(Math.sin(rotation) * x + Math.cos(rotation) * z).toBeCloseTo(Math.hypot(x, z));
    }
  });

  it("leaves a single island in the middle", () => {
    expect(berthsFor([20])).toEqual([{ x: 0, z: 0, rotation: 0 }]);
  });

  it("gives all five seats their own colours", () => {
    const five = [0, 1, 2, 3, 4].map(biomeOf);
    expect(new Set(five.map(({ color }) => color)).size).toBe(5);
    expect(new Set(five.map(({ soil }) => soil.earth)).size).toBe(5);
    expect(new Set(five.map(({ grass }) => grass.lush)).size).toBe(5);
  });
});
