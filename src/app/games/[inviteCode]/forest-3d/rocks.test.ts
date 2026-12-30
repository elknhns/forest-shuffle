import { describe, expect, it } from "vitest";

import { boulder } from "./rocks";

describe("a boulder", () => {
  it.each([1, 2, 3, 4, 5])("is a closed, worn stone of about the size of a unit ball (%i)", (seed) => {
    const geometry = boulder(seed);
    const [position, index] = [geometry.getAttribute("position"), geometry.getIndex()!];
    const reach = Array.from({ length: position.count }, (_, corner) => Math.hypot(position.getX(corner), position.getY(corner), position.getZ(corner)));
    expect(Math.min(...reach)).toBeGreaterThan(0.3);
    expect(Math.max(...reach)).toBeLessThan(1.5);
    expect(index.count / 3).toBeLessThanOrEqual(320);

    // Every edge belongs to exactly two faces, or light would fall through.
    const edges = new Map<string, number>();
    for (let corner = 0; corner < index.count; corner += 3) {
      const face = [0, 1, 2].map((next) => index.getX(corner + next));
      face.forEach((from, next) => {
        const edge = [from, face[(next + 1) % 3]].sort((a, b) => a - b).join();
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
      });
    }
    expect([...edges.values()].every((faces) => faces === 2)).toBe(true);
  });
});
