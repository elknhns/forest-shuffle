// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";
import { useTurnHolder } from "./use-turn-holder";

const turnOf = (currentPlayerId: string, more: Partial<GameView> = {}) => ({ status: "active", choosing: [], currentPlayerId, ...more }) as unknown as GameView;
const drawBy = (playerId: string) => ({ id: 1, version: 2, playerId, type: "draw", cause: "turn", cards: [] }) as EventView;

describe("useTurnHolder", () => {
  it("leaves the turn with the player who is watched until the last scene is over", () => {
    type Props = { view: GameView; watching: EventView | null; busy: boolean };
    const { result, rerender } = renderHook(({ view, ...rest }: Props) => useTurnHolder(view, rest), { initialProps: { view: turnOf("ann"), watching: null, busy: false } as Props });
    expect(result.current).toBe("ann");
    // The rules have already passed the turn on to Bob, but the scene has not begun yet.
    rerender({ view: turnOf("bob"), watching: null, busy: true });
    expect(result.current).toBe("ann");
    rerender({ view: turnOf("bob"), watching: drawBy("ann"), busy: true });
    expect(result.current).toBe("ann");
    rerender({ view: turnOf("bob"), watching: null, busy: false });
    expect(result.current).toBe("bob");
  });

  it("follows the turns of several others that are watched in a row", () => {
    const { result, rerender } = renderHook(({ watching }: { watching: EventView | null }) => useTurnHolder(turnOf("ann"), { watching, busy: true }), { initialProps: { watching: drawBy("bob") as EventView | null } });
    expect(result.current).toBe("bob");
    rerender({ watching: null });
    expect(result.current).toBe("bob");
    rerender({ watching: drawBy("cleo") });
    expect(result.current).toBe("cleo");
  });

  it("belongs to nobody before the first turn, while cards are dealt and after the game", () => {
    const holder = (view: GameView | null, watching: EventView | null = null) => renderHook(() => useTurnHolder(view, { watching, busy: watching !== null })).result.current;
    expect(holder(null)).toBeNull();
    expect(holder(turnOf("ann", { choosing: ["bob"] }))).toBeNull();
    expect(holder(turnOf("ann"), { id: 1, version: 1, playerId: "ann", type: "deal", hands: [] })).toBeNull();
    expect(holder(turnOf("ann", { status: "finished" }))).toBeNull();
  });
});
