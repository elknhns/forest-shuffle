import { describe, expect, it } from "vitest";

import { awayFrom } from "./slide";

const box = { top: 100, right: 700, bottom: 300, left: 400 };
describe("where things slide in from", () => {
  it("is just outside of the nearest edge", () => {
    const screen = { width: 1000, height: 600 };
    expect(awayFrom("top", box, screen)).toEqual([0, -300]);
    expect(awayFrom("bottom", box, screen)).toEqual([0, 500]);
    expect(awayFrom("left", box, screen)).toEqual([-700, 0]);
    expect(awayFrom("right", box, screen)).toEqual([600, 0]);
  });
  it("is the bottom for panels on a phone, and a side on a wide screen", () => {
    expect(awayFrom("sheet", box, { width: 390, height: 800 })).toEqual([0, 700]);
    expect(awayFrom("sheet", box, { width: 1000, height: 600 })).toEqual([600, 0]);
    expect(awayFrom("drawer", box, { width: 1000, height: 600 })).toEqual([-700, 0]);
  });
});
