import { describe, expect, it } from "vitest";

import { secondsForTurn } from "./match-store";

describe("the clock of a turn", () => {
  const limited = { limit: 60, left: 12, active: true };
  it("gives a turn after a move five seconds more, because everybody watches that move first", () => {
    expect(secondsForTurn({ ...limited, turn: "next" })).toBe(65);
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
