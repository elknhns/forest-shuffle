import { describe, expect, it } from "vitest";

import { cardPicker, testGame, testTree } from "./testing";
import { viewGame } from "./view";

const forest = [testTree("t1", cardPicker().tree("douglas-fir"))];

describe("points in a player's view", () => {
  it("are only totals during the game", () => {
    expect(viewGame(testGame({}, [], forest), "budi").players.map(({ score }) => score)).toEqual([{ total: 5, groups: null }, { total: 0, groups: null }]);
  });

  it("are missing for everybody while they are hidden", () => {
    expect(viewGame(testGame({}, [], forest), "ana", { showPoints: false }).players.map(({ score }) => score)).toEqual([null, null]);
  });

  it("are complete once the game is over, also when they were hidden", () => {
    const [ana] = viewGame(testGame({ status: "finished" }, [], forest), "budi", { showPoints: false }).players;
    expect(ana.score).toEqual({ total: 5, groups: { cave: 0, trees: 5, above: 0, below: 0, beside: 0 } });
  });
});
