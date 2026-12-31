import { describe, expect, it } from "vitest";

import { species, type SpeciesId } from "../../../../game/engine/cards";
import { GLANCE, GLANCE_SECONDS, gazeOf, glanceAt, sharedTurn, turnTowards } from "./gaze";
import { jointsOf } from "./limbs";
import { birdBodies } from "./detailed/bird-bodies";

describe("the look at the camera", () => {
  it("begins and ends with what the animal did before", () => {
    expect(glanceAt(0)).toBe(0);
    expect(glanceAt(GLANCE.turns + 1)).toBe(1);
    expect(glanceAt(GLANCE_SECONDS)).toBe(0);
  });

  it("turns the nose to the camera when the eyes are at the front", () => {
    expect(turnTowards(1, 0)).toBeCloseTo(1);
    expect(turnTowards(-2, 0)).toBeCloseTo(-2);
  });

  it("shows the nearer eye when they are at the sides", () => {
    expect(turnTowards(1.2, 0.9)).toBeCloseTo(0.3);
    expect(turnTowards(-1.2, 0.9)).toBeCloseTo(-0.3);
    // From behind it never has to turn all the way.
    expect(Math.abs(turnTowards(Math.PI, 1))).toBeCloseTo(Math.PI - 1);
  });

  it("leaves to the body what the neck cannot do", () => {
    expect(sharedTurn(0.5, 1.2)).toEqual({ neck: 0.5, body: 0 });
    const far = sharedTurn(-2, 1.2);
    expect(far.neck).toBeCloseTo(-1.2);
    expect(far.body).toBeCloseTo(-0.8);
    expect(sharedTurn(3, 1, 0.5).body).toBeCloseTo(0.5);
  });

  it("is left out by those that do not use their eyes", () => {
    const blind = (Object.keys(species) as SpeciesId[]).filter((id) => species[id].tags.some((tag) => ["bat", "insect", "plant", "mushroom", "tree"].includes(tag)));
    expect([...blind, "mole"].filter((id) => id in gazeOf)).toEqual([]);
  });

  it("knows where every other neck bends", () => {
    for (const [id, { neck, head }] of Object.entries(gazeOf)) {
      expect(id in jointsOf || id in birdBodies || (neck && head && head[0] > neck[0]), id).toBeTruthy();
    }
  });
});
