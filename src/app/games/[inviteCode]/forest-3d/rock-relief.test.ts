import { describe, expect, it } from "vitest";

import { reliefPixels } from "./rock-relief";

describe("the relief of the rock", () => {
  const size = 64;
  const pixels = reliefPixels(size);
  const heightAt = (x: number, y: number) => pixels[(x + y * size) * 4 + 3];

  it("holds normals that point out of the stone, and leans to no side", () => {
    const sums = [0, 0];
    for (let at = 0; at < pixels.length; at += 4) {
      const [x, y, z] = [...pixels.subarray(at, at + 3)].map((part) => (part - 128) / 127);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 1);
      expect(z).toBeGreaterThan(0);
      sums[0] += x;
      sums[1] += y;
    }
    sums.forEach((sum) => expect(Math.abs(sum / (size * size))).toBeLessThan(0.05));
  });

  it("repeats without a seam", () => {
    const step = (from: number, to: number) => Array.from({ length: size }, (_, y) => Math.abs(heightAt(from, y) - heightAt(to, y))).reduce((a, b) => a + b) / size;
    const inside = Array.from({ length: size - 1 }, (_, x) => step(x, x + 1));
    expect(step(size - 1, 0)).toBeLessThanOrEqual(Math.max(...inside));
  });
});
