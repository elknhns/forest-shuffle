import { describe, expect, it } from "vitest";

import { cardFace, getCard, sides } from "./engine/cards";
import { canOccupy } from "./engine/forest";
import { seededRandom } from "./engine/testing";
import { growingForest } from "./random-forest";

describe("growing forest", () => {
  it.each([1, 2, 3])("adds cards one at a time and never uses one twice (%i)", (seed) => {
    const stages = growingForest(40, seededRandom(seed));
    const cardsIn = (forest: (typeof stages)[number]) => forest.flatMap((tree) => [tree.cardId, ...Object.values(tree.slots).flat()]);

    expect(stages).toHaveLength(40);
    expect(stages.at(-1)).toHaveLength(14);
    stages.slice(1).forEach((forest, index) => {
      expect(cardsIn(forest)).toEqual(expect.arrayContaining(cardsIn(stages[index])));
      expect(cardsIn(forest).length - cardsIn(stages[index]).length).toBeLessThanOrEqual(1);
    });
    const cards = cardsIn(stages.at(-1)!);
    expect(new Set(cards).size).toBe(cards.length);
  });

  it("only shares a spot where the rules allow it", () => {
    for (const tree of growingForest(60, seededRandom(5)).at(-1)!) {
      for (const side of sides) {
        tree.slots[side].forEach((cardId, index, all) => {
          const before = { slots: { ...tree.slots, [side]: all.slice(0, index) } };
          expect(canOccupy(before, side, cardFace(getCard(cardId), side)!.species)).toBe(true);
        });
      }
    }
  });
});
