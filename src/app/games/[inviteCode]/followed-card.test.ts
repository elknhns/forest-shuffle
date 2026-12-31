import { describe, expect, it } from "vitest";

import { coverOf, effectLines } from "./followed-card";

describe("the card beside an animal", () => {
  it("leaves three fifths of the screen to the animal, on the left or above", () => {
    expect(coverOf({ width: 1000, height: 640 })).toEqual({ top: 0, right: 400, bottom: 0, left: 0 });
    expect(coverOf({ width: 390, height: 800 })).toEqual({ top: 0, right: 0, bottom: 320, left: 0 });
  });

  it("gives every effect its own line", () => {
    expect(effectLines("5 points per deer. Draw 1 card per deer. Bonus: take another turn.")).toEqual([
      { gives: "5 points", rest: " per deer" },
      { gives: "Draw 1 card", rest: " per deer" },
      { gives: "Bonus:", rest: " take another turn" }
    ]);
    expect(effectLines("Set: 0 / 10 / 15 / 20 points.")).toEqual([{ gives: "", rest: "Set: 0 / 10 / 15 / 20 points" }]);
  });
});
