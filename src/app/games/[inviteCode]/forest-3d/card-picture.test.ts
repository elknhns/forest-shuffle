import { describe, expect, it } from "vitest";

import { CARD, cardShape } from "./card-picture";

describe("the light and the rim around a card", () => {
  it("has round corners that keep the same distance from the card everywhere", () => {
    const round = 0.08;
    for (const wider of [0.18, 0.34]) {
      const { position } = cardShape(wider).attributes;
      const away = Array.from({ length: position.count }, (_, index) => {
        const [x, y] = [Math.abs(position.getX(index)), Math.abs(position.getY(index))];
        // How far outside of the card itself, whose corners are round too.
        return Math.hypot(Math.max(0, x - (CARD.width / 2 - round)), Math.max(0, y - (CARD.height / 2 - round))) - round;
      });
      away.forEach((distance) => expect(distance).toBeCloseTo(wider / 2));
      expect(position.count).toBeGreaterThan(20);
    }
  });
});
