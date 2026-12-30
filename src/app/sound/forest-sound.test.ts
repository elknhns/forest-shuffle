import { describe, expect, it } from "vitest";

import { iceOctaveOf, octaveOf } from "./forest-sound";

describe("the music in winter", () => {
  it("rises by one octave with each of the first two winter cards", () => {
    expect([0, 1, 2, 3].map(octaveOf)).toEqual([1, 2, 4, 4]);
    // What rings when the card itself is turned over, too.
    expect([1, 2, 3].map(iceOctaveOf)).toEqual([1, 2, 2]);
  });
});
