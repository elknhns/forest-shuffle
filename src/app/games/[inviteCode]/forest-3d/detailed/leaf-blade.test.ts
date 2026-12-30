import { describe, expect, it } from "vitest";

import { markVeins, packBlades, placesOn, unpackBlades, type Blades } from "./leaf-blade";

const corners = [[0, 0, 0, 0], [0.25, 0.5, 0.5, 0.375], [0, 1, 0, 1]] as const;
/** Two corners of bark, two leaves, one corner of bark, and a twig of a fir. */
const blades: Blades[] = [{ first: 2, leaves: 2, veins: "fingered", corners }, { first: 9, leaves: 1, veins: "needled", corners }];

describe("the places on a leaf", () => {
  it("are the same on every leaf, and nowhere else", () => {
    const places = placesOn(12, blades);
    const at = (corner: number) => Array.from(places.slice(corner * 4, corner * 4 + 4));
    expect([at(0), at(1), at(8)]).toEqual(Array(3).fill([0, 0, 0, 0]));
    expect([at(3), at(6), at(10)]).toEqual(Array(3).fill([0.25, 0.5, 0.5, 0.375]));
  });

  it("tell the kind of veins without touching the bark", () => {
    const grain = new Float32Array(12).fill(0.5, 0, 2);
    expect(Array.from(markVeins(grain, blades))).toEqual([0.5, 0.5, -2, -2, -2, -2, -2, -2, 0, -3, -3, -3]);
  });

  it("come out of a file as they went in, whatever follows", () => {
    const numbers = packBlades(blades);
    expect(unpackBlades(new Float32Array([...numbers, 7, 7]))).toEqual({ blades, length: numbers.length });
    expect(unpackBlades(packBlades([]))).toEqual({ blades: [], length: 1 });
  });
});
