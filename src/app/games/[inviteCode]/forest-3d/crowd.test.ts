import { BoxGeometry, InstancedMesh, Object3D } from "three";
import { describe, expect, it } from "vitest";

import { TREE_SPACING } from "../../../../game/engine/forest-layout";
import { createCrowd, salamanderAt, type Strayed } from "./crowd";
import type { Place } from "./motion";

const place: Place = { room: { out: 0.76, aside: 0.8 }, height: 0, seed: 0.37 };
const home: Strayed = { out: 0, up: 0, aside: 0, turn: 0, tilt: 0, since: 0, coming: 1, place };

describe("a group of salamanders", () => {
  it("wanders around beside the first one, each on its own, and stays at its tree", () => {
    const paths = [0, 1, 2, 3].map((index) => Array.from({ length: 600 }, (_, step) => salamanderAt(index, step / 5, place)));
    for (const path of paths) {
      expect(path.some(({ stride = 0 }) => stride > 0.5)).toBe(true);
      expect(path.some(({ stride = 0 }) => stride === 0)).toBe(true);
      path.forEach(({ x, z, y }) => {
        expect(1.05 + x).toBeLessThan(TREE_SPACING / 2);
        expect(Math.hypot(1.05 + x, z)).toBeGreaterThan(0.4);
        expect(y).toBeGreaterThanOrEqual(0);
      });
    }
    expect(paths[0].some(({ stride }, step) => (stride ?? 0) > 0.5 && paths[1][step].stride === 0)).toBe(true);
  });

  it("does not throw away the model that the whole forest shares", () => {
    const model = new BoxGeometry();
    let thrownAway = 0;
    model.addEventListener("dispose", () => (thrownAway += 1));
    const crowd = createCrowd("fire-salamander", new Object3D(), 0.37)!;
    crowd.update(model, 1, 0, true, home);
    const { mesh } = crowd;
    expect(mesh).toBeInstanceOf(InstancedMesh);
    expect(mesh.count).toBeGreaterThanOrEqual(3);
    expect(mesh.geometry.getAttribute("position")).toBe(model.getAttribute("position"));
    const own = mesh.geometry;
    crowd.dispose();
    expect(Object.keys(own.attributes)).toEqual(["aGait"]);
    expect(thrownAway).toBe(0);
    expect(model.getAttribute("position")).toBeTruthy();
  });
});
