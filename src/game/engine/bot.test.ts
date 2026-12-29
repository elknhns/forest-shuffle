import { describe, expect, it } from "vitest";

import { chooseAction } from "./bot";
import { applyAction } from "./engine";
import type { GameState } from "./state";
import { cardPicker, seededRandom, someAction, startedGame, testGame, testTree } from "./testing";
import { viewGame } from "./view";

const choose = (game: GameState) => chooseAction(viewGame(game, game.players[game.currentPlayer].id));

/** Plays a whole game; the first `bots` seats think, the others do anything that is allowed. */
function play(players: number, bots: number, seed: number): number[] {
  const random = seededRandom(seed);
  let game = startedGame(Array.from({ length: players }, (_, seat) => ({ id: `p${seat}`, name: `P${seat}` })), random);
  for (let moves = 0; game.status === "active"; moves += 1) {
    if (moves > 2000) {
      throw new Error("This game never ends");
    }
    game = applyAction(game, game.players[game.currentPlayer].id, game.currentPlayer < bots ? choose(game) : someAction(game, random));
  }
  return viewGame(game, null).players.map(({ score }) => score!.total);
}

describe("a bot", () => {
  it.each([2, 3, 4, 5])("only makes moves the rules allow, until the end of a game of %i", (players) => {
    expect(play(players, players, players * 31)).toHaveLength(players);
  });

  it("beats somebody who does anything", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const [bot, other] = play(2, 1, seed);
      expect(bot).toBeGreaterThan(other * 1.5);
    }
  });

  it("plants the card that scores where it scores", () => {
    const pick = cardPicker();
    const forest = [testTree("t1", pick.tree("birch")), testTree("t2", pick.tree("oak")), testTree("t3", pick.tree("birch"))];
    const squirrel = pick.dweller("red-squirrel", "top");
    expect(choose(testGame({ winterCards: 2, deck: ["linden-1", "linden-2"] }, [squirrel], forest))).toMatchObject({ type: "play", cardId: squirrel, as: "top", treeId: "t2" });
  });

  it("pays with the cards it misses least", () => {
    const pick = cardPicker();
    const beeches = [1, 2, 3].map((id) => testTree(`t${id}`, pick.tree("beech")));
    const [first, second, spare] = [pick.tree("beech"), pick.tree("beech"), pick.tree("linden")];
    expect(choose(testGame({}, [first, second, spare], beeches))).toMatchObject({ type: "play", as: "tree", payment: [spare] });
  });

  it("takes the card it needs from the clearing", () => {
    const pick = cardPicker();
    const boar = testTree("t1", pick.tree("birch"), { left: [pick.dweller("wild-boar", "left")] });
    const squeaker = pick.dweller("squeaker", "right");
    expect(choose(testGame({ clearing: [pick.tree("linden"), squeaker], drawing: true }, [], [boar]))).toEqual({ type: "draw", from: [squeaker] });
  });

  it("plays when its hand is full, and stops an effect that brings nothing", () => {
    const pick = cardPicker();
    const hand = Array.from({ length: 10 }, () => pick.tree("horse-chestnut"));
    expect(choose(testGame({}, hand)).type).toBe("play");
    const mole = testGame({ steps: [{ type: "play", reason: "mole", remaining: null, deferred: [] }], deck: ["oak-1"], winterCards: 2 }, [pick.dweller("moss", "bottom")]);
    expect(choose(mole)).toMatchObject({ type: "play", as: "sapling" });
  });
});
