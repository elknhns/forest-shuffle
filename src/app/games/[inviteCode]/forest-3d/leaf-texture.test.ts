import { describe, expect, it } from "vitest";

import { veins } from "./detailed/leaf-blade";
import { drawLeaves } from "./leaf-texture";

describe("the texture of leaves", () => {
  const { data, width, height, depth } = drawLeaves().image as { data: Uint8Array; width: number; height: number; depth: number };
  const size = width * height * 4;
  const layers = Array.from({ length: depth }, (_, layer) => data.subarray(layer * size, (layer + 1) * size));
  const channel = (layer: Uint8Array, offset: number) => Array.from({ length: width * height }, (_, pixel) => layer[pixel * 4 + offset]);

  it("has one layer for each kind of veins", () => {
    expect(depth).toBe(Object.keys(veins).length);
  });

  it("changes neither the light nor the colour of a tree on average, so nothing shows when it is far away", () => {
    for (const layer of layers) {
      for (const offset of [0, 1, 2, 3]) {
        const average = channel(layer, offset).reduce((sum, value) => sum + value, 0) / (width * height);
        expect(Math.abs(average - 127.5)).toBeLessThan(4);
      }
    }
  });

  it("shows veins that stand out", () => {
    for (const layer of layers) {
      const light = channel(layer, 0);
      expect(Math.max(...light.slice(0, 20_000)) - Math.min(...light.slice(0, 20_000))).toBeGreaterThan(50);
    }
  });
});
