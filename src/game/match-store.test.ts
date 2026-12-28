import { describe, expect, it } from "vitest";

import { applyAction } from "./engine/engine";
import { cardPicker, testGame } from "./engine/testing";
import { sceneSeconds, secondsForTurn } from "./match-store";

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
  it("runs on within a turn", () => {
    expect(secondsForTurn({ ...limited, turn: "same" })).toBe(12);
  });
  it("stops without a limit and after the game", () => {
    expect(secondsForTurn({ ...limited, limit: null, turn: "next" })).toBeNull();
    expect(secondsForTurn({ ...limited, active: false, turn: "next" })).toBeNull();
  });
});
