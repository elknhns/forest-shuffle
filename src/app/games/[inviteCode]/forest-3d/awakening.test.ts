import { describe, expect, it } from "vitest";

import { AWAKENING, haloAt, lightAt } from "./awakening";

describe("calling an animal to life", () => {
  it("begins as pure light and ends with its own colours", () => {
    expect(lightAt(0)).toBe(1);
    expect(lightAt(AWAKENING.whole)).toBe(1);
    expect(lightAt((AWAKENING.whole + AWAKENING.ends) / 2)).toBeCloseTo(0.5);
    expect(lightAt(AWAKENING.ends)).toBe(0);
  });

  it("shines brightest when the sparks have gathered, and leaves nothing behind", () => {
    const ages = Array.from({ length: 60 }, (_, step) => step * 50);
    const brightest = ages.reduce((best, age) => (haloAt(age) > haloAt(best) ? age : best));
    expect(Math.abs(brightest - AWAKENING.gathered)).toBeLessThan(60);
    expect([haloAt(0), haloAt(AWAKENING.ends)]).toEqual([0, 0]);
  });
});
