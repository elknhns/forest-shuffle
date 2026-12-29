import { describe, expect, it } from "vitest";

import { baseCards, cardFace, getCard, getSpecies, sides } from "./cards";
import { applyAction, createGame, runOutOfTime } from "./engine";
import { canOccupy, hasTag } from "./forest";
import { parseAction } from "./parse-action";
import type { GameAction, GameState } from "./state";
import { drawCount } from "./state";
import { RuleError } from "./state";
import { cardPicker, seededRandom, startedGame, testGame, testTree } from "./testing";
import { viewGame } from "./view";

const seats = ["ana", "budi", "citra", "dewi", "eka"].map((id) => ({ id, name: id }));

describe("setup", () => {
  it.each([[2, 30], [3, 20], [4, 10], [5, 0]])("removes the right cards for %i players", (count, removed) => {
    const game = createGame(seats.slice(0, count), seededRandom(7));
    const cards = 158 - removed;

    expect(game.players.every(({ hand }) => hand.length === 6)).toBe(true);
    expect(game.deck).toHaveLength(cards + 3 - count * 6);
    expect(game.clearing).toEqual([]);
    const winters = game.deck.flatMap((id, index) => (id.startsWith("winter") ? [game.deck.length - index] : []));
    expect(winters).toHaveLength(3);
    // The first winter card lies directly on top of the lower third.
    expect(winters[0]).toBe(Math.floor(cards / 3) + 3);
  });
});

describe("drawing", () => {
  it("takes two cards at once from the deck or the clearing, then passes the turn", () => {
    const cards = cardPicker();
    const birch = cards.tree("birch");
    const start = testGame({ clearing: [birch] });
    const game = applyAction(start, "ana", { type: "draw", from: ["deck", birch] });

    expect(game.players[0].hand).toHaveLength(2);
    expect(game.clearing).toEqual([]);
    expect(game.currentPlayer).toBe(1);
    expect(applyAction(start, "ana", { type: "draw", from: ["deck", "deck"] })).toMatchObject({ clearing: [birch], currentPlayer: 1 });
    for (const from of [[], ["deck", "deck", "deck"]]) {
      expect(() => applyAction(start, "ana", { type: "draw", from })).toThrow("1 or 2 cards");
    }
    expect(() => applyAction(start, "ana", { type: "draw", from: [birch, birch] })).toThrow("no longer");
  });

  it("takes the cards one by one, so the first is seen before the second is chosen", () => {
    const birch = cardPicker().tree("birch");
    const start = testGame({ clearing: [birch], deck: ["oak-1", "oak-2", "oak-3"] });
    const first = applyAction(start, "ana", { type: "draw", from: ["deck"] });
    expect(first).toMatchObject({ currentPlayer: 0, turn: start.turn, drawing: true });
    expect(viewGame(first, "ana")).toMatchObject({ hand: ["oak-1"], pending: { type: "draw-second" } });
    expect(() => applyAction(first, "ana", { type: "play", cardId: "oak-1", as: "sapling", payment: [] })).toThrow("second card");
    expect(() => applyAction(first, "ana", { type: "draw", from: ["deck", "deck"] })).toThrow("exactly 1 card");

    const second = applyAction(first, "ana", { type: "draw", from: [birch] });
    expect(second).toMatchObject({ currentPlayer: 1, drawing: false, clearing: [] });
    expect(second.players[0].hand).toEqual(["oak-1", birch]);
    // Each card is an event of its own, and none is told twice.
    expect(second.events).toMatchObject([
      { version: first.version, cards: [{ cardId: "oak-1", from: "deck" }] },
      { version: second.version, cards: [{ cardId: birch, from: "clearing" }] }
    ]);
    expect(runOutOfTime(first).events?.at(-1)).toMatchObject({ cause: "time", cards: [{ cardId: "oak-2" }] });
  });

  it("finishes a turn that began when both cards were still one event", () => {
    const game = applyAction(testGame({ drawing: true, drawn: [{ cardId: "oak-1", from: "deck" }] }, ["oak-1"]), "ana", { type: "draw", from: ["deck"] });
    expect(game).toMatchObject({ currentPlayer: 1, drawing: false });
    expect(game.events?.[0]).toMatchObject({ type: "draw", cards: [{ cardId: "oak-1" }, { from: "deck" }] });
  });

  it("stops at ten cards", () => {
    const hand = baseCards.slice(0, 9).map(({ id }) => id);
    const game = applyAction(testGame({}, hand), "ana", { type: "draw", from: ["deck"] });
    expect(game.players[0].hand).toHaveLength(10);
    expect(game.currentPlayer).toBe(1);

    const full = testGame({}, baseCards.slice(0, 10).map(({ id }) => id));
    expect(() => applyAction(full, "ana", { type: "draw", from: ["deck"] })).toThrow("10 cards");
  });

  it("replaces winter cards and ends immediately on the third", () => {
    const deck = ["winter-1", "birch-1", "winter-2", "winter-3", "birch-2"];
    const both = applyAction(testGame({ deck: ["winter-1", "birch-1", "birch-2"] }), "ana", { type: "draw", from: ["deck", "deck"] });
    expect(both.players[0].hand).toEqual(["birch-1", "birch-2"]);
    expect(both.winterCards).toBe(1);

    const game = applyAction(testGame({ deck }), "ana", { type: "draw", from: ["deck", "deck"] });
    expect(game.status).toBe("finished");
    expect(game.players[0].hand).toEqual(["birch-1"]);
    expect(() => applyAction(game, "ana", { type: "draw", from: ["deck", "deck"] })).toThrow("over");
  });
});

describe("playing cards", () => {
  it("pays into the clearing, reveals a card for a tree and passes the turn", () => {
    const cards = cardPicker();
    const [linden, oak] = [cards.tree("linden"), cards.tree("oak")];
    const game = applyAction(testGame({}, [linden, oak]), "ana", { type: "play", cardId: linden, as: "tree", payment: [oak] });

    expect(game.players[0].forest.map(({ cardId }) => cardId)).toEqual([linden]);
    expect(game.clearing).toHaveLength(2);
    expect(game.clearing[0]).toBe(oak);
    expect(game.currentPlayer).toBe(1);
  });

  it("plants on the chosen spot, or else on the first open one", () => {
    const cards = cardPicker();
    const [linden, birch] = [cards.tree("linden"), cards.tree("birch")];
    const start = testGame({}, [linden, birch], [testTree("t1", cards.tree("oak"))]);
    const plant = (spot?: number) => applyAction(start, "ana", { type: "play", cardId: linden, as: "tree", payment: [birch], spot });

    expect(plant(3).players[0].forest.at(-1)?.spot).toBe(3);
    expect(plant().players[0].forest.at(-1)?.spot).toBe(1);
    expect(viewGame(plant(3), "budi").players[0].forest.map(({ spot }) => spot)).toEqual([0, 3]);
    expect(() => plant(60)).toThrow("Plant next to your forest");
    expect(() => plant(0)).toThrow("Plant next to your forest");
  });

  it("only accepts real spots from a browser", () => {
    const action = { type: "play", cardId: "birch-1", as: "tree", payment: [] };
    expect(parseAction({ ...action, spot: 3 })).toMatchObject({ spot: 3 });
    for (const spot of [-1, 1.5, 9999, "3", null]) {
      expect(() => parseAction({ ...action, spot })).toThrow("not valid");
    }
  });

  it("rejects wrong payments, other players, occupied spots and wrong sides without changing the game", () => {
    const cards = cardPicker();
    const [oak, birch] = [cards.tree("oak"), cards.tree("birch")];
    const [owl, jay] = [cards.dweller("tawny-owl", "top"), cards.dweller("red-squirrel", "top")];
    const game = testGame({}, [oak, birch, jay], [testTree("t1", cards.tree("beech"), { top: [owl] })]);
    const before = structuredClone(game);

    expect(() => applyAction(game, "ana", { type: "play", cardId: oak, as: "tree", payment: [birch] })).toThrow("exactly 2");
    expect(() => applyAction(game, "ana", { type: "play", cardId: oak, as: "tree", payment: [oak, birch] })).toThrow("other cards");
    expect(() => applyAction(game, "ana", { type: "play", cardId: oak, as: "tree", payment: [birch, birch] })).toThrow("other cards");
    expect(() => applyAction(game, "budi", { type: "draw", from: ["deck", "deck"] })).toThrow("not your turn");
    expect(() => applyAction(game, "ana", { type: "play", cardId: jay, as: "top", treeId: "t1", payment: [] })).toThrow("occupied");
    expect(() => applyAction(game, "ana", { type: "play", cardId: jay, as: "left", treeId: "t1", payment: [] })).toThrow("this way");
    expect(game).toEqual(before);
  });

  it("lets hares share a spot without limit and toads up to two", () => {
    const cards = cardPicker();
    const hares = [1, 2, 3].map(() => cards.dweller("european-hare", "left"));
    const toads = [1, 2].map(() => cards.dweller("common-toad", "bottom"));
    const tree = testTree("t1", cards.tree("oak"), { left: hares, bottom: toads });
    expect(canOccupy(tree, "left", "european-hare")).toBe(true);
    expect(canOccupy(tree, "left", "lynx")).toBe(false);
    expect(canOccupy(tree, "bottom", "common-toad")).toBe(false);
  });

  it("grants a bonus only when every payment card shows the matching symbol", () => {
    const cards = cardPicker();
    const [oak, oakPayment, other] = [cards.tree("oak"), cards.tree("oak"), cards.tree("birch")];
    const splitWithOak = cards.dweller("red-fox", "right", "oak");

    const matched = applyAction(testGame({}, [oak, oakPayment, splitWithOak]), "ana", {
      type: "play", cardId: oak, as: "tree", payment: [oakPayment, splitWithOak]
    });
    expect(matched.currentPlayer).toBe(0);
    expect(matched.turn).toBe(2);

    const mixed = applyAction(testGame({}, [oak, oakPayment, other]), "ana", {
      type: "play", cardId: oak, as: "tree", payment: [oakPayment, other]
    });
    expect(mixed.currentPlayer).toBe(1);
  });

  it("empties a clearing of ten cards at the end of the turn, before an extra turn", () => {
    const cards = cardPicker();
    const jay = cards.dweller("eurasian-jay", "top");
    const payment = cards.tree("birch");
    const clearing = Array.from({ length: 9 }, () => cards.tree("horse-chestnut"));
    const game = applyAction(testGame({ clearing }, [jay, payment], [testTree("t1", cards.tree("oak"))]), "ana", {
      type: "play", cardId: jay, as: "top", treeId: "t1", payment: [payment]
    });
    expect(game.clearing).toEqual([]);
    expect(game.currentPlayer).toBe(0);
  });

  it("uses a mushroom from the next turn on, also for saplings", () => {
    const cards = cardPicker();
    const chanterelle = cards.dweller("chanterelle", "bottom");
    const [sapling, ...payment] = [cards.tree("oak"), cards.tree("birch"), cards.tree("beech")];
    let game = testGame({}, [chanterelle, sapling, ...payment], [testTree("t1", cards.tree("linden"))]);
    game = applyAction(game, "ana", { type: "play", cardId: chanterelle, as: "bottom", treeId: "t1", payment });
    expect(game.players[0].hand).toEqual([sapling]);

    game = applyAction(game, "budi", { type: "draw", from: ["deck", "deck"] });
    game = applyAction(game, "ana", { type: "play", cardId: sapling, as: "sapling", payment: [] });
    expect(game.players[0].hand).toHaveLength(1);
    expect(game.clearing).toHaveLength(3);
  });

  it("moves the clearing including the payment to the cave for a Brown Bear", () => {
    const cards = cardPicker();
    const bear = cards.dweller("brown-bear", "left");
    const payment = [cards.tree("oak"), cards.tree("oak"), cards.tree("oak")];
    const clearing = Array.from({ length: 8 }, () => cards.tree("birch"));
    const game = applyAction(testGame({ clearing }, [bear, ...payment], [testTree("t1", cards.tree("beech"))]), "ana", {
      type: "play", cardId: bear, as: "left", treeId: "t1", payment
    });
    expect(game.players[0].cave).toHaveLength(11);
    expect(game.clearing).toEqual([]);
  });

  it("swaps hand cards into the cave with a Raccoon", () => {
    const cards = cardPicker();
    const raccoon = cards.dweller("raccoon", "left");
    const rest = [cards.tree("oak"), cards.tree("birch"), cards.tree("beech")];
    let game = applyAction(testGame({}, [raccoon, ...rest], [testTree("t1", cards.tree("linden"))]), "ana", {
      type: "play", cardId: raccoon, as: "left", treeId: "t1", payment: [rest[0]]
    });
    expect(viewGame(game, "ana").pending).toEqual({ type: "raccoon" });
    game = applyAction(game, "ana", { type: "raccoon", cardIds: rest.slice(1) });
    expect(game.players[0].cave).toEqual(rest.slice(1));
    expect(game.players[0].hand).toHaveLength(2);
    expect(game.currentPlayer).toBe(1);
  });

  it("plays any number of bats for free with a Gnat, but nothing else", () => {
    const cards = cardPicker();
    const gnat = cards.dweller("gnat", "right");
    const bats = [cards.dweller("barbastelle-bat", "left"), cards.dweller("bechsteins-bat", "left")];
    const hare = cards.dweller("european-hare", "left");
    const forest = [testTree("t1", cards.tree("oak")), testTree("t2", cards.tree("oak"))];
    let game = testGame({}, [gnat, ...bats, hare], forest);
    game = applyAction(game, "ana", { type: "play", cardId: gnat, as: "right", treeId: "t1", payment: [] });
    expect(() => applyAction(game, "ana", { type: "play", cardId: hare, as: "left", treeId: "t1", payment: [] })).toThrow("this effect");
    game = applyAction(game, "ana", { type: "play", cardId: bats[0], as: "left", treeId: "t1", payment: [] });
    game = applyAction(game, "ana", { type: "play", cardId: bats[1], as: "left", treeId: "t2", payment: [] });
    expect(game.players[0].hand).toEqual([hare]);
    expect(game.currentPlayer).toBe(1);
  });

  it("uses neither effect nor bonus of a card played for free", () => {
    const cards = cardPicker();
    const badger = cards.dweller("european-badger", "right", "douglas-fir");
    const payment = cards.tree("douglas-fir");
    const marten = cards.dweller("beech-marten", "left");
    let game = testGame({}, [badger, payment, marten], [testTree("t1", cards.tree("oak"))]);
    game = applyAction(game, "ana", { type: "play", cardId: badger, as: "right", treeId: "t1", payment: [payment] });
    game = applyAction(game, "ana", { type: "play", cardId: marten, as: "left", treeId: "t1", payment: [] });
    expect(game.players[0].hand).toEqual([]);
    expect(game.currentPlayer).toBe(1);
  });

  it("defers effects of cards played with the Mole and stacks their extra turns", () => {
    const cards = cardPicker();
    const mole = cards.dweller("mole", "bottom");
    const jays = [cards.dweller("eurasian-jay", "top"), cards.dweller("eurasian-jay", "top")];
    const birch = cards.tree("birch");
    const payment = Array.from({ length: 4 }, () => cards.tree("horse-chestnut"));
    let game = testGame({}, [mole, ...jays, birch, ...payment], [testTree("t1", cards.tree("oak"))]);

    game = applyAction(game, "ana", { type: "play", cardId: mole, as: "bottom", treeId: "t1", payment: payment.slice(0, 2) });
    game = applyAction(game, "ana", { type: "play", cardId: birch, as: "tree", payment: [] });
    expect(game.players[0].hand).toHaveLength(4);
    game = applyAction(game, "ana", { type: "play", cardId: jays[0], as: "top", treeId: "t1", payment: [payment[2]] });
    game = applyAction(game, "ana", { type: "play", cardId: jays[1], as: "top", treeId: "t100", payment: [payment[3]] });

    // The hand is empty, so the Mole ends by itself: Birch draws, both Jays give a turn.
    expect(game.players[0].hand).toHaveLength(1);
    expect(game.currentPlayer).toBe(0);
    expect(game.extraTurns).toBe(1);
  });
});

describe("player view", () => {
  it("hides other hands, the deck and the card under a sapling", () => {
    const game = applyAction(testGame({}, ["oak-1", "oak-2"]), "ana", { type: "play", cardId: "oak-1", as: "sapling", payment: [] });
    const json = JSON.stringify(viewGame(game, "budi"));
    expect(json).not.toContain("oak-1");
    expect(json).not.toContain("oak-2");
    expect(json).not.toContain(game.deck[0]);
  });
});

describe("parseAction", () => {
  it("rejects malformed input", () => {
    for (const value of [null, "draw", {}, { type: "play", cardId: "x", as: "root", payment: [] }, { type: "raccoon", cardIds: [1] }, { type: "draw", source: "deck" }]) {
      expect(() => parseAction(value)).toThrow("not valid");
    }
  });
});

describe("complete games", () => {
  it("always reaches the third winter card and never loses or copies a card", () => {
    const seen = { raccoon: 0, free: 0, mole: 0, bonusTurn: 0 };
    for (let seed = 1; seed <= 120; seed += 1) {
      const random = seededRandom(seed);
      const players = seats.slice(0, 2 + (seed % 4));
      let game = startedGame(players, random);
      let removed = 0;
      const total = cardCount(game);

      for (let move = 0; game.status === "active"; move += 1) {
        expect(move).toBeLessThan(2000);
        const { action, next } = randomMove(game, random);
        if (next.clearing.length === 0 && cardCount(next) + removed < total) {
          removed = total - cardCount(next);
        }
        expect(cardCount(next) + removed).toBe(total);
        expect(next.players.every(({ hand }) => hand.length <= 10)).toBe(true);
        const step = game.steps[0];
        if (step?.type === "raccoon") seen.raccoon += 1;
        if (step?.type === "play") seen[step.reason] += 1;
        if (action.type === "play" && next.turn > game.turn && next.currentPlayer === game.currentPlayer) seen.bonusTurn += 1;
        game = next;
      }

      expect(game.winterCards).toBe(3);
      expect(JSON.parse(JSON.stringify(game))).toEqual(game);
      expect(viewGame(game, null).players.every(({ score }) => score !== null && Number.isInteger(score.total) && score.total >= 0)).toBe(true);
    }
    // Every kind of decision was exercised, not only plain turns.
    expect(Object.values(seen).every((count) => count > 20)).toBe(true);
  }, 60_000);
});

/** Counts all cards and fails if one appears twice. Three winter cards are always accounted for. */
function cardCount(game: GameState): number {
  const cards = [
    ...game.deck,
    ...game.clearing,
    ...game.players.flatMap(({ hand, cave, forest }) => [
      ...hand,
      ...cave,
      ...forest.flatMap((tree) => [tree.cardId, ...Object.values(tree.slots).flat()])
    ])
  ];
  expect(new Set(cards).size).toBe(cards.length);
  return cards.length + game.winterCards;
}

function randomMove(game: GameState, random: (limit: number) => number): { action: GameAction; next: GameState } {
  const player = game.players[game.currentPlayer];
  const step = game.steps[0];
  const actions: GameAction[] = [];

  if (step?.type === "raccoon") {
    actions.push({ type: "raccoon", cardIds: player.hand.filter(() => random(2) === 0) });
  } else {
    if (step) {
      actions.push({ type: "done" });
    } else if (player.hand.length < 10) {
      const count = drawCount({ held: player.hand.length, open: game.deck.length + game.clearing.length, drawing: game.drawing });
      actions.push({ type: "draw", from: ["deck"] }, { type: "draw", from: Array.from({ length: count }, () => "deck") });
      if (game.clearing.length > 0) {
        actions.push({ type: "draw", from: [game.clearing[random(game.clearing.length)], "deck"].slice(0, 1 + random(count)) });
      }
    }
    if (!game.drawing) {
      for (const cardId of player.hand) {
        const others = player.hand.filter((id) => id !== cardId).sort(() => random(3) - 1);
        const free = step?.type === "play" && step.reason === "free";
        const tag = step?.type === "play" ? step.tag : undefined;
        if (!tag && random(6) === 0) {
          actions.push({ type: "play", cardId, as: "sapling", payment: [] });
        }
        for (const as of ["tree", ...sides] as const) {
          const face = cardFace(getCard(cardId), as);
          if (!face || (tag && !hasTag(face, tag))) continue;
          const cost = free ? 0 : getSpecies(face.species).cost;
          if (cost > others.length) continue;
          const payment = others.slice(0, cost);
          if (as === "tree") {
            actions.push({ type: "play", cardId, as, payment });
          } else {
            for (const tree of player.forest.filter((candidate) => canOccupy(candidate, as, face.species)).slice(0, 2)) {
              actions.push({ type: "play", cardId, as, treeId: tree.id, payment });
            }
          }
        }
      }
    }
  }
  if (actions.length === 0) {
    actions.push({ type: "play", cardId: player.hand[0], as: "sapling", payment: [] });
  }

  const action = actions[random(actions.length)];
  return { action, next: applyAction(game, player.id, action) };
}

describe("running out of time", () => {
  const hand = (count: number) => baseCards.slice(0, count).map(({ id }) => id);

  it("draws what the player could still draw and passes the turn", () => {
    const idle = runOutOfTime(testGame({}, hand(3)));
    expect(idle.players[0].hand).toHaveLength(5);
    expect(idle).toMatchObject({ currentPlayer: 1, version: 2, turn: 2 });

    expect(runOutOfTime(testGame({ drawing: true }, hand(3))).players[0].hand).toHaveLength(4);
    expect(runOutOfTime(testGame({}, hand(10)))).toMatchObject({ currentPlayer: 1 });
  });

  it("declines open effects without drawing", () => {
    const steps: GameState["steps"] = [{ type: "raccoon" }, { type: "play", reason: "mole", remaining: null, deferred: [] }];
    const game = runOutOfTime(testGame({ steps }, hand(3)));
    expect(game.players[0]).toMatchObject({ hand: hand(3), cave: [] });
    expect(game).toMatchObject({ currentPlayer: 1, steps: [] });
  });

  it("can end the game with the third winter card", () => {
    expect(runOutOfTime(testGame({ winterCards: 2, deck: ["winter-3"] })).status).toBe("finished");
  });
});

describe("a first hand without a tree", () => {
  const people = [{ id: "ana", name: "Ana" }, { id: "budi", name: "Budi" }];
  const isTree = (cardId: string) => getCard(cardId).kind === "tree";
  /** The first game in which these players, and nobody else, have no tree. */
  function dealt(without: string[], players: Array<{ id: string; name: string; isBot?: boolean }> = people): GameState {
    for (let seed = 1; seed < 5000; seed += 1) {
      const game = createGame(players, seededRandom(seed));
      if ((game.choosing ?? []).join() === without.join()) {
        return game;
      }
    }
    throw new Error("No such game");
  }

  it("may be swapped once, for six other cards from the deck", () => {
    const game = dealt(["ana"]);
    const [old, next] = [game.players[0].hand, game.deck.slice(0, 6)];
    expect(old.some(isTree)).toBe(false);
    const swapped = applyAction(game, "ana", { type: "redraw" });
    expect(swapped.players[0].hand).toEqual(next);
    expect(swapped.deck).toHaveLength(game.deck.length - 6);
    // The old ones leave the game.
    expect([...swapped.deck, ...swapped.clearing].filter((cardId) => old.includes(cardId))).toEqual([]);
    expect(swapped.choosing).toEqual([]);
    expect(() => applyAction(swapped, "ana", { type: "redraw" })).toThrow(RuleError);
  });

  it("is chosen by all players at the same time, in any order, before the first turn", () => {
    const game = dealt(["ana", "budi"]);
    const first = game.players[game.currentPlayer].id;
    expect(() => applyAction(game, first, { type: "draw", from: ["deck"] })).toThrow(RuleError);
    const one = applyAction(game, "budi", { type: "keep" });
    expect(one.players[1].hand).toEqual(game.players[1].hand);
    expect(viewGame(one, "budi").choosing).toEqual(["ana"]);
    const both = applyAction(one, "ana", { type: "redraw" });
    expect(both.turn).toBe(1);
    expect(applyAction(both, first, { type: "draw", from: ["deck"] }).drawing).toBe(true);
  });

  it("is kept when the time runs out, and nobody loses their turn", () => {
    const game = dealt(["budi"]);
    const late = runOutOfTime(game);
    expect(late.players).toEqual(game.players);
    expect(late.choosing).toEqual([]);
    expect(late).toMatchObject({ turn: 1, currentPlayer: game.currentPlayer });
  });

  it("is nothing to decide with a tree, and bots swap at once", () => {
    expect(() => applyAction(dealt([]), "ana", { type: "redraw" })).toThrow(RuleError);
    const bots = people.map((player) => ({ ...player, isBot: true }));
    const redraws = Array.from({ length: 200 }, (_, seed) => createGame(bots, seededRandom(seed))).filter((game) => {
      expect(game.choosing).toBeUndefined();
      return game.events!.some(({ type }) => type === "redraw");
    });
    expect(redraws.length).toBeGreaterThan(0);
  });
});
