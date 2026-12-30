import { describe, expect, it } from "vitest";

import { octaveOf } from "./forest-sound";

describe("the music in winter", () => {
  it("rises by one octave with each of the first two winter cards", () => {
    expect([0, 1, 2, 3].map(octaveOf)).toEqual([1, 2, 4, 4]);
  });
});
