import { readFileSync } from "node:fs";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { beforeAll, describe, expect, it } from "vitest";

import { eyePairs } from "../den";
import { decodeModel } from "./model-file";

const rock = new Mesh(undefined, new MeshBasicMaterial({ side: DoubleSide }));
const ray = new Raycaster();
const isFree = (from: Vector3, to: Vector3) => {
  ray.set(from, to.clone().normalize());
  return ray.intersectObject(rock).length === 0;
};

describe("the cave", () => {
  beforeAll(async () => {
    rock.geometry = await decodeModel(new Uint8Array(readFileSync("public/models/cave-far.bin")).buffer);
  });

  it("is closed at the back, wherever somebody looks into it", () => {
    let leaks = 0;
    for (let y = 0.1; y < 1.1; y += 0.2) {
      for (let z = -0.8; z <= 0.8; z += 0.2) {
        for (let up = 0; up <= 0.6; up += 0.1) {
          for (let side = -0.9; side <= 0.9; side += 0.15) {
            leaks += isFree(new Vector3(0.55, y, z), new Vector3(-1, up, side)) ? 1 : 0;
          }
        }
      }
    }
    expect(leaks).toBe(0);
  }, 20000);

  it.each([1, 5, 24, 60])("lets the eyes of %i animals be seen from the front and from above", (count) => {
    const eyes = eyePairs(count);
    const seen = (from: Vector3) => eyes.filter(({ x, y, z }) => isFree(new Vector3(x + 0.1, y, z), from)).length;
    expect(seen(new Vector3(1, 0.03, 0))).toBe(count);
    expect(seen(new Vector3(1, 0.45, 0))).toBeGreaterThanOrEqual(count * 0.9);
  });
});
