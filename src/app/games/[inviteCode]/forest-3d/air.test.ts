import { describe, expect, it } from "vitest";

import { gloomAfter, hazeFrom, moodAt } from "./air";

describe("the air", () => {
  it("turns colder and darker from dusk to winter", () => {
    const moods = gloomAfter.map((gloom) => moodAt(gloom));
    const warmth = moods.map(({ colors }) => colors.horizon.r - colors.horizon.b);
    expect(warmth).toEqual([...warmth].sort((a, b) => b - a));
    expect(warmth[0]).toBeGreaterThan(0);
    expect(warmth[3]).toBeLessThan(0);
    expect(moods[3].sunStrength).toBeLessThan(moods[0].sunStrength);
    expect(moods[3].cover).toBeGreaterThan(moods[0].cover);
  });

  it("is clearer over the meadow, until the snow comes", () => {
    expect(moodAt(0, "meadow").cover).toBeLessThan(moodAt(0).cover);
    expect(moodAt(1, "meadow").cover).toBe(moodAt(1).cover);
  });

  /** How much of a thing is left at some distance, as the shader of three.js reckons it. */
  const left = (density: number, distance: number) => Math.exp(-((density * distance) ** 2));

  it.each([10, 40, 90, 200, 330])("leaves the islands visible for a camera %s metres away", (distance) => {
    expect(left(hazeFrom(distance), distance)).toBeGreaterThan(0.85);
  });

  it("still hides what is much further away than the island in view", () => {
    expect(left(hazeFrom(20), 200)).toBeLessThan(0.3);
  });
});
