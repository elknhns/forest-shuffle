import { describe, expect, it, vi } from "vitest";

import { applyAction, createGame } from "./engine/engine";
import { cardPicker, seededRandom, testGame } from "./engine/testing";
import { isBotReady, isEverybodyReady, moveOfBot, sceneSeconds, secondsForTurn } from "./match-store";

describe("the clock of a turn", () => {
  const limited = { limit: 60, left: 12, active: true, scenes: 0 };
  it("gives time back for whatever everybody watches first", () => {
    expect(secondsForTurn({ ...limited, turn: "next", scenes: 5 })).toBe(65);
    expect(secondsForTurn({ ...limited, turn: "same", scenes: 5 })).toBe(17);
  });
  it("knows how long the scenes of a move are", () => {
    const pick = cardPicker();
    const [linden, oak] = [pick.tree("linden"), pick.tree("oak")];
    const planted = applyAction(testGame({}, [linden, oak]), "ana", { type: "play", cardId: linden, as: "tree", payment: [oak] });
    expect(sceneSeconds(testGame())).toBe(0);
    expect(sceneSeconds(planted)).toBeGreaterThan(9);
    expect(sceneSeconds(planted)).toBeLessThan(13);
  });
  it("does not lengthen the first turn", () => {
    expect(secondsForTurn({ ...limited, left: null, turn: "first" })).toBe(60);
  });
  it("begins after the cards were dealt", () => {
    const seconds = sceneSeconds(createGame([{ id: "ana", name: "Ana" }, { id: "budi", name: "Budi" }], seededRandom(3)));
    expect(seconds).toBeGreaterThan(3);
    expect(seconds).toBeLessThan(12);
  });
  it("runs on within a turn", () => {
    expect(secondsForTurn({ ...limited, turn: "same" })).toBe(12);
  });
  it("stops without a limit and after the game", () => {
    expect(secondsForTurn({ ...limited, limit: null, turn: "next" })).toBeNull();
    expect(secondsForTurn({ ...limited, active: false, turn: "next" })).toBeNull();
  });
});

describe("the turn of a bot", () => {
  const game = { status: "active" as const, state: testGame(), bot_turn: true, seconds_since: 1 };
  it("begins once everybody has watched the last move", () => {
    const pick = cardPicker();
    const planted = applyAction(testGame({}, [pick.tree("birch")]), "ana", { type: "play", cardId: "birch-1", as: "tree", payment: [] });
    expect(isBotReady(game)).toBe(true);
    expect(isBotReady({ ...game, state: planted, seconds_since: sceneSeconds(planted) })).toBe(false);
    expect(isBotReady({ ...game, state: planted, seconds_since: sceneSeconds(planted) + 1 })).toBe(true);
  });
  it("is nobody else's, and never comes after the game", () => {
    expect(isBotReady({ ...game, bot_turn: false })).toBe(false);
    expect(isBotReady({ ...game, status: "finished" })).toBe(false);
  });
  it("waits until everybody has chosen their first cards", () => {
    expect(isBotReady({ ...game, state: testGame({ choosing: ["budi"] }) })).toBe(false);
    expect(isBotReady({ ...game, state: testGame({ choosing: [] }) })).toBe(true);
  });
  it("makes one move, and passes rather than getting stuck", () => {
    const { state, action } = moveOfBot(testGame(), "ana");
    expect(action).toEqual({ type: "draw", from: ["deck"] });
    expect(state.drawing).toBe(true);

    const complaint = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const passed = moveOfBot(testGame(), "ana", () => ({ type: "done" }));
    expect(passed.action).toBeNull();
    expect(passed.state.currentPlayer).toBe(1);
    expect(complaint).toHaveBeenCalled();
    complaint.mockRestore();
  });
});

describe("the start of a game", () => {
  const [ready, waiting, bot] = [{ is_bot: false, is_ready: true }, { is_bot: false, is_ready: false }, { is_bot: true, is_ready: false }];
  it("needs two players, all of them ready, and never waits for a bot", () => {
    expect(isEverybodyReady([ready])).toBe(false);
    expect(isEverybodyReady([ready, waiting])).toBe(false);
    expect(isEverybodyReady([ready, bot])).toBe(true);
    expect(isEverybodyReady([ready, ready, bot])).toBe(true);
  });
});
