import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { species } from "../../../../../game/engine/cards";
import { flying, TREE_SPACING } from "../../../../../game/engine/forest-layout";
import { detailedModels, modelFor, modelUrl, otherModels, type Detail, type ModelName } from "./catalog";
import { decodeModel } from "./model-file";

const names: ModelName[] = [...Object.values(detailedModels).flat(), ...otherModels];
const hovering = new Set<ModelName>([...[...flying].flatMap((flyer) => detailedModels[flyer]), ...otherModels.filter((name) => name.endsWith("-flying"))]);
const limits: Record<Detail, number> = { near: 90_000, far: 16_000 };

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

  it.each(["linden", "oak", "beech", "sycamore", "horse-chestnut", "birch", "silver-fir", "douglas-fir"] as const)("has no leaf from afar for %s that the detailed one does not turn into", async (name) => {
    const [near, far] = await Promise.all([stored(name, "near"), stored(name, "far")]);
    const [light, crown] = [near.getAttribute("aLight"), far.getAttribute("position")];
    const cell = (x: number, y: number, z: number) => [x, y, z].map((value) => Math.round(value * 50)).join();
    const places = new Set<string>();
    for (let vertex = 0; vertex < light.count; vertex += 1) {
      const [x, y, z] = [light.getX(vertex), light.getY(vertex), light.getZ(vertex)];
      [-0.002, 0.002].forEach((dx) => [-0.002, 0.002].forEach((dy) => [-0.002, 0.002].forEach((dz) => places.add(cell(x + dx, y + dy, z + dz)))));
    }
    // The leaves are the last part of a tree, and most of it.
    const leaves = Array.from({ length: Math.floor(crown.count * 0.5) }, (_, index) => crown.count - 1 - index);
    const strange = leaves.filter((vertex) => !places.has(cell(crown.getX(vertex), crown.getY(vertex), crown.getZ(vertex))));
    expect(strange.length).toBe(0);
  });

  it.each(["linden", "oak", "beech", "sycamore", "horse-chestnut", "birch", "silver-fir", "douglas-fir"] as const)("knows where the bark of %s is, and gives its leaves veins", async (name) => {
    for (const detail of ["near", "far"] as const) {
      const geometry = await stored(name, detail);
      const [grain, position] = [geometry.getAttribute("aGrain"), geometry.getAttribute("position")];
      // The trunk comes first.
      expect(grain.getX(0)).toBeGreaterThan(0.4);
      const leaves = Array.from({ length: grain.count }, (_, vertex) => vertex).filter((vertex) => grain.getX(vertex) < 0);
      expect(leaves.length).toBeGreaterThan(grain.count / 2);
      // All of them lie on the part of the texture that is drawn.
      const place = geometry.getAttribute("aLeaf");
      expect(leaves.filter((vertex) => Math.abs(place.getX(vertex)) > 0.66 || place.getY(vertex) < -0.1 || place.getY(vertex) > 1.14)).toEqual([]);
      const bare = Array.from({ length: grain.count }, (_, vertex) => vertex).filter((vertex) => grain.getX(vertex) > 0);
      expect(bare.length).toBeLessThan(grain.count / 2);
      expect(bare.some((vertex) => position.getY(vertex) < 0.05)).toBe(true);
    }
  });

  it("covers every species", () => {
    expect(Object.keys(detailedModels).sort()).toEqual(Object.keys(species).sort());
  });

  it("shows a card always with the same model", () => {
    expect(modelFor("european-hare", "hare-4")).toBe("hare-sitting");
  });
});
