import { describe, expect, it } from "vitest";

import { SECOND_BRANCH, perchOf, turnOf } from "./tree-turn";

describe("how a tree is turned", () => {
  const ids = Array.from({ length: 60 }, (_, index) => `t${index}`);
  const turns = ids.map((id, index) => turnOf(id, [index * 3.9, 0, (index % 7) * 3.4], false));

  it("belongs to the tree, and neighbours look in all directions", () => {
    expect(turnOf("t3", [1, 0, 2], false)).toBe(turnOf("t3", [1, 0, 2], false));
    const quarters = new Set(turns.map((turn) => Math.floor((((turn % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2))));
    expect(quarters.size).toBe(4);
  });

  it("always leaves a branch near the front to sit on", () => {
    turns.forEach((turn) => {
      const perch = perchOf(turn, false);
      expect(Math.abs(perch)).toBeLessThan(Math.PI / 2);
      expect([turn, turn + SECOND_BRANCH].some((branch) => Math.cos(branch - perch) > 0.9999)).toBe(true);
    });
    expect(perchOf(0.4, true)).toBeCloseTo(0.4);
  });
});
