import { expect, it } from "vitest";

import { insetOf } from "./use-insets";

const at = (left: number, top: number, width: number, height: number) => ({ left, top, width, right: left + width, bottom: top + height });

it("tells which side of the screen a panel covers", () => {
  const desktop = { width: 1280, height: 800 };
  expect(insetOf(at(20, 76, 352, 700), desktop)).toEqual({ left: 372 });
  expect(insetOf(at(900, 76, 360, 700), desktop)).toEqual({ right: 380 });
  expect(insetOf(at(0, 0, 1280, 50), desktop)).toEqual({ top: 50 });
  expect(insetOf(at(0, 276, 375, 536), { width: 375, height: 812 })).toEqual({ bottom: 536 });
  expect(insetOf(at(0, 0, 0, 0), desktop)).toEqual({});
});
