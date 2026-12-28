import { describe, expect, it } from "vitest";

import { rowsOf } from "./card-rows";

describe("rows of cards", () => {
  it("fills one row after the other, in the order of planting", () => {
    expect(rowsOf([1, 1, 1, 1, 1], 3.5, 0.2)).toEqual([[0, 1, 2], [3, 4]]);
  });

  it("counts the gaps, but none after the last card", () => {
    expect(rowsOf([1, 1, 1], 3.4, 0.2)).toEqual([[0, 1, 2]]);
    expect(rowsOf([1, 1, 1], 3.39, 0.2)).toEqual([[0, 1], [2]]);
  });

  it("gives a tree that is wider than the screen a row of its own", () => {
    expect(rowsOf([1, 9, 1], 3, 0)).toEqual([[0], [1], [2]]);
  });

  it("never moves the trees that already lie there when another one is planted", () => {
    const widths = [1, 2, 1.5, 1, 2, 1];
    expect(rowsOf([...widths, 1], 4, 0.1).flat().slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(rowsOf([...widths, 1], 4, 0.1).slice(0, 2)).toEqual(rowsOf(widths, 4, 0.1).slice(0, 2));
  });
});
