import { describe, expect, it } from "vitest";

import { burrowAt, DEPTH, heapAt, HILLS, holeAt, holeOf, VISIT } from "./burrow";
import { moundAt } from "./crowd";
import type { Place } from "./motion";

const place: Place = { room: { out: 0.76, aside: 0.8 }, height: 0, seed: 0.37, tree: { away: 1.05, top: 6 } };
const heaps = (time: number, at = place) => Array.from({ length: HILLS }, (_, hole) => heapAt(at, hole, time));

describe("the mole", () => {
  it("digs one hole after the other, and none after the last", () => {
    expect(heaps(1)).toEqual([1, 0, 0, 0, 0]);
    for (let visit = 0; visit < HILLS; visit += 1) {
      expect(heaps((visit + 0.6) * VISIT).filter((grown) => grown > 0.99)).toHaveLength(visit + 1);
    }
    expect(heaps(3600)).toEqual([1, 1, 1, 1, 1]);
  });

  it("then comes up in any of them, but never twice in a row in the same one", () => {
    for (const seed of [0.1, 0.37, 0.8]) {
      const holes = Array.from({ length: 200 }, (_, visit) => holeOf(seed, visit));
      expect(holes.slice(0, HILLS)).toEqual([0, 1, 2, 3, 4]);
      expect(new Set(holes.slice(HILLS)).size).toBe(HILLS);
      holes.slice(1).forEach((hole, index) => expect(hole).not.toBe(holes[index]));
    }
  });

  it("digs its holes all the way around the trunk, and goes around it from one to the next", () => {
    for (const seed of [0.1, 0.37, 0.8]) {
      const at = { ...place, seed };
      const angles = Array.from({ length: HILLS }, (_, hole) => holeAt(at, hole)).map(({ out, aside }) => Math.atan2(aside, out + 1.05)).sort((a, b) => a - b);
      const gaps = angles.map((angle, index) => (index ? angle - angles[index - 1] : angle - angles[HILLS - 1] + Math.PI * 2));
      expect(Math.max(...gaps)).toBeLessThan(2);
      expect(Math.min(...gaps)).toBeGreaterThan(0.5);
      for (let time = 0; time < 300; time += 0.1) {
        const { out, aside } = burrowAt(at, time);
        expect(Math.hypot(out + 1.05, aside)).toBeGreaterThan(1);
      }
    }
  });

  it("is out of sight whenever it is between two holes", () => {
    for (let time = 0; time < 300; time += 1 / 30) {
      const { out, aside, deep } = burrowAt(place, time);
      const nearest = Math.min(...Array.from({ length: HILLS }, (_, hole) => Math.hypot(holeAt(place, hole).out - out, holeAt(place, hole).aside - aside)));
      expect(nearest < 0.001 || deep > DEPTH * 0.99).toBe(true);
    }
  });

  it("throws earth around only while it digs", () => {
    const flying = (time: number) => moundAt(HILLS, time, 1, place).size > 0.01;
    expect(flying(5)).toBe(false);
    expect(flying(VISIT + 2.8)).toBe(true);
  });

  it("stays in its only hole where there is no room", () => {
    const narrow = { ...place, room: { out: 0.2, aside: 0.25 } };
    expect(heaps(500, narrow)).toEqual([1, 0, 0, 0, 0]);
    expect(burrowAt(narrow, 47)).toMatchObject({ out: 0 });
  });
});
