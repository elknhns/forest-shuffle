import { describe as suite, expect, it } from "vitest";

import { applyAction } from "../../../game/engine/engine";
import type { EventView } from "../../../game/engine/events";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame, type GameView } from "../../../game/engine/view";
import { describe, landingMs, queueFor, sceneMs, viewBefore } from "./moments";

const pick = cardPicker();
const [oak, birch, squirrel] = [pick.tree("oak"), pick.tree("birch"), pick.tree("beech")];
let id = 0;
type Details = EventView extends infer Event ? (Event extends EventView ? Omit<Event, "id" | "version" | "playerId"> : never) : never;
const event = (version: number, details: Details, playerId = "budi") => ({ id: ++id, version, playerId, ...details }) as EventView;
const plant = (treeId: string, version = 9, as: "tree" | "sapling" | "top" = "tree", cardId: string | null = oak) => event(version, { type: "plant", cardId, as, treeId, payment: [] });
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

  it("skips the player's own cards, unless time ran out", () => {
    expect(queueFor(seen([draw(5, "ana")]), 4)).toEqual([]);
    expect(versions(queueFor(seen([draw(5, "ana", "time")]), 4))).toEqual([5]);
    expect(versions(queueFor(seen([draw(5)]), 4))).toEqual([5]);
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
    const both = winter(9, 2);
    expect(viewBefore({ ...view, events: [{ ...both, id: 1 }] }, [{ ...both, id: 1 }]).winterCards).toBe(0);
    const first = winter(8, 1);
    expect(viewBefore({ ...view, events: [first, both] }, [both]).winterCards).toBe(1);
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

  it("agrees with the game itself", () => {
    const state = testGame({ clearing: [squirrel] }, [birch, pick.tree("linden"), pick.tree("beech"), pick.tree("oak")]);
    const before = viewGame(state, "ana");
    const after = viewGame(applyAction(state, "ana", { type: "play", cardId: birch, as: "sapling", payment: [] }), "ana");
    const shown = viewBefore(after, queueFor(after, before.version).flatMap(({ events }) => events), before);
    expect([shown.clearing, shown.deckCount, shown.winterCards, shown.players.map((player) => player.forest)]).toEqual([before.clearing, before.deckCount, before.winterCards, before.players.map((player) => player.forest)]);
  });
});

suite("the words for a moment", () => {
  const name = base.players.find(({ id: player }) => player === "budi")!.name;
  it.each([
    [plant("t1", 9, "tree", birch), "plants a Birch"],
    [plant("t1", 9, "tree", oak), "plants an Oak"],
    [plant("t1", 9, "sapling", null), "plants a sapling"],
    [event(9, { type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }, { cardId: oak, from: "clearing" }] }), "draws 2 cards"],
    [event(9, { type: "cave", count: 1, from: "hand" }), "puts 1 card in the cave"]
  ])("%#", (moment, words) => expect(describe(moment, base)).toBe(`${name} ${words}`));

  it("says when time ran out, and nothing about a hidden card", () => {
    expect(describe(draw(9, "budi", "time"), base)).toBe(`Time is up. ${name} draws 1 card`);
  });

  it("gives the storm the most time, and less to whoever wants no motion", () => {
    expect([plant("t1"), draw(9), winter(9, 1), winter(9, 3), event(9, { type: "reveal", cardId: oak })].map((moment) => sceneMs(moment, false))).toEqual([4000, 3000, 4000, 6000, 1000]);
    expect(sceneMs(winter(9, 3), true)).toBe(1500);
    expect(landingMs(plant("t1"), true)).toBe(0);
  });
});
