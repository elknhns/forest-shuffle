// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EventView } from "../../../game/engine/events";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame, type GameView } from "../../../game/engine/view";
import { landingMs, sceneMs, STORM } from "../../../game/scene-time";
import { useMoments } from "./use-moments";

const pick = cardPicker();
const trees = [1, 2, 3, 4, 5].map((index) => testTree(`t${index}`, pick.tree("oak")));
const start = viewGame(testGame(), "budi");
/** After this many trees, each planted in a version of its own. */
const after = (count: number, more: Partial<GameView> = {}): GameView => ({
  ...viewGame(testGame({ version: count }, [], trees.slice(0, count)), "budi"),
  events: trees.slice(0, count).map(({ id, cardId }, index): EventView => ({ id: index + 1, version: index + 1, playerId: "ana", type: "plant", cardId, as: "tree", treeId: id })),
  ...more
});

const play = vi.fn<(event: EventView, ms: number) => Promise<void>>();
const linger = vi.fn();
const done = vi.fn();
let finish: () => void;
let hidden = false;
beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  play.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

const watch = (view: GameView, ready = true, strict = false) =>
  renderHook((props: { view: GameView; ready: boolean }) => useMoments(props.view, { ready: props.ready, still: false, play, linger, done }), { initialProps: { view, ready }, wrapper: strict ? StrictMode : undefined });
const forest = ({ current }: { current: ReturnType<typeof useMoments> }) => current.shown!.players[0].forest.length;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const end = () => act(async () => finish());

describe("watching moments", () => {
  it("shows the tree once its card has landed, and calls everybody back after the scene", async () => {
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(1), ready: true });
    expect(result.current.watching?.id).toBe(1);
    expect(play).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), sceneMs(after(1).events[0], false));
    expect(forest(result)).toBe(0);
    await pass(landingMs(after(1).events[0], false));
    expect(forest(result)).toBe(1);
    expect(done).not.toHaveBeenCalled();
    await end();
    expect(result.current.watching).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
    await pass(9000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("keeps hidden points hidden until the last scene is over", async () => {
    const { result, rerender } = watch({ ...start, version: 0, players: start.players.map((player) => ({ ...player, score: null })) });
    rerender({ view: after(1, { status: "finished" }), ready: true });
    const scores = () => result.current.shown!.players.map(({ score }) => score);
    expect(scores()).toEqual([null, null]);
    await pass(landingMs(after(1).events[0], false));
    expect(scores()).toEqual([null, null]);
    await end();
    expect(scores()).not.toContain(null);
  });

  it("does not end between two scenes, so nobody is sent back and forth", async () => {
    const states: boolean[] = [];
    const { rerender } = renderHook(({ view }: { view: GameView }) => {
      const { playing } = useMoments(view, { ready: true, still: false, play, linger, done });
      states.push(playing);
    }, { initialProps: { view: { ...start, version: 0 } } });
    rerender({ view: after(2) });
    await end();
    await end();
    // Not before, then without a break until the end.
    expect(states.filter((playing, index) => playing !== states[index - 1])).toEqual([false, true, false]);
    expect(play).toHaveBeenCalledTimes(2);
  });

  describe("while somebody else picks their second card", () => {
    const first = () => after(1, { pending: { type: "draw-second" } });

    it("waits there, and goes home after that card", async () => {
      const { result, rerender } = watch({ ...start, version: 0 });
      rerender({ view: first(), ready: true });
      await end();
      expect(result.current).toMatchObject({ watching: null, playing: true });
      expect(linger).toHaveBeenCalledTimes(1);
      // Somebody joins the chat, or the clock is read again.
      rerender({ view: { ...first() }, ready: true });
      await pass(20_000);
      expect(result.current.playing).toBe(true);
      expect(done).not.toHaveBeenCalled();
      rerender({ view: after(2), ready: true });
      expect(result.current.watching?.id).toBe(2);
      await end();
      expect(done).toHaveBeenCalledTimes(1);
      expect(result.current.playing).toBe(false);
    });

    it("goes home at once when the viewer turns to something else", async () => {
      const { result, rerender } = watch({ ...start, version: 0 });
      rerender({ view: first(), ready: true });
      act(() => result.current.leave());
      await end();
      expect(result.current.playing).toBe(true);
      act(() => result.current.leave());
      expect(result.current.playing).toBe(false);
      expect(done).toHaveBeenCalledTimes(1);
    });

    it("goes home when the turn ends without a second card", async () => {
      const { rerender } = watch({ ...start, version: 0 });
      rerender({ view: first(), ready: true });
      await end();
      rerender({ view: after(1, { version: 2 }), ready: true });
      expect(done).toHaveBeenCalledTimes(1);
    });

    it("does not hold back the player who is drawing", async () => {
      const { result, rerender } = watch({ ...start, version: 0 });
      rerender({ view: { ...first(), viewerId: "ana" }, ready: true });
      await end();
      expect(result.current.playing).toBe(false);
      expect(linger).not.toHaveBeenCalled();
      expect(done).toHaveBeenCalledTimes(1);
    });
  });

  it("plays one after another, also what arrives meanwhile", async () => {
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(1), ready: true });
    rerender({ view: after(3), ready: true });
    expect(play).toHaveBeenCalledTimes(1);
    for (const id of [2, 3]) {
      await end();
      expect(result.current.watching?.id).toBe(id);
      expect(forest(result)).toBe(id - 1);
      expect(done).not.toHaveBeenCalled();
    }
    await end();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("keeps the points and the game going until the last scene is over", async () => {
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(1, { status: "finished" }), ready: true });
    await pass(3000);
    expect(result.current.shown.status).toBe("active");
    expect(result.current.shown.players[0].score?.total).toBe(start.players[0].score?.total);
    await end();
    expect(result.current.shown).toEqual(after(1, { status: "finished" }));
  });

  it("ends the game behind the last storm, before the storm is over", async () => {
    const storm: EventView = { id: 1, version: 1, playerId: "ana", type: "winter", stage: 3 };
    const over = after(1, { status: "finished", events: [storm] });
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: over, ready: true });
    await pass(STORM.whiteBy - 100);
    expect(result.current.shown.status).toBe("active");
    await pass(400);
    expect(result.current.shown.status).toBe("finished");
    expect(result.current.watching?.type).toBe("winter");
    expect(done).not.toHaveBeenCalled();
  });

  it("continues when a scene never ends", async () => {
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(1), ready: true });
    await pass(sceneMs(after(1).events[0], false) + 900);
    expect(result.current.watching).not.toBeNull();
    await pass(200);
    expect(result.current.watching).toBeNull();
  });

  it("continues when a scene fails", async () => {
    play.mockRejectedValue(new Error("lost"));
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(2), ready: true });
    await pass(10);
    expect(result.current.watching).toBeNull();
    expect(forest(result)).toBe(2);
  });

  it("shows the present at once after the tab was hidden", async () => {
    const { result, rerender } = watch({ ...start, version: 0 });
    rerender({ view: after(3), ready: true });
    hidden = true;
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current.watching).toBeNull();
    expect(forest(result)).toBe(3);
    expect(done).toHaveBeenCalled();
    rerender({ view: after(4), ready: true });
    expect(forest(result)).toBe(4);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("waits with the first scene until the world can be seen", async () => {
    const { result, rerender } = watch(after(2), false);
    expect(play).not.toHaveBeenCalled();
    expect(forest(result)).toBe(1);
    rerender({ view: after(2), ready: true });
    expect(play).toHaveBeenCalledTimes(1);
    await end();
    expect(forest(result)).toBe(2);
  });

  it("also works when effects run twice", async () => {
    const { result } = watch(after(1), true, true);
    await end();
    expect(result.current.watching).toBeNull();
    expect(done).toHaveBeenCalled();
  });
});
