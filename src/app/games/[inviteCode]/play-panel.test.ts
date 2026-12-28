import { expect, it } from "vitest";

import { playOptions } from "../../../game/engine/options";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { bonusNote } from "./play-panel";

it("promises a bonus only once every card is paid", () => {
  const pick = cardPicker();
  const deer = pick.dweller("fallow-deer", "right");
  const view = viewGame(testGame({}, [deer], [testTree("t1", pick.tree("oak"))]), "ana");
  const option = playOptions(view, deer).find(({ as }) => as === "right")!;
  const paid = [pick.tree(option.face!.symbol), pick.tree(option.face!.symbol)];
  const note = (payment: string[]) => bonusNote({ option, payment, treeId: "t1", spot: null });
  expect(option.cost).toBe(2);
  expect(note(paid.slice(0, 1))!.earned).toBe(false);
  expect(note(paid)!.earned).toBe(true);
});
