import { describe, expect, it } from "vitest";

import { earnsBonus } from "./engine/cards";
import { applyAction } from "./engine/engine";
import { playOptions } from "./engine/options";
import type { GameAction, GameState } from "./engine/state";
import { viewGame } from "./engine/view";
import { askedOptions, isAsked, isLearners, LEARNER, LESSONS, nextMove, playNeighbour, startTutorial } from "./tutorial";

/** Plays the whole story, paying for the Beech with the spare card of this number. */
function tell(spare: number) {
  const told: GameState[] = [startTutorial("Ana")];
  for (let state = told[0]; state.status === "active"; told.push(state)) {
    const move = nextMove(state.version);
    if (!isLearners(move)) {
      const next = playNeighbour(state);
      expect(next.version).toBe(state.version + 1);
      state = next;
      continue;
    }
    const view = viewGame(state, LEARNER);
    let action: GameAction;
    if (move.take) {
      action = { type: "draw", from: [move.take] };
    } else {
      const { cardId, payment } = move.play!;
      // The table offers exactly one way.
      const open = view.hand.flatMap((held) => askedOptions(playOptions(view, held), held, move).filter(({ blocked }) => !blocked).map((option) => ({ held, option })));
      expect(open).toHaveLength(1);
      const [{ held, option }] = open;
      expect(held).toBe(cardId);
      expect(payment.every((paid) => view.hand.includes(paid))).toBe(true);
      const paid = option.cost === 1 ? [payment[spare]] : payment.slice(0, option.cost);
      action = { type: "play", cardId, as: option.as, treeId: option.treeIds?.[0], payment: paid };
    }
    expect(isAsked(move, action)).toBe(true);
    state = applyAction(state, LEARNER, action);
  }
  return told;
}

describe("the tutorial", () => {
  it.each([0, 1])("goes by the real rules from the first card to the third winter, whatever pays for the Beech (%i)", (spare) => {
    const told = tell(spare);
    const end = told.at(-1)!;
    expect(end).toMatchObject({ status: "finished", winterCards: 3 });
    expect(nextMove(end.version)).toBeNull();
    const [mine, theirs] = viewGame(end, LEARNER).players;
    expect(mine.score!.total).toBeGreaterThan(theirs.score!.total);
    // What paid for the Beech is picked up by the neighbour.
    const paid = nextMove(4);
    expect(isLearners(paid) && end.players[1].hand).toContain(isLearners(paid) && paid.play!.payment[spare]);
  });

  it("earns the bonus that it talks about", () => {
    const move = nextMove(9);
    expect(isLearners(move) && earnsBonus("oak", move.play!.payment)).toBe(true);
    const [before, after] = tell(0).slice(8, 10);
    expect(before.players[before.currentPlayer].id).toBe(LEARNER);
    expect(after.players[after.currentPlayer].id).toBe(LEARNER);
    expect(after.turn).toBe(before.turn + 1);
  });

  it("uses every card once and counts its lessons", () => {
    const { deck, clearing, players } = startTutorial("Ana");
    const all = [...deck, ...clearing, ...players.flatMap(({ hand }) => hand)];
    expect(new Set(all).size).toBe(all.length);
    const lessons = Array.from({ length: 11 }, (_, index) => nextMove(index + 1)!.lesson);
    expect([...new Set(lessons)]).toEqual(Array.from({ length: LESSONS }, (_, index) => index + 1));
  });

  it("refuses everything else", () => {
    expect(isAsked(nextMove(1), { type: "draw", from: ["deck"] })).toBe(false);
    expect(isAsked(nextMove(4), { type: "play", cardId: "beech-1", as: "tree", payment: ["tb-5"] })).toBe(false);
    expect(isAsked(nextMove(3), { type: "draw", from: ["deck"] })).toBe(false);
  });
});
