import { describe, expect, it } from "vitest";

import { testGame } from "../../../game/engine/testing";
import { viewGame, type PlayerView } from "../../../game/engine/view";
import { count, countAt, verdict } from "./count-timeline";

const scores = [{ cave: 3, trees: 18, above: 9, below: 12, beside: 22 }, { cave: 2, trees: 16, above: 14, below: 10, beside: 19 }, { cave: 0, trees: 0, above: 0, below: 0, beside: 0 }];
const player = (name: string, total: number) => ({ ...viewGame(testGame(), null).players[0], id: name, name, score: { total, groups: null } }) as PlayerView;

describe("the timeline of the final count", () => {
  it("ends on every player's real total", () => {
    expect(countAt(count.winner, scores).totals).toEqual([64, 61, 0]);
    expect(countAt(count.table, scores).totals).toEqual([64, 61, 0]);
  });

  it("goes through the groups, with a pause before the last one", () => {
    const at = (seconds: number) => { const { phase, group } = countAt(seconds, scores); return group ?? phase; };
    expect([0, 2.5, 5.5, 8.5, 11.5, 14.5, 15.6, 19.4, 23.4].map(at)).toEqual(["opening", "cave", "trees", "above", "below", "pause", "beside", "winner", "table"]);
  });

  it("counts the last group more slowly", () => {
    expect(countAt(count.last + 1.5, scores).share.beside).toBeLessThan(countAt(count.first + 1.5, scores).share.cave);
  });

  it("never counts backwards", () => {
    let before = [0, 0, 0];
    for (let seconds = 0; seconds < 24; seconds += 0.05) {
      const { totals } = countAt(seconds, scores);
      totals.forEach((total, seat) => expect(total).toBeGreaterThanOrEqual(before[seat]));
      before = totals;
    }
  });

  it("names the winner and the lead, and shares a win", () => {
    expect(verdict([player("Birch", 61), player("Elm", 64)])).toEqual({ title: "Elm wins", lead: "64 points, 3 ahead of Birch" });
    expect(verdict([player("Elm", 5), player("Fox", 2), player("Birch", 5)])).toEqual({ title: "Elm and Birch win", lead: "5 points each" });
  });
});
