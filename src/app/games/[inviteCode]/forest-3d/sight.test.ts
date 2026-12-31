import { Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { isInTheWay, treeShape, turnAround } from "./sight";

describe("what stands in the way", () => {
  /** Like the camera of a scene: from the front, above, looking at something low. */
  const sight = { eye: new Vector3(3, 6, 11), focus: new Vector3(0, 1.8, 0), reach: 1.5 };
  const tree = (x: number, z: number) => isInTheWay({ x, z, ...treeShape }, sight);

  it("is the tree before it, and the one beside the camera", () => {
    expect(tree(0.8, 3.9)).toBe(true);
    expect(tree(3, 9)).toBe(true);
  });

  it("is neither its own tree nor one behind or far to the side", () => {
    expect(tree(0, -0.4)).toBe(false);
    expect(tree(0, -4)).toBe(false);
    expect(tree(-8, 2)).toBe(false);
  });

  it("does not matter when everybody looks over it", () => {
    expect(isInTheWay({ x: 2.4, z: 8, ...treeShape, height: 1.5 }, sight)).toBe(false);
  });
});

describe("the side a bird is seen from", () => {
  const from = new Vector3(0, 3, 5);

  it("stays as it is while the bird sits before or beside the trunk", () => {
    expect(turnAround(from, new Vector3(0, 0, 1))).toBeCloseTo(0);
    expect(turnAround(from, new Vector3(1, 0, 1))).toBeCloseTo(0);
    expect(turnAround(from, new Vector3(0, 2, 0))).toBe(0);
  });

  it("goes around the trunk, the short way, to a bird behind it", () => {
    for (const x of [1, -1]) {
      const seen = from.clone().applyAxisAngle(new Vector3(0, 1, 0), turnAround(from, new Vector3(x, 0, -1)));
      expect(Math.sign(seen.x)).toBe(x);
      expect(seen.setY(0).angleTo(new Vector3(x, 0, -1))).toBeCloseTo(Math.PI / 3);
    }
  });
});
