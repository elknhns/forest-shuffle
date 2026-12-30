import { BufferGeometry, Float32BufferAttribute } from "three";
import { describe, expect, it } from "vitest";

import { grainOf, packWood, unpackWood, wooden, woodIn } from "./wood";

const piece = (corners: number) => new BufferGeometry().setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * 3), 3));

describe("the wood of a tree", () => {
  const wood = woodIn([wooden(piece(3), 0.5), wooden(piece(2), 0.5), piece(4), wooden(piece(1), 0.5), wooden(piece(1), 1)]);

  it("joins neighbours of the same bark", () => {
    expect(wood).toEqual([{ first: 0, count: 5, grain: 0.5 }, { first: 9, count: 1, grain: 0.5 }, { first: 10, count: 1, grain: 1 }]);
  });

  it("leaves out everything else", () => {
    expect([...grainOf(12, wood)]).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0.5, 1, 0]);
  });

  it("comes out of a file as it went in, whatever follows it", () => {
    expect(unpackWood([...packWood(wood), 7, 7, 7])).toEqual(wood);
    expect(unpackWood(packWood([]))).toEqual([]);
  });
});
