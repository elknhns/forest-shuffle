import { describe, expect, it } from "vitest";

import { baseCards } from "./cards";
import { applyAction, createGame, runOutOfTime } from "./engine";
import type { GameAction, GameState } from "./state";
import { cardPicker, seededRandom, someAction, testGame } from "./testing";
import { viewGame } from "./view";

/** Every card that ever lay open in the clearing. */
const lay = new Set<string>();
const deckDraw: GameAction = { type: "draw", from: ["deck", "deck"] };
const typesOf = (state: GameState) => (state.events ?? []).map(({ type }) => type);

describe("events", () => {
  it("reports the two cards of a turn as one event", () => {
    const birch = cardPicker().tree("birch");
    const game = applyAction(testGame({ clearing: [birch] }), "ana", { type: "draw", from: ["deck", birch] });
    expect(game.events).toMatchObject([{ type: "draw", playerId: "ana", version: 2, cause: "turn", cards: [{ from: "clearing", cardId: birch }, { from: "deck" }] }]);
  });

  it("reports a single card at once when no second one can be drawn", () => {
    const game = applyAction(testGame({}, baseCards.slice(0, 9).map(({ id }) => id)), "ana", { type: "draw", from: ["deck"] });
    expect(game.events).toMatchObject([{ type: "draw", cards: [{ from: "deck" }] }]);
  });

  it("shows winter before the card that replaces it, and joins two in a row", () => {
    const deck = ["winter-1", "winter-2", "birch-1", "birch-2", "birch-3"];
    const game = runOutOfTime(testGame({ deck }));
    expect(game.events).toMatchObject([{ type: "winter", stage: 2 }, { type: "draw", cause: "time", cards: [{ cardId: "birch-1" }, { cardId: "birch-2" }] }]);
  });

  it("ends with the third winter card, and without one when the deck runs out", () => {
    const winter = applyAction(testGame({ deck: ["winter-1"], winterCards: 2 }), "ana", { type: "draw", from: ["deck"] });
    expect(winter.status).toBe("finished");
    expect(winter.events).toMatchObject([{ type: "winter", stage: 3 }]);
    const empty = applyAction(testGame({ deck: [] }), "ana", { type: "draw", from: ["deck"] });
    expect(empty.status).toBe("finished");
    expect(typesOf(empty)).toEqual([]);
  });

  it("keeps everybody guessing once two winter cards are out", () => {
    const drawTwo = (deck: string[], winterCards = 2) => applyAction(testGame({ deck, winterCards }), "ana", deckDraw).events;
    const [birch, oak] = ["birch-1", "oak-1"];
    expect(drawTwo([birch, oak], 1)![0]).not.toHaveProperty("tense");
    expect(drawTwo([birch, oak])).toMatchObject([{ type: "draw", tense: true, cards: [{ cardId: birch }, { cardId: oak }] }]);
    expect(drawTwo([birch, oak])![0]).not.toHaveProperty("waiting");
    // Always two cards rise, whatever they turn out to be, and the first one is seen although the second ends the game.
    expect(drawTwo([birch, "winter-3", oak])).toMatchObject([{ type: "draw", tense: true, waiting: 1, cards: [{ cardId: birch }] }, { type: "winter", stage: 3 }]);
    expect(drawTwo(["winter-3", birch, oak])).toMatchObject([{ type: "winter", stage: 3, waiting: 1 }]);
    const planted = applyAction(testGame({ deck: [birch], winterCards: 2 }, [oak]), "ana", { type: "play", cardId: oak, as: "sapling", payment: [] });
    expect(planted.events!.at(-1)).toMatchObject({ type: "reveal", tense: true });
  });

  it("reports what was planted, how it was paid and what was revealed", () => {
    const cards = cardPicker();
    const [linden, oak] = [cards.tree("linden"), cards.tree("oak")];
    const game = applyAction(testGame({ deck: ["birch-1", "birch-2"] }, [linden, oak]), "ana", { type: "play", cardId: linden, as: "tree", payment: [oak] });
    expect(game.events).toMatchObject([
      { id: 1, type: "pay", cards: [oak] },
      { id: 2, type: "plant", cardId: linden, as: "tree", treeId: "t100" },
      { id: 3, type: "reveal", cardId: "birch-1" }
    ]);
  });

  it("reports the cards of a full clearing before it is emptied", () => {
    const [oak, ...open] = baseCards.map(({ id }) => id).slice(0, 10);
    const game = applyAction(testGame({ clearing: open, deck: ["birch-1", "birch-2"] }, [oak]), "ana", { type: "play", cardId: oak, as: "sapling", payment: [] });
    expect(game.clearing).toEqual([]);
    expect(game.events).toMatchObject([{ type: "plant" }, { type: "reveal" }, { type: "clear", cards: [...open, "birch-1"] }]);
  });

  it("reports how many cards went to the cave, not which", () => {
    const cards = cardPicker();
    const hand = [cards.tree("birch"), cards.tree("oak")];
    const game = applyAction(testGame({ steps: [{ type: "raccoon" }] }, hand), "ana", { type: "raccoon", cardIds: hand });
    expect(game.events?.[0]).toEqual({ id: 1, version: 2, playerId: "ana", type: "cave", count: 2, from: "hand" });
    expect(game.events?.[1]).toMatchObject({ type: "draw", cause: "effect" });
  });

  it("continues a game that was saved without events", () => {
    const old = testGame();
    expect(viewGame(old, "ana").events).toEqual([]);
    expect(typesOf(runOutOfTime(old))).toEqual(["draw"]);
  });

  it("shows drawn cards only to who drew them, and saplings to nobody", () => {
    const drawn = runOutOfTime(testGame({ deck: ["birch-1", "birch-2", "birch-3"] }));
    expect(viewGame(drawn, "ana").events).toMatchObject([{ cards: [{ cardId: "birch-1" }, { cardId: "birch-2" }] }]);
    expect(viewGame(drawn, "budi").events).toMatchObject([{ cards: [{ cardId: null }, { cardId: null }] }]);
    const planted = applyAction(testGame({}, ["birch-1"]), "ana", { type: "play", cardId: "birch-1", as: "sapling", payment: [] });
    expect(viewGame(planted, "ana").events[0]).toMatchObject({ type: "plant", cardId: null });
  });

  it.each([1, 2, 3, 4])("never tells another player a secret in a whole game (%i)", (seed) => {
    const random = seededRandom(seed);
    lay.clear();
    let game = createGame(["ana", "budi", "citra"].map((id) => ({ id, name: id })), random);
    for (let move = 0; move < 400 && game.status === "active"; move += 1) {
      const actor = game.players[game.currentPlayer];
      game = applyAction(game, actor.id, someAction(game, random));
      for (const viewer of game.players) {
        const seen = JSON.stringify(viewGame(game, viewer.id));
        const secrets = [
          ...game.deck,
          ...game.players.flatMap((player) => [
            // Cards that lay open in the clearing before are no secret; the event may still name them.
            ...(player.id === viewer.id ? [] : player.hand.filter((cardId) => !lay.has(cardId))),
            ...player.forest.filter(({ sapling }) => sapling).map(({ cardId }) => cardId).filter((cardId) => player.id !== viewer.id && !lay.has(cardId))
          ])
        ];
        game.clearing.forEach((cardId) => lay.add(cardId));
        expect(secrets.filter((cardId) => seen.includes(`"${cardId}"`))).toEqual([]);
      }
    }
    expect(game.status).toBe("finished");
  });
});
