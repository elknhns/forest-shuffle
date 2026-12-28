import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { species } from "../../../../../game/engine/cards";
import { flying, TREE_SPACING } from "../../../../../game/engine/forest-layout";
import { detailedModels, modelFor, modelUrl, otherModels, type Detail, type ModelName } from "./catalog";
import { decodeModel } from "./model-file";

const names: ModelName[] = [...Object.values(detailedModels).flat(), ...otherModels];
const hovering = new Set<ModelName>([...[...flying].flatMap((flyer) => detailedModels[flyer]), ...otherModels.filter((name) => name.endsWith("-flying"))]);
const limits: Record<Detail, number> = { near: 90_000, far: 11_000 };

async function stored(name: ModelName, detail: Detail) {
  const file = await readFile(`public${modelUrl(name, detail)}`);
  return decodeModel(new Uint8Array(file).buffer);
}

describe("detailed models", () => {
  it.each(names.flatMap((name) => (["near", "far"] as const).map((detail) => [name, detail] as const)))("has a usable %s model for %s", async (name, detail) => {
    const geometry = await stored(name, detail);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const index = geometry.getIndex()!;

    expect(min.y).toBeGreaterThan(-0.12);
    expect(min.y).toBeLessThan(hovering.has(name) ? 0.35 : 0.05);
    // Crowns of neighbours grow into each other, but no crown hides the trunk of the next tree.
    expect(Math.max(max.x, -min.x, max.z, -min.z)).toBeLessThan(TREE_SPACING * 0.75);
    expect(index.count / 3).toBeLessThan(limits[detail]);
    expect(Array.from(index.array).reduce((most, value) => Math.max(most, value), 0)).toBeLessThan(geometry.getAttribute("position").count);
    for (const attribute of ["position", "normal", "color"]) {
      expect(geometry.getAttribute(attribute).array.every(Number.isFinite)).toBe(true);
    }
  });

  it("covers every species", () => {
    expect(Object.keys(detailedModels).sort()).toEqual(Object.keys(species).sort());
  });

  it("keeps the pose of a card but varies it between cards", () => {
    const poses = Array.from({ length: 12 }, (_, index) => modelFor("european-hare", `hare-${index}`));
    expect(new Set(poses).size).toBe(3);
    expect(modelFor("european-hare", "hare-4")).toBe(poses[4]);
  });
});
