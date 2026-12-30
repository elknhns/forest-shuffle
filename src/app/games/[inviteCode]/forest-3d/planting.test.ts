import { Quaternion, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { biomeOf } from "./biomes";
import { createPlanting, pressed, pressedAt } from "./planting";

describe("planting a card", () => {
  it("pushes it in three times, and never pulls it out again", () => {
    const deep = Array.from({ length: 101 }, (_, step) => pressedAt(step / 100));
    expect(deep[0]).toBe(0);
    expect(deep[100]).toBeCloseTo(1);
    deep.slice(1).forEach((now, step) => expect(now).toBeGreaterThanOrEqual(deep[step]));
    // It rests between the pushes.
    expect(deep[24]).toBeCloseTo(deep[36]);
    expect(deep[60]).toBeCloseTo(deep[72]);
  });

  it("ends with the whole card below the ground", () => {
    const stand = { position: new Vector3(1, 0.7, 2), quaternion: new Quaternion() };
    expect(pressed(stand, 1.4)(0).position.toArray()).toEqual([1, 0.7, 2]);
    expect(pressed(stand, 1.4)(1).position.y).toBeLessThan(-0.7);
  });

  it("opens the ground shortly before the card and leaves nothing behind", () => {
    const scene = new Scene();
    const planting = createPlanting();
    planting.dig(scene, new Vector3(), biomeOf(0).soil, 1000, 0);
    planting.update(500, 600);
    expect(scene.getObjectByName("dig")!.visible).toBe(false);
    planting.update(1400, 600);
    expect(scene.getObjectByName("dig")!.visible).toBe(true);
    expect(planting.update(9000, 600)).toBe(false);
    expect(scene.children).toHaveLength(0);
  });
});
