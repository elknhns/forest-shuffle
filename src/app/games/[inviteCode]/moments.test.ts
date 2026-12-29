import { describe as suite, expect, it } from "vitest";

import { applyAction } from "../../../game/engine/engine";
import type { EventView } from "../../../game/engine/events";
import { cardPicker, seededRandom, someAction, startedGame, testGame, testTree } from "../../../game/engine/testing";
import { viewGame, type GameView } from "../../../game/engine/view";
import { beatsOf, landingMs, leavesAt, openingsOf, sceneMs, TURN, WINTER } from "../../../game/scene-time";
import { describe, queueFor, viewBefore } from "./moments";

const pick = cardPicker();
const [oak, birch, squirrel] = [pick.tree("oak"), pick.tree("birch"), pick.tree("beech")];
let id = 0;
type Details = EventView extends infer Event ? (Event extends EventView ? Omit<Event, "id" | "version" | "playerId"> : never) : never;
const event = (version: number, details: Details, playerId = "budi") => ({ id: ++id, version, playerId, ...details }) as EventView;
const plant = (treeId: string, version = 9, as: "tree" | "sapling" | "top" = "tree", cardId: string | null = oak) => event(version, { type: "plant", cardId, as, treeId });
const draw = (version: number, playerId = "budi", cause: "turn" | "time" = "turn", from: "deck" | "clearing" = "deck", cardId: string | null = null) => event(version, { type: "draw", cause, cards: [{ cardId, from }] }, playerId);
const winter = (version: number, stage: number) => event(version, { type: "winter", stage });
const base = viewGame(testGame(), "ana");
const seen = (events: EventView[], more: Partial<GameView> = {}): GameView => ({ ...base, version: 20, events, ...more });
const versions = (moments: ReturnType<typeof queueFor>) => moments.map(({ version }) => version);

suite("the queue of moments", () => {
  it("makes one moment of everything in one version", () => {
    const [moment, ...others] = queueFor(seen([plant("t1", 5), winter(5, 1), draw(6)]), 4);
    expect(moment.events.map(({ type }) => type)).toEqual(["plant", "winter"]);
    expect(versions(others)).toEqual([6]);
  });

  it("leaves out what was already seen", () => {
    expect(versions(queueFor(seen([plant("t1", 5), plant("t2", 6)]), 5))).toEqual([6]);
  });

  it("only plays the last one for somebody more than three behind", () => {
    const events = [5, 6, 7, 8].map((version) => plant(`t${version}`, version));
    expect(versions(queueFor(seen(events), 5))).toEqual([6, 7, 8]);
    expect(versions(queueFor(seen(events), 4))).toEqual([8]);
  });

  it("only plays the last one when the game is opened, without an old winter", () => {
    expect(versions(queueFor(seen([plant("t1", 5), plant("t2", 6)]), null))).toEqual([6]);
    expect(queueFor(seen([plant("t1", 5), winter(6, 2)]), null)).toEqual([]);
    expect(queueFor(seen([plant("t1", 5), winter(6, 3)]), null)[0].events).toHaveLength(1);
  });

  it("shows every drawn card to everybody, but no old ones of their own on opening the game", () => {
    expect(versions(queueFor(seen([draw(5, "ana")]), 4))).toEqual([5]);
    expect(versions(queueFor(seen([draw(5)]), 4))).toEqual([5]);
    expect(queueFor(seen([draw(5, "ana")]), null)).toEqual([]);
    expect(versions(queueFor(seen([draw(5, "ana", "time")]), null))).toEqual([5]);
    expect(versions(queueFor(seen([draw(5)]), null))).toEqual([5]);
  });
});

suite("the game before a moment", () => {
  const forest = [testTree("t1", oak, { top: [squirrel] }), testTree("t4", birch)];
  const view = viewGame(testGame({ winterCards: 2 }, [], forest), "ana");

  it("does not show a tree before its scene", () => {
    expect(viewBefore(view, [plant("t4")]).players[0].forest.map((tree) => tree.id)).toEqual(["t1"]);
    expect(viewBefore(view, []).players[0].forest).toHaveLength(2);
  });

  it("never tells the final points before the last scene", () => {
    const over = viewGame(testGame({ status: "finished", winterCards: 3 }, [], forest), "ana");
    const scores = (before?: GameView) => viewBefore(over, [winter(9, 3)], before).players.map(({ score }) => score);
    const hidden = viewGame(testGame({}, [], forest), "ana", { showPoints: false });
    expect(scores(hidden)).toEqual([null, null]);
    expect(scores()).toEqual([null, null]);
    expect(scores(viewGame(testGame(), "ana"))).toEqual([{ total: 0, groups: null }, { total: 0, groups: null }]);
  });

  it("does not show a dweller before its scene", () => {
    expect(viewBefore(view, [plant("t1", 9, "top", squirrel)]).players[0].forest[0].slots.top).toEqual([]);
  });

  it("goes back to the winter before, also when two came at once", () => {
    expect(viewBefore(view, [event(9, { type: "winter", stage: 2, cards: 2 })]).winterCards).toBe(0);
    expect(viewBefore(view, [winter(9, 2)]).winterCards).toBe(1);
  });

  it("goes back to before the winter cards that came between others", () => {
    const now = { ...view, winterCards: 2, deckCount: 40 };
    const shown = viewBefore(now, [event(9, { type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }], winters: [{ slot: 0, stage: 1 }, { slot: 0, stage: 2 }] })]);
    expect(shown).toMatchObject({ winterCards: 0, deckCount: 43 });
  });

  it("starts with empty hands, and keeps the old cards until they are swapped", () => {
    const now = { ...view, hand: [oak] };
    const deal = event(1, { type: "deal", hands: [{ playerId: "ana", cards: [birch] }, { playerId: "budi", cards: [null] }] });
    const swap = event(2, { type: "redraw", old: [birch], cards: [oak] }, "ana");
    expect(viewBefore(now, [deal, swap]).hand).toEqual([]);
    expect(viewBefore(now, [swap]).hand).toEqual([birch]);
  });

  it("does not let the log tell how it ends", () => {
    const now = { ...view, log: [{ version: 8, playerId: "budi", text: "before" }, { version: 9, playerId: "budi", text: "revealed winter card 3 of 3" }] };
    expect(viewBefore(now, [draw(9)]).log.map(({ text }) => text)).toEqual(["before"]);
  });

  it("keeps the game going, with the points from before", () => {
    const over = { ...view, status: "finished" as const };
    const shown = viewBefore(over, [winter(9, 3)], { ...view, players: view.players.map((player) => ({ ...player, score: { total: 1, groups: null } })) });
    expect(shown.status).toBe("active");
    expect(shown.players[0].score).toEqual({ total: 1, groups: null });
  });

  it("leaves a card in the clearing until it is taken, in its old place", () => {
    const before = { ...view, clearing: [oak, birch, squirrel], deckCount: 50 };
    const now = { ...view, clearing: [oak, squirrel], deckCount: 49 };
    const shown = viewBefore(now, [event(9, { type: "draw", cause: "turn", cards: [{ cardId: birch, from: "clearing" }, { cardId: null, from: "deck" }] })], before);
    expect(shown.clearing).toEqual([oak, birch, squirrel]);
    expect(shown.deckCount).toBe(50);
  });

  const mine = (details: Details) => event(9, details, "ana");
  const held = { ...view, hand: [oak, birch, squirrel] };

  it("keeps in the player's own hand what is played until its own scene begins", () => {
    const [pay, planted] = [mine({ type: "pay", cards: [oak] }), mine({ type: "plant", cardId: squirrel, as: "top", treeId: "t1" })];
    const now = { ...view, hand: [birch] };
    expect(viewBefore(now, [pay, planted], held).hand).toEqual([oak, birch, squirrel]);
    expect(viewBefore(now, [pay, planted], held, pay.id).hand).toEqual([birch, squirrel]);
    expect(viewBefore(now, [planted], held, planted.id).hand).toEqual([birch]);
  });

  it("knows which card became a sapling, although nobody is told", () => {
    const planted = mine({ type: "plant", cardId: null, as: "sapling", treeId: "t1" });
    const now = { ...view, hand: [oak, squirrel] };
    expect(viewBefore(now, [planted], held).hand).toEqual([oak, birch, squirrel]);
    expect(viewBefore(now, [planted], held, planted.id).hand).toEqual([oak, squirrel]);
  });

  it.each([1, 2, 3])("agrees with the game itself in a whole game (%i)", (seed) => {
    const random = seededRandom(seed);
    let game = startedGame(["ana", "budi", "citra"].map((id) => ({ id, name: id })), random);
    const kinds = new Set<string>();
    for (let move = 0; move < 400; move += 1) {
      const before = game;
      game = applyAction(before, before.players[before.currentPlayer].id, someAction(before, random));
      for (const viewer of ["ana", "budi"]) {
        const [then, now] = [viewGame(before, viewer), viewGame(game, viewer)];
        const waiting = queueFor(now, then.version).flatMap(({ events }) => events);
        waiting.forEach(({ type }) => kinds.add(type));
        const shown = viewBefore(now, waiting, then);
        const facts = ({ clearing, deckCount, winterCards, players }: GameView) => ({
          clearing, deckCount, winterCards,
          players: players.map(({ id, forest, caveCount, handCount }) => ({ id, forest, caveCount, handCount: id === viewer ? null : handCount }))
        });
        expect(facts(shown)).toEqual(facts(then));
        // Nothing that is still in the air is in the hand already.
        expect(shown.hand.filter((cardId) => !then.hand.includes(cardId))).toEqual([]);
      }
      if (game.status === "finished") {
        break;
      }
    }
    expect([...kinds].sort()).toEqual(expect.arrayContaining(["clear", "draw", "pay", "plant", "reveal"]));
  }, 30_000);
});

suite("the words for a moment", () => {
  const name = base.players.find(({ id: player }) => player === "budi")!.name;
  it.each([
    [plant("t1", 9, "tree", birch), "plants a Birch"],
    [plant("t1", 9, "tree", oak), "plants an Oak"],
    [plant("t1", 9, "sapling", null), "plants a sapling"],
    [event(9, { type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }, { cardId: oak, from: "clearing" }] }), "takes Oak from the clearing and 1 card from the deck"],
    [event(9, { type: "pay", cards: [oak, birch] }), "pays with Oak and Birch"],
    [event(9, { type: "cave", count: 1, from: "hand" }), "puts 1 card in the cave"]
  ])("%#", (moment, words) => expect(describe(moment, base)).toBe(`${name} ${words}`));

  it("says when time ran out, and nothing about a hidden card", () => {
    expect(describe(draw(9, "budi", "time"), base)).toBe(`Time is up. ${name} takes 1 card from the deck`);
    expect(describe(event(9, { type: "reveal", cardId: oak }), base)).toBe(`${name} turns over a card for the clearing`);
    expect(describe(event(9, { type: "clear", cards: [oak, birch] }), base)).toBe("The clearing is full, so its 2 cards leave the game");
  });

  /** A draw of `cards` from the deck, as it is told to others. */
  const turned = (cards: number, more: object = {}) => event(9, { type: "draw", cause: "turn", cards: Array.from({ length: cards }, () => ({ cardId: null, from: "deck" as const })), ...more });

  it("says the same whatever comes, so that nobody can tell", () => {
    const four = `${name} takes 4 cards from the deck`;
    expect(describe(turned(4), base)).toBe(four);
    expect(describe(turned(4, { winters: [{ slot: 1, stage: 2 }] }), base)).toBe(four);
    expect(describe(turned(1, { slots: 4, winters: [{ slot: 1, stage: 3 }], tense: [1] }), base)).toBe(four);
    expect(openingsOf(turned(4))[0].at).toBe(openingsOf(turned(1, { slots: 4, winters: [{ slot: 1, stage: 3 }] }))[0].at);
  });

  it("turns the cards over one after the other, and winter cards in between", () => {
    const openings = openingsOf(turned(3, { winters: [{ slot: 1, stage: 1 }], tense: [2] }));
    expect(openings.map(({ slot, winter: stage }) => [slot, stage])).toEqual([[0, null], [1, 1], [1, null], [2, null]]);
    openings.slice(1).forEach((opening, index) => expect(opening.at).toBeGreaterThanOrEqual(openings[index].overAt));
    // The replacement leaves the deck once the winter card is gone.
    expect(openings[2].comesAt).toBe(openings[1].openAt + WINTER.seenMs + WINTER.fadeMs);
    expect(openings[2].flipAt - openings[2].at).toBe(TURN.trembleMs);
  });

  it("hides everything while a card trembles, and brings it back unless it was the last winter", () => {
    expect(beatsOf(turned(2), false).some(({ suspense }) => suspense)).toBe(false);
    expect(beatsOf(turned(2, { tense: [1] }), false).map(({ suspense }) => suspense)).toEqual([false, true, false]);
    const last = turned(0, { slots: 2, winters: [{ slot: 0, stage: 3 }], tense: [0] });
    expect(beatsOf(last, false).map(({ suspense }) => suspense)).toEqual([true]);
    expect(sceneMs(last, false)).toBe(leavesAt(last));
  });

  it("still shows a game that was saved before cards were turned over one by one", () => {
    const old = { ...turned(1), tense: true, waiting: 1 } as unknown as EventView;
    expect(openingsOf(old)).toMatchObject([{ slot: 0, tense: false }]);
    expect(sceneMs(old, false)).toBeGreaterThan(0);
  });

  it("gives the storm the most time, and less to whoever wants no motion", () => {
    const scenes = [plant("t1"), draw(9), winter(9, 1), event(9, { type: "reveal", cardId: oak }), event(9, { type: "pay", cards: [oak, birch] }), event(9, { type: "clear", cards: [oak] })];
    for (const moment of scenes) {
      expect(sceneMs(moment, false)).toBeLessThan(sceneMs(winter(9, 3), false));
      expect(landingMs(moment, false)).toBeLessThan(sceneMs(moment, false));
    }
    expect(sceneMs(winter(9, 3), true)).toBe(1500);
    expect(landingMs(plant("t1"), true)).toBe(0);
  });
});
