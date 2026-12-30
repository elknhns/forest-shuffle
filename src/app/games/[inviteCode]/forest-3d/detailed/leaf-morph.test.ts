import { describe, expect, it } from "vitest";

import { detailAt } from "../leaf-detail";
import { lightShape, morphOf, packMorphs, unpackMorphs } from "./leaf-morph";

const leaf = [[0, 0], [0.3, 0.5], [0, 1], [-0.3, 0.5]] as const;
const wide = [[0, 0], [0.5, 0.4], [0, 1], [-0.5, 0.4]] as const;
/** One corner of bark, then two leaves that lie flat on the ground. */
const model = [9, 9, 9, ...[0, 5].flatMap((x) => leaf.flatMap(([across, along]) => [x + across, 0, along]))];
const cornersOf = (shape: Float32Array, first: number) => Array.from({ length: 4 }, (_, corner) => Array.from(shape.slice((first + corner) * 4, (first + corner) * 4 + 3), (value) => +value.toFixed(4)));

describe("leaves on their way to the light model", () => {
  it("take the corners of the light leaf, in its size, and leave the bark alone", () => {
    const shape = lightShape(model, [{ first: 1, leaves: 2, ...morphOf(leaf, wide, 2) }]);
    expect(Array.from(shape.slice(0, 3))).toEqual([9, 9, 9]);
    expect(cornersOf(shape, 5)).toEqual([[5, 0, 0], [6, 0, 0.8], [5, 0, 2], [4, 0, 0.8]]);
  });

  it("shrink into their stem when the light model does not have them", () => {
    expect(cornersOf(lightShape(model, [{ first: 1, leaves: 2, ...morphOf(leaf, null, 2) }]), 5)).toEqual(Array(4).fill([5, 0, 0]));
  });

  it("come out of a file as they went in", () => {
    const morphs = [{ first: 1, leaves: 2, ...morphOf(leaf, wide, 2) }, { first: 9, leaves: 1, ...morphOf(leaf, null, 1) }];
    expect(unpackMorphs(packMorphs(morphs))).toEqual(morphs);
  });
});

describe("how much shape the leaves have", () => {
  it("is nothing where the models change places, and grows steadily from there", () => {
    expect(detailAt(18, 18)).toBe(0);
    expect(detailAt(40, 18)).toBe(0);
    expect(detailAt(17.9, 18)).toBeLessThan(0.001);
    expect(detailAt(14, 18)).toBeGreaterThan(detailAt(15, 18));
    expect(detailAt(10, 18)).toBe(1);
    expect(detailAt(3, 0)).toBe(0);
  });
});
