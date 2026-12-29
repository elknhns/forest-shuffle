import { describe, expect, it } from "vitest";

import { baseCards } from "./cards";
import { applyAction, runOutOfTime } from "./engine";
import type { GameAction, GameState } from "./state";
import { cardPicker, seededRandom, someAction, startedGame, testGame } from "./testing";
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

  it("lets winter cards pass through the place of the card that replaces them, in one event", () => {
    const deck = ["winter-1", "winter-2", "birch-1", "birch-2", "birch-3"];
    const game = runOutOfTime(testGame({ deck }));
    expect(game.events).toMatchObject([{ type: "draw", cause: "time", cards: [{ cardId: "birch-1" }, { cardId: "birch-2" }], winters: [{ slot: 0, stage: 1 }, { slot: 0, stage: 2 }] }]);
    expect(game.events).toHaveLength(1);
  });

  it("counts the place of a winter card among all cards of the turn, also those from the clearing", () => {
    const birch = cardPicker().tree("birch");
    const game = applyAction(testGame({ clearing: [birch], deck: ["winter-1", "oak-1", "oak-2"] }), "ana", { type: "draw", from: [birch, "deck"] });
    expect(game.events).toMatchObject([{ type: "draw", cards: [{ cardId: birch }, { cardId: "oak-1" }], winters: [{ slot: 1, stage: 1 }] }]);
  });

  it("tells a planted card and the winter before it in one event", () => {
    const play: GameAction = { type: "play", cardId: "oak-1", as: "sapling", payment: [] };
    const planted = applyAction(testGame({ deck: ["winter-1", "birch-1", "birch-2"] }, ["oak-1"]), "ana", play);
    expect(planted.events!.slice(1)).toMatchObject([{ type: "reveal", cardId: "birch-1", winters: [{ slot: 0, stage: 1 }] }]);
    const over = applyAction(testGame({ deck: ["winter-3", "birch-1"], winterCards: 2 }, ["oak-1"]), "ana", play);
    expect(over.events!.slice(1)).toMatchObject([{ type: "reveal", cardId: null, winters: [{ slot: 0, stage: 3 }], tense: [0] }, { type: "winter", stage: 3 }]);
  });

  it("ends with the third winter card, and without one when the deck runs out", () => {
    const winter = applyAction(testGame({ deck: ["winter-1"], winterCards: 2 }), "ana", { type: "draw", from: ["deck"] });
    expect(winter.status).toBe("finished");
    expect(winter.events).toMatchObject([{ type: "draw", cards: [], slots: 1, winters: [{ slot: 0, stage: 3 }], tense: [0] }, { type: "winter", stage: 3 }]);
    const empty = applyAction(testGame({ deck: [] }), "ana", { type: "draw", from: ["deck"] });
    expect(empty.status).toBe("finished");
    expect(typesOf(empty)).toEqual([]);
  });

  it("shows from the start how many cards were to be drawn, when the last winter card came first", () => {
    const drawTwo = (deck: string[]) => applyAction(testGame({ deck, winterCards: 2 }), "ana", deckDraw).events;
    expect(drawTwo(["birch-1", "winter-3", "oak-1"])).toMatchObject([{ type: "draw", slots: 2, cards: [{ cardId: "birch-1" }], winters: [{ slot: 1, stage: 3 }] }, { type: "winter", stage: 3 }]);
    expect(drawTwo(["winter-3", "birch-1", "oak-1"])).toMatchObject([{ type: "draw", slots: 2, cards: [], winters: [{ slot: 0, stage: 3 }], tense: [0] }, { type: "winter", stage: 3 }]);
  });

  it("keeps everybody waiting at least once in four cards after two winter cards, and not for all of them", () => {
    const deck = baseCards.slice(0, 121).map(({ id }) => id);
    let game = testGame({ deck, winterCards: 2 });
    const tense: boolean[] = [];
    while (game.deck.length > 1) {
      game = applyAction({ ...game, events: [], players: game.players.map((player) => ({ ...player, hand: [] })) }, game.players[game.currentPlayer].id, { type: "draw", from: ["deck"] });
      const [event] = game.events!;
      tense.push(event.type === "draw" && event.tense?.[0] === 0);
    }
    const longest = Math.max(...tense.map((isTense) => (isTense ? "|" : ".")).join("").split("|").map(({ length }) => length));
    expect(longest).toBeLessThanOrEqual(3);
    const share = tense.filter(Boolean).length / tense.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.6);
    expect(applyAction(testGame({ deck, winterCards: 1 }), "ana", deckDraw).events![0]).not.toHaveProperty("tense");
  });

  it("deals the first cards to everybody, and shows each player only their own", () => {
    const game = startedGame([{ id: "ana", name: "Ana" }, { id: "budi", name: "Budi" }], seededRandom(1));
    const [deal] = viewGame(game, "ana").events;
    expect(deal).toMatchObject({ type: "deal", hands: [{ playerId: "ana" }, { playerId: "budi", cards: Array(6).fill(null) }] });
    expect(deal.type === "deal" && deal.hands[0].cards.every((cardId) => cardId !== null)).toBe(true);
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
    let game = startedGame(["ana", "budi", "citra"].map((id) => ({ id, name: id })), random);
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
  }, 30_000);
});
