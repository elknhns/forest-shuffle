import { describe, expect, it } from "vitest";

import { coldAt, crystalsFor } from "./frost";

describe.each([["a computer", 1440, 900], ["an upright phone", 390, 844], ["a phone on its side", 844, 390]])("the ice on %s", (_, width, height) => {
  it("is thickest in the corners and leaves the middle clear", () => {
    const [corner, edge, middle] = [coldAt(20, 20, width, height), coldAt(width / 2, 20, width, height), coldAt(width / 2, height / 2, width, height)];
    expect(corner).toBeGreaterThan(edge);
    expect(edge).toBeGreaterThan(0.4);
    expect(middle).toBe(0);
  });

  it("holds its crystals, all of them in the picture and none in the clear middle", () => {
    const crystals = crystalsFor(width, height);
    expect(crystals.length).toBeGreaterThanOrEqual(10);
    for (const { x, y } of crystals) {
      expect(x >= 0 && x <= width && y >= 0 && y <= height).toBe(true);
      expect(coldAt(x, y, width, height)).toBeGreaterThan(0.05);
    }
  });
});
