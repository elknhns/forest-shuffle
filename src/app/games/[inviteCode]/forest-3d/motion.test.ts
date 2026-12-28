import { describe, expect, it } from "vitest";

import { species, treeSpecies, type SpeciesId } from "../../../../game/engine/cards";
import { flying, TREE_SPACING } from "../../../../game/engine/forest-layout";
import { arrivalAt, arrivalTime, motions, poseAt, type Place, type Pose } from "./motion";

const ids = Object.keys(species) as SpeciesId[];
const STEP = 1 / 30;
const minutes = 3;
const placeOf = (id: SpeciesId, seed = 0.37): Place => {
  const kind = motions[id].kind;
  return kind === "perch" ? { room: { out: 0.81, aside: 0.8 }, height: 1.96, seed } : { room: { out: 0.76, aside: 0.8 }, height: kind === "hover" ? 1.4 : 0, seed };
};
const film = (id: SpeciesId, place = placeOf(id)): Pose[] => Array.from({ length: (minutes * 60) / STEP }, (_, frame) => poseAt(motions[id], place, frame * STEP));
const moved = (a: Pose, b: Pose) => Math.hypot(a.out - b.out, a.up - b.up, a.aside - b.aside);
const turned = (a: Pose, b: Pose) => Math.abs(Math.atan2(Math.sin(a.turn - b.turn), Math.cos(a.turn - b.turn)));
const atHome = (pose: Pose) => Math.hypot(pose.out, pose.aside) < 0.2;

describe("how the forest moves", () => {
  it.each(ids)("moves %s smoothly and never far from its place", (id) => {
    const place = placeOf(id);
    const poses = film(id, place);
    const most = (value: (pose: Pose, before: Pose) => number) => poses.reduce((highest, pose, index) => Math.max(highest, value(pose, poses[Math.max(0, index - 1)])), -Infinity);

    expect(poses.every((pose) => Object.values(pose).every((value) => typeof value === "boolean" || Number.isFinite(value)))).toBe(true);
    expect(most((pose) => Math.hypot(pose.out, pose.aside))).toBeLessThan(TREE_SPACING / 2 - 0.4);
    expect(most((pose) => -pose.out)).toBeLessThan(0.01);
    expect(most((pose) => -(place.height + pose.up))).toBeLessThan(0.001);
    expect(most(moved)).toBeLessThan(0.16);
    expect(most(turned)).toBeLessThan(0.55);
  });

  it("keeps plants rooted", () => {
    for (const id of [...treeSpecies, "fly-agaric", "tree-ferns"] as SpeciesId[]) {
      expect(film(id).every((pose) => moved(pose, poseAt(motions[id], placeOf(id), 0)) === 0)).toBe(true);
    }
  });

  it("lets animals walk away, rest and come back", () => {
    for (const id of ["wolf", "red-deer", "european-hare", "stag-beetle"] as const) {
      const poses = film(id);
      expect(poses.some((pose) => !atHome(pose))).toBe(true);
      const resting = poses.filter((pose, index) => index > 0 && moved(pose, poses[index - 1]) < 1e-6).length / poses.length;
      expect(resting).toBeGreaterThan(0.3);
      expect(poses.filter(atHome).length).toBeGreaterThan(poses.length * 0.2);
    }
  });

  it("lets birds and butterflies sit, fly and land on the ground", () => {
    for (const id of ["chaffinch", "peacock-butterfly"] as const) {
      const poses = film(id);
      expect(poses.some((pose) => !pose.airborne && atHome(pose))).toBe(true);
      expect(poses.some((pose) => pose.airborne && !atHome(pose))).toBe(true);
      expect(poses.some((pose) => !pose.airborne && placeOf(id).height + pose.up < 0.05)).toBe(true);
    }
  });

  it("opens and closes wings little by little, and only changes models while they are folded", () => {
    for (const id of ["chaffinch", "goshawk", "tawny-owl"] as const) {
      const poses = film(id);
      poses.slice(1).forEach((pose, index) => {
        const before = poses[index];
        expect(Math.abs(pose.fold - before.fold)).toBeLessThan(0.2);
        if (pose.airborne !== before.airborne) {
          expect(Math.min(pose.fold, before.fold)).toBeGreaterThan(0.95);
          expect(Math.max(pose.flap, before.flap)).toBeLessThan(0.05);
        }
      });
      expect(poses.some(({ fold, flap }) => fold === 0 && flap === 1)).toBe(true);
    }
  });

  it("holds the wings of a butterfly flat between sitting and flying", () => {
    const poses = film("peacock-butterfly");
    const changes = poses.filter((pose, index) => index > 0 && pose.airborne !== poses[index - 1].airborne);
    expect(changes.length).toBeGreaterThan(2);
    changes.forEach(({ flap }) => expect(flap).toBeLessThan(0.05));
  });

  it("never lets go of the air for bats and other hovering species", () => {
    for (const id of flying) {
      expect(film(id).every((pose) => pose.airborne)).toBe(true);
    }
  });

  it("keeps dwellers of a crowded tree in their own places", () => {
    const poses = film("european-hare", { room: { out: 0.2, aside: 0.25 }, height: 0, seed: 0.2 });
    expect(poses.every((pose) => pose.out === 0 && pose.aside === 0)).toBe(true);
  });

  it("does not move two hares in step", () => {
    const [one, other] = [0.2, 0.7].map((seed) => film("european-hare", placeOf("european-hare", seed)).findIndex((pose) => pose.out > 0.1));
    expect(Math.abs(one - other)).toBeGreaterThan(10);
  });
});

describe("how something new arrives", () => {
  it.each(ids)("brings %s in smoothly and leaves it in its place", (id) => {
    const place = placeOf(id);
    const time = arrivalTime(motions[id]);
    const first = arrivalAt(motions[id], place, 0);
    // Nothing pops up out of nowhere: it starts tiny, or below the ground.
    expect(first.high < 0.01 || first.pose.up < -0.5).toBe(true);
    const last = arrivalAt(motions[id], place, time - 0.001);
    const settled = arrivalAt(motions[id], place, time);
    expect(settled).toMatchObject({ done: true, across: 1, high: 1 });
    expect(moved(last.pose, settled.pose)).toBeLessThan(0.05);
    expect(turned(last.pose, settled.pose)).toBeLessThan(0.05);
    expect(last.high).toBeCloseTo(1, 1);
  });

  it("walks animals in and flies birds in", () => {
    const early = (id: SpeciesId) => arrivalAt(motions[id], placeOf(id), 0.6).pose;
    expect(early("wolf").out).toBeGreaterThan(0.8);
    expect(early("wolf").stride).toBeGreaterThan(0);
    expect(early("bullfinch")).toMatchObject({ airborne: true });
    expect(early("bullfinch").up).toBeGreaterThan(0.5);
  });
});
