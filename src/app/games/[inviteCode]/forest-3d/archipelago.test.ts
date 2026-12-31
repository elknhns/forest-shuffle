import { describe, expect, it } from "vitest";

import { berthsFor } from "./archipelago";
import { biomeOf } from "./biomes";
import { WIDEST } from "./outline";

describe("the archipelago", () => {
  it.each([[[12, 12]], [[12, 31]], [[12, 20, 33]], [[31, 12, 31, 12]], [[14, 30, 18, 25, 31]]])("keeps the canyon open between islands of %j", (radii) => {
    const berths = berthsFor(radii);
    berths.forEach((a, first) =>
      berths.slice(first + 1).forEach((b, offset) => {
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((radii[first] + radii[first + 1 + offset]) * WIDEST + 2);
      })
    );
  });

  it("turns the back of every island to the clearing", () => {
    for (const { x, z, rotation } of berthsFor([12, 15, 20])) {
      expect(Math.sin(rotation) * x + Math.cos(rotation) * z).toBeCloseTo(Math.hypot(x, z));
    }
  });

  it("leaves a single island in the middle", () => {
    expect(berthsFor([20])).toEqual([{ x: 0, z: 0, rotation: 0 }]);
  });

  it.each([1, 2, 3, 4, 5])("leaves room for the middle island between %i players", (count) => {
    const berths = berthsFor(Array.from({ length: count }, () => 12), 7);
    expect(berths).toHaveLength(count);
    berths.forEach(({ x, z }) => expect(Math.hypot(x, z)).toBeGreaterThan((7 + 12) * WIDEST));
  });

  it("puts everybody at the distance that is asked for", () => {
    berthsFor([12, 30, 18], 7, 24).forEach(({ x, z }) => expect(Math.hypot(x, z)).toBeCloseTo(24));
  });

  it("gives players the same colours in the meadow, on other ground", () => {
    [0, 1, 2, 3, 4].forEach((seat) => {
      const [canyon, meadow] = [biomeOf(seat, "OAK-123"), biomeOf(seat, "OAK-123", "meadow")];
      expect(meadow.name).toBe(canyon.name);
      expect(meadow.soil).not.toEqual(canyon.soil);
    });
  });

  it("mixes the colours for every game, the same for everybody in it and without purple", () => {
    const seats = [0, 1, 2, 3, 4, 5, 6];
    const orderOf = (game: string) => seats.map((seat) => biomeOf(seat, game).name).join();
    expect(orderOf("OAK-123")).toBe(orderOf("OAK-123"));
    expect(new Set(["OAK-123", "ELM-456", "FIR-789", "ASH-012"].map(orderOf)).size).toBeGreaterThan(2);
    expect(seats.map((seat) => biomeOf(seat, "OAK-123").name).sort()).toEqual(["blue", "dark green", "light green", "orange", "red", "white", "yellow"]);
  });

  it("gives all five seats their own colours", () => {
    const five = [0, 1, 2, 3, 4].map((seat) => biomeOf(seat, "OAK-123"));
    expect(new Set(five.map(({ color }) => color)).size).toBe(5);
    expect(new Set(five.map(({ soil }) => soil.earth)).size).toBe(5);
    expect(new Set(five.map(({ grass }) => grass.lush)).size).toBe(5);
  });
});
