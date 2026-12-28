import { describe as suite, expect, it } from "vitest";

import { applyAction, createGame } from "../../../game/engine/engine";
import type { EventView } from "../../../game/engine/events";
import { cardPicker, seededRandom, someAction, testGame, testTree } from "../../../game/engine/testing";
import { viewGame, type GameView } from "../../../game/engine/view";
import { landingMs, sceneMs, TENSE } from "../../../game/scene-time";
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
    let game = createGame(["ana", "budi", "citra"].map((id) => ({ id, name: id })), random);
    const kinds = new Set<string>();
    for (let move = 0; move < 400; move += 1) {
      const before = game;
      game = applyAction(before, before.players[before.currentPlayer].id, someAction(before, random));
      if (game.status === "finished") {
        break;
      }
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
    }
    expect([...kinds].sort()).toEqual(expect.arrayContaining(["clear", "draw", "pay", "plant", "reveal", "winter"]));
  });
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
    expect(describe(event(9, { type: "reveal", cardId: oak }), base)).toBe("Oak joins the clearing from the deck");
    expect(describe(event(9, { type: "clear", cards: [oak, birch] }), base)).toBe("The clearing is full, so its 2 cards leave the game");
  });

  it("gives no hint while a card may be the last winter, and takes its time", () => {
    const tense = (cards: number, more: object = {}) => event(9, { type: "draw", cause: "turn", tense: true, cards: Array.from({ length: cards }, () => ({ cardId: null, from: "deck" as const })), ...more });
    const twoCards = `${name} turns over 2 cards from the deck`;
    expect(describe(tense(2), base)).toBe(twoCards);
    expect(describe(tense(1, { waiting: 1 }), base)).toBe(twoCards);
    expect(describe(event(9, { type: "winter", stage: 3, waiting: 1 }), base)).toBe(twoCards);
    expect(sceneMs(tense(1), false) - sceneMs(draw(9), false)).toBe(TENSE.trembleMs + TENSE.flipMs);
    const step = (cards: number) => sceneMs(tense(cards), false) - sceneMs(tense(cards - 1), false);
    expect(step(4)).toBeLessThan(step(3));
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
