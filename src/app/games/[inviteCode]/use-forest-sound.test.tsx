// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";
import { useForestSound } from "./use-forest-sound";

const forest = vi.hoisted(() => ({ cue: vi.fn(), season: vi.fn(), spring: vi.fn(), suspense: vi.fn(), greet: vi.fn() }));
vi.mock("../../sound/sound-provider", () => ({ useSound: () => ({ forest, settle: () => () => undefined }) }));

const viewIn = (winterCards: number) => ({ players: [], winterCards }) as unknown as GameView;
const event = (id: number, more: object) => ({ id, version: id, playerId: "ana", ...more }) as EventView;
const quiet = { world: { current: null }, view: viewIn(0) as GameView | null, visitedId: "ana", watching: null as EventView | null, turnedWinter: null, suspense: false, ownTurn: null, spring: false, still: false };
let leave = () => undefined as void;
const listen = (first: Partial<typeof quiet> = {}) => {
  const { rerender, unmount } = renderHook((props: typeof quiet) => useForestSound(props), { initialProps: { ...quiet, ...first } });
  leave = unmount;
  return (next: Partial<typeof quiet>) => rerender({ ...quiet, ...next });
};
const cues = () => forest.cue.mock.calls.map(([cue]) => cue);

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("what is heard in the game", () => {
  it("lets the wind blow when the clearing is cleared, and no card", () => {
    listen()({ watching: event(1, { type: "clear", cards: ["a", "b"] }) });
    expect(cues()).toEqual(["gust"]);
  });

  it("lets the window freeze once, with the second winter card", () => {
    const go = listen({ view: viewIn(1) });
    go({ view: viewIn(2) });
    go({ view: viewIn(2) });
    go({ view: viewIn(3) });
    expect(cues()).toEqual(["freeze"]);
  });

  it("does not freeze again for somebody who comes back to a frozen window", () => {
    listen({ view: null })({ view: viewIn(2) });
    expect(cues()).toEqual([]);
  });

  it("breathes out when a trembling card was nothing", () => {
    const watching = event(1, { type: "draw", cause: "turn", cards: [] });
    const go = listen({ watching });
    go({ watching, suspense: true });
    expect(forest.suspense.mock.calls).toEqual([[true]]);
    go({ watching });
    expect(forest.suspense).toHaveBeenLastCalledWith(false, true);
  });

  it("goes over into the storm without relief after the last winter card", () => {
    const watching = event(1, { type: "draw", cause: "turn", cards: [] });
    const go = listen({ watching });
    go({ watching, suspense: true });
    const storm = event(2, { type: "winter", stage: 3 });
    go({ watching: storm, suspense: true });
    go({ watching: storm });
    expect(forest.suspense).toHaveBeenLastCalledWith(false, false);
  });

  it("lets the strings play from the moment the winner is known until the player leaves the room", () => {
    const go = listen({ view: viewIn(3) });
    expect(forest.spring).not.toHaveBeenCalled();
    go({ view: viewIn(3), spring: true });
    go({ view: viewIn(3), spring: true, visitedId: "budi" });
    expect(forest.spring.mock.calls).toEqual([[true]]);
    leave();
    expect(forest.spring.mock.calls).toEqual([[true], [false]]);
  });
});
