import { describe, expect, it } from "vitest";

import { createLeafDetail, detailAt, type LeafView } from "./leaf-detail";

const closeUp = 18;
const seen = (distance: number, flight: LeafView["flight"] = null): LeafView => ({ isWatched: true, distance, closeUp, flight });

describe("the detail of leaves", () => {
  it("is full close by and gone where the light model takes over", () => {
    expect([detailAt(5, closeUp), detailAt(closeUp, closeUp), detailAt(40, closeUp)]).toEqual([1, 0, 0]);
  });

  it("leaves the leaves alone while the camera only passes a tree", () => {
    const leaves = createLeafDetail(false);
    // From the clearing over the own forest to the shore behind it.
    [26, 17, 12, 15, 24, 27].forEach((distance, step) => {
      expect(leaves.aim(seen(distance, { distance: 27, done: step / 5 }))).toBe(false);
      leaves.show(step * 370, false);
    });
    expect(leaves.aim(seen(27))).toBe(false);
  });

  it("has finished all changes when the camera arrives", () => {
    const leaves = createLeafDetail(false);
    leaves.aim(seen(6));
    expect(leaves.show(0, true)).toBe(1);
    let before = 1;
    for (let time = 33; time <= 1200; time += 33) {
      const done = time / 1200;
      expect(leaves.aim(seen(6 + 21 * done, { distance: 27, done }))).toBe(true);
      const share = leaves.show(time, true);
      expect(share).toBeLessThanOrEqual(before);
      before = share;
    }
    leaves.aim(seen(27));
    expect(leaves.show(1233, true)).toBeLessThan(0.05);
  });

  it("shows a tree that comes into the picture as it will stay", () => {
    const leaves = createLeafDetail(false);
    leaves.aim({ ...seen(12, { distance: 7, done: 0.4 }), isWatched: false });
    leaves.show(0, false);
    leaves.aim(seen(10, { distance: 7, done: 0.6 }));
    expect(leaves.show(33, true)).toBe(detailAt(7, closeUp));
  });

  it("changes slowly when the detailed model arrives late, before a camera that rests", () => {
    const leaves = createLeafDetail(false);
    leaves.aim(seen(6));
    expect(leaves.show(0, false)).toBe(1);
    leaves.aim(seen(6));
    expect(leaves.show(100, true)).toBeLessThan(0.05);
    leaves.aim(seen(6));
    expect(leaves.show(1100, true)).toBeLessThan(0.5);
    expect(leaves.show(4000, true)).toBe(1);
  });
});
