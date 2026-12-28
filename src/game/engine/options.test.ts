import { describe, expect, it } from "vitest";

import { applyAction, createGame } from "./engine";
import { playOptions } from "./options";
import { RuleError, type GameAction, type GameState } from "./state";
import { cardPicker, seededRandom, testGame, testTree } from "./testing";
import { viewGame } from "./view";

describe("play options", () => {
  it("explains why a half cannot be played yet", () => {
    const pick = cardPicker();
    const deer = pick.dweller("roe-deer", "left");
    const options = playOptions(viewGame(testGame({}, [deer]), "ana"), deer);

    expect(options.find(({ as }) => as === "left")?.blocked).toBe("Not enough cards to pay");
    expect(options.find(({ as }) => as === "sapling")?.blocked).toBeNull();
  });

  it("only offers trees whose side still has room", () => {
    const pick = cardPicker();
    const played = pick.dweller("european-hare", "left");
    const fox = pick.dweller("red-fox", "left");
    const taken = testTree("taken", pick.tree("birch"), { left: [fox] });
    const open = testTree("open", pick.tree("birch"));
    const options = playOptions(viewGame(testGame({}, [played], [taken, open]), "ana"), played);

    expect(options.find(({ as }) => as === "left")?.treeIds).toEqual(["open"]);
  });

  // The board relies on this: an offered play is accepted, and a blocked one would be refused.
  it("agrees with the engine throughout complete games", () => {
    for (let seed = 1; seed <= 15; seed += 1) {
      const random = seededRandom(seed);
      let state = createGame([{ id: "a", name: "A" }, { id: "b", name: "B" }], random);

      while (state.status === "active") {
        const playerId = state.players[state.currentPlayer].id;
        const view = viewGame(state, playerId);
        const next: GameState[] = [];

        for (const cardId of view.pending === null || view.pending.type === "play" ? view.hand : []) {
          for (const option of playOptions(view, cardId)) {
            const action: GameAction = {
              type: "play",
              cardId,
              as: option.as,
              treeId: option.treeIds?.[0],
              payment: view.hand.filter((id) => id !== cardId).slice(0, option.cost)
            };
            if (option.blocked) {
              expect(() => applyAction(state, playerId, action)).toThrow(RuleError);
            } else {
              next.push(applyAction(state, playerId, action));
            }
          }
        }

        if (view.pending?.type === "raccoon") {
          next.push(applyAction(state, playerId, { type: "raccoon", cardIds: view.hand.slice(0, 1) }));
        } else if (view.pending?.type === "play") {
          next.push(applyAction(state, playerId, { type: "done" }));
        } else if (view.hand.length < 10) {
          next.push(applyAction(state, playerId, { type: "draw", from: ["deck", "deck"].slice(view.hand.length - 10) }));
        }
        state = next[random(next.length)];
      }
    }
  }, 30_000);
});
