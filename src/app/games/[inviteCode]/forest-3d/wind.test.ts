import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { MIDDLE_RADIUS } from "./middle-island";
import { blownAway } from "./wind";

const wind = new Vector3(1, 0, -0.5).normalize();
const lying = (x: number, z: number) => ({ position: new Vector3(x, 0.5, z), quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.95) });
/** The corners of a card, which are the first to touch the ground. */
const corners = [[-0.8, -1.15], [0.8, -1.15], [0.8, 1.15], [-0.8, 1.15]].map(([x, y]) => new Vector3(x, y, 0));
const seeds = Array.from({ length: 12 }, (_, index) => (index * 0.618) % 1);

describe("the wind over the clearing", () => {
  it("starts exactly where the card lies", () => {
    const { position, quaternion, scale } = blownAway(lying(2, 1), wind, 0.4)(0);
    expect(position.distanceTo(new Vector3(2, 0.5, 1))).toBeLessThan(0.001);
    expect(quaternion!.angleTo(lying(2, 1).quaternion)).toBeLessThan(0.001);
    expect(scale).toBe(1);
  });

  it("never pushes a corner into the ground", () => {
    for (const seed of seeds) {
      const start = lying(-3, 2);
      const lowest = Math.min(...corners.map((corner) => corner.clone().applyQuaternion(start.quaternion).add(start.position).y));
      const way = blownAway(start, wind, seed);
      for (let share = 0; share <= 1; share += 0.01) {
        const { position, quaternion, scale } = way(share);
        for (const corner of corners) {
          expect(corner.clone().multiplyScalar(scale!).applyQuaternion(quaternion!).add(position).y).toBeGreaterThanOrEqual(Math.min(0, lowest) - 0.001);
        }
      }
    }
  });

  it("carries every card off the island and out of sight", () => {
    for (const seed of seeds) {
      const { position, scale } = blownAway(lying(-3, 2), wind, seed)(1);
      expect(Math.hypot(position.x, position.z)).toBeGreaterThan(MIDDLE_RADIUS * 2);
      expect(scale).toBeLessThan(0.01);
    }
  });
});
