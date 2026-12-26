import { describe, expect, it } from "vitest";

import { species, type SpeciesId } from "../../../../game/engine/cards";
import { TREE_SPACING } from "../../../../game/engine/forest-layout";
import { modelGeometry } from "./models";

describe("3D models", () => {
  it.each([null, ...(Object.keys(species) as SpeciesId[])])("builds %s standing on the ground within its own space", (id) => {
    const geometry = modelGeometry(id);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;

    expect(geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    // A molehill sinks in a little and butterflies hover.
    expect(min.y).toBeGreaterThan(-0.2);
    expect(min.y).toBeLessThan(0.5);
    expect(max.y).toBeGreaterThan(0.1);
    expect(Math.max(max.x, -min.x, max.z, -min.z)).toBeLessThan(TREE_SPACING / 2);
  });

  it("gives every species its own look", () => {
    const looks = (Object.keys(species) as SpeciesId[]).map((id) => {
      const geometry = modelGeometry(id);
      return [geometry.getAttribute("position").array, geometry.getAttribute("color").array].map((values) => values.join()).join("|");
    });
    expect(new Set(looks).size).toBe(looks.length);
  });
});
