import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { baseCards, saplingImage, species, type CardFace } from "./cards";

const faces: CardFace[] = baseCards.flatMap((card) =>
  card.kind === "tree" ? [card.face] : card.kind === "split" ? Object.values(card.faces) : []
);

describe("base card data", () => {
  it("has the 66 trees, 44 left/right cards and 48 top/bottom cards of the base game", () => {
    expect(baseCards.filter((card) => card.kind === "tree")).toHaveLength(66);
    expect(baseCards.filter((card) => card.kind === "split" && card.axis === "horizontal")).toHaveLength(44);
    expect(baseCards.filter((card) => card.kind === "split" && card.axis === "vertical")).toHaveLength(48);
    expect(new Set(baseCards.map(({ id }) => id)).size).toBe(158);
  });

  it.each(Object.entries(species))("has as many copies of %s as its card says", (id, definition) => {
    expect(faces.filter((face) => face.species === id)).toHaveLength(definition.copies);
  });

  it("has artwork for every card", () => {
    const missing = [saplingImage, ...faces.map(({ image }) => image)].filter(
      (image) => !existsSync(join(process.cwd(), "public", image))
    );
    expect([...new Set(missing)]).toEqual([]);
  });
});
