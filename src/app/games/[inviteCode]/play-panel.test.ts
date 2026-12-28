import { expect, it } from "vitest";

import { playOptions } from "../../../game/engine/options";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { bonusOf, isReady, leavesOf, missesBonus } from "./play-panel";

it("lights one leaf for every card with the right symbol", () => {
  const pick = cardPicker();
  const deer = pick.dweller("fallow-deer", "right");
  const view = viewGame(testGame({}, [deer], [testTree("t1", pick.tree("oak"))]), "ana");
  const option = playOptions(view, deer).find(({ as }) => as === "right")!;
  const symbol = option.face!.symbol;
  const [right, wrong] = [pick.tree(symbol), pick.tree(symbol === "birch" ? "beech" : "birch")];
  expect(bonusOf(option)).toBe("Draw 2 cards");
  expect(leavesOf(option, [])).toEqual(["empty", "empty"]);
  expect(leavesOf(option, [right])).toEqual(["lit", "empty"]);
  expect(leavesOf(option, [wrong, right])).toEqual(["lit", "missed"]);
  const misses = (payment: string[]) => missesBonus({ option, payment });
  expect([misses([right]), misses([right, pick.tree(symbol)]), misses([right, wrong])]).toEqual([false, false, true]);
});

it("knows cards without a bonus", () => {
  const birch = cardPicker().tree("birch");
  const [option] = playOptions(viewGame(testGame({}, [birch]), "ana"), birch);
  expect(bonusOf(option)).toBeNull();
});

it("is ready once the tree is known and the exact price is paid", () => {
  const pick = cardPicker();
  const deer = pick.dweller("fallow-deer", "right");
  const [birch, beech] = [pick.tree("birch"), pick.tree("beech")];
  const option = playOptions(viewGame(testGame({}, [deer, birch, beech], [testTree("t1", pick.tree("oak"))]), "ana"), deer).find(({ as }) => as === "right")!;
  const ready = (treeId: string | null, payment: string[]) => isReady({ option, treeId, payment });
  expect([ready(null, [birch, beech]), ready("t1", [birch]), ready("t1", [birch, beech])]).toEqual([false, false, true]);
  expect(isReady({ option: null, treeId: "t1", payment: [] })).toBe(false);
});
