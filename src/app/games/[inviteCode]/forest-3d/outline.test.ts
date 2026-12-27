import { describe, expect, it } from "vitest";

import { outlineOf, WIDEST } from "./outline";

const angles = Array.from({ length: 500 }, (_, step) => (step / 500) * Math.PI * 2);

describe("the edge of an island", () => {
  it.each([0, 1, 2, 3, 4])("of seat %i is no circle, and always leaves room for the forest", (seat) => {
    const reach = angles.map(outlineOf(seat));
    expect(Math.min(...reach)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...reach)).toBeLessThanOrEqual(WIDEST);
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.3);
  });

  it("closes without a step", () => {
    expect(outlineOf(2)(Math.PI * 2)).toBeCloseTo(outlineOf(2)(0));
  });

  it("differs from seat to seat", () => {
    const shapes = [0, 1, 2, 3, 4].map((seat) => angles.map(outlineOf(seat)));
    shapes.forEach((shape, first) =>
      shapes.slice(first + 1).forEach((other) => {
        expect(Math.max(...shape.map((reach, index) => Math.abs(reach - other[index])))).toBeGreaterThan(0.1);
      })
    );
  });
});
