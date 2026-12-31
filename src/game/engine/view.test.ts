import { describe, expect, it } from "vitest";

import { applyAction } from "./engine";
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

describe("the cards of the log in a player's view", () => {
  const logOf = (game: ReturnType<typeof testGame>, viewerId: string | null) => viewGame(game, viewerId).log.map(({ cards }) => cards);

  it("lie face up for whoever drew them from the deck, and face down for everybody else", () => {
    const game = applyAction(testGame({ deck: ["birch-1", "birch-2", "oak-1"] }), "ana", { type: "draw", from: ["deck", "deck"] });
    expect(logOf(game, "ana")).toEqual([["birch-1", "birch-2"]]);
    expect(logOf(game, "budi")).toEqual([[null, null]]);
    expect(logOf(game, null)).toEqual([[null, null]]);
  });

  it("are open for everybody when they were taken from the clearing, paid or turned over", () => {
    const taken = applyAction(testGame({ clearing: ["oak-2"], deck: ["birch-1", "birch-2"] }), "ana", { type: "draw", from: ["oak-2"] });
    expect(logOf(taken, "budi")).toEqual([["oak-2"]]);
    const planted = applyAction(testGame({ deck: ["birch-1", "birch-2"] }, ["oak-1", "beech-1", "beech-2"]), "ana", { type: "play", cardId: "oak-1", as: "tree", payment: ["beech-1", "beech-2"] });
    expect(viewGame(planted, "budi").log.map(({ text, cards }) => [text, cards])).toEqual([
      ["paid with 2 cards", ["beech-1", "beech-2"]],
      ["played Oak", ["oak-1"]],
      ["turned over Birch for the clearing", ["birch-1"]]
    ]);
  });

  it("never tell which card a sapling is, not even to its owner", () => {
    const game = applyAction(testGame({ deck: ["birch-1", "birch-2"] }, ["oak-1"]), "ana", { type: "play", cardId: "oak-1", as: "sapling", payment: [] });
    expect(logOf(game, "ana")[0]).toEqual([null]);
    expect(JSON.stringify(game.log)).not.toContain("oak-1");
  });

  it("are missing in games from before, which keep their text", () => {
    const old = testGame({ log: [{ version: 1, playerId: "ana", text: "drew 2 cards from the deck" }] });
    expect(viewGame(old, "budi").log).toEqual(old.log);
  });
});
