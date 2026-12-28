import { describe, expect, it } from "vitest";

import { CAVE, layoutForest } from "../../../../game/engine/forest-layout";
import { openSpots, placeOf } from "../../../../game/engine/forest-spots";
import { cardPicker, seededRandom, testTree } from "../../../../game/engine/testing";
import { biomeOf } from "./biomes";
import { bladesOf, depthAt, patchesFor, startsAt } from "./meadow";

const pick = cardPicker();
const birch = pick.tree("birch");
const trees = (count: number) =>
  layoutForest(Array.from({ length: count }, (_, index) => testTree(`t${index}`, birch))).map(({ position: [x, , z] }) => ({ x, z }));

function area(count: number) {
  const patches = patchesFor(trees(count));
  let covered = 0;
  for (let x = -40; x <= 40; x += 0.5) {
    for (let z = -40; z <= 40; z += 0.5) {
      covered += depthAt(patches, x, z) > 0 ? 0.25 : 0;
    }
  }
  return covered;
}

describe("the meadow", () => {
  it("is one piece without a bare spot inside, after every single tree", () => {
    const [size, cell] = [160, 0.5];
    for (let count = 1; count <= 45; count += 1) {
      const patches = patchesFor(trees(count));
      const isGrass = Array.from({ length: size * size }, (_, index) => depthAt(patches, ((index % size) - size / 2) * cell, (Math.floor(index / size) - size / 2) * cell) > 0);
      // Walks over the bare soil from the edge, and over the grass from the first tree; both must get everywhere.
      const reached = new Set<number>();
      const queue = [0, (size / 2) * size + size / 2];
      queue.forEach((start) => reached.add(start));
      while (queue.length > 0) {
        const here = queue.pop()!;
        const [column, row] = [here % size, Math.floor(here / size)];
        for (const [x, y] of [[column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]]) {
          const next = y * size + x;
          if (x >= 0 && y >= 0 && x < size && y < size && isGrass[next] === isGrass[here] && !reached.has(next)) {
            reached.add(next);
            queue.push(next);
          }
        }
      }
      expect({ count, unreached: isGrass.length - reached.size }).toEqual({ count, unreached: 0 });
    }
  }, 30_000);

  it("gets wider with every tree and leaves bare soil outside", () => {
    const areas = [1, 2, 3, 6, 12].map(area);
    expect(areas).toEqual([...areas].sort((a, b) => a - b));
    expect(new Set(areas).size).toBe(areas.length);
    expect(depthAt(patchesFor(trees(1)), 7, 0)).toBeLessThan(0);
    expect(depthAt([], 0, 0)).toBeLessThan(0);
  });

  it("thins out at its edge instead of ending at a line, and is closed further in", () => {
    const places = Array.from({ length: 6400 }, (_, index) => [(index % 80) * 0.25 - 10, Math.floor(index / 80) * 0.25 - 10]);
    const covered = (depth: number) => places.filter(([x, z]) => depth >= startsAt(x, z)).length / places.length;
    const shares = [-2.2, -1.4, -0.4, 0.6, 1.31].map(covered);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[0]).toBe(0);
    expect(shares[2]).toBeGreaterThan(0.2);
    expect(shares[2]).toBeLessThan(0.8);
    expect(shares[4]).toBe(1);
  });

  it("adds blades only where no grass was, more of them as it grows", () => {
    const patches = patchesFor(trees(2));
    const { geometry, countAt } = bladesOf(patches, biomeOf(0).grass);
    const { array, count } = geometry.getAttribute("position");
    for (let vertex = 0; vertex < count; vertex += 3) {
      const [x, z] = [(array[vertex * 3] + array[vertex * 3 + 3]) / 2, (array[vertex * 3 + 2] + array[vertex * 3 + 5]) / 2];
      expect(depthAt(patches.slice(0, 1), x, z)).toBeLessThan(startsAt(x, z) + 0.6);
    }
    expect(countAt(0)).toBe(0);
    expect(countAt(0.5)).toBeGreaterThan(0);
    expect(countAt(0.5)).toBeLessThan(countAt(1));
    expect(countAt(1)).toBe(geometry.index!.count);
  });
});

describe("a forest planted wherever the player likes", () => {
  it.each([1, 2, 3, 4, 5, 6])("never encloses bare ground (forest %i)", (seed) => {
    const random = seededRandom(seed);
    const taken: number[] = [];
    while (taken.length < 45) {
      const open = openSpots(taken);
      taken.push(open[random(open.length)]);
    }
    const patches = patchesFor(taken.map(placeOf).map(([x, z]) => ({ x, z })));

    // Walks over the bare ground from outside; bare ground it cannot reach is a hole.
    const [step, reach] = [0.8, 70];
    const width = 2 * reach + 1;
    const isBare = (column: number, row: number) => depthAt(patches, column * step, row * step) < 0;
    const reached = new Set([0]);
    const queue: Array<[number, number]> = [[-reach, -reach]];
    for (let next = queue.pop(); next; next = queue.pop()) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [column, row] = [next[0] + dx, next[1] + dz];
        const key = (column + reach) * width + row + reach;
        if (Math.max(Math.abs(column), Math.abs(row)) <= reach && !reached.has(key) && isBare(column, row)) {
          reached.add(key);
          queue.push([column, row]);
        }
      }
    }
    const holes = [];
    for (let column = -reach; column <= reach; column += 1) {
      for (let row = -reach; row <= reach; row += 1) {
        const inCave = Math.hypot(column * step - CAVE.position[0], row * step - CAVE.position[2]) < 3;
        if (!inCave && !reached.has((column + reach) * width + row + reach) && isBare(column, row)) {
          holes.push([column, row]);
        }
      }
    }
    expect(holes).toEqual([]);
  });
});
