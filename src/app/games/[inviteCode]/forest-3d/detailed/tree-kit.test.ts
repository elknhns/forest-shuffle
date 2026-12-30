import { Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { crooked, trunkAt } from "./tree-kit";

describe("the trunk of a tree", () => {
  const trunks = [1, 5, 9, 17, 23].map((seed) => crooked(4.5, 0.22, seed));

  it("stands upright on the ground, leaves the straight line, and ends above its foot", () => {
    for (const points of trunks) {
      const away = points.map(({ x, z }) => Math.hypot(x, z));
      expect(away[0]).toBe(0);
      expect(away[1]).toBeLessThan(0.04);
      expect(Math.max(...away)).toBeGreaterThan(0.1);
      expect(Math.max(...away)).toBeLessThan(0.5);
      expect(away.at(-1)).toBeLessThan(0.001);
    }
  });

  it("is different for every kind of tree, and always the same for one", () => {
    expect(new Set(trunks.map((points) => points[4].x.toFixed(3))).size).toBe(trunks.length);
    expect(crooked(4.5, 0.22, 5)).toEqual(trunks[1]);
  });

  it("tells where its middle is at any height, so that branches start inside the wood", () => {
    const [points] = trunks;
    points.forEach((point) => expect(trunkAt(points, point.y).distanceTo(point)).toBeLessThan(0.02));
    expect(trunkAt(points, 99).distanceTo(new Vector3(0, 99, 0))).toBeLessThan(0.001);
  });
});
