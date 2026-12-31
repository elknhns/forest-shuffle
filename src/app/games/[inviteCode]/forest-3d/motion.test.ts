import { describe, expect, it } from "vitest";

import { species, treeSpecies, type SpeciesId } from "../../../../game/engine/cards";
import { flying, TREE_SPACING } from "../../../../game/engine/forest-layout";
import { DEPTH } from "./burrow";
import { DRUM_SECONDS, knockAt, KNOCKS } from "../../../sound/drum";
import { arrivalAt, arrivalTime, HOWL, howlAt, motions, PECK, peckAt, poseAt, type Place, type Pose } from "./motion";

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

    expect(poses.every(({ limbs, ...pose }) => [...Object.values(pose), ...Object.values(limbs)].every((value) => typeof value === "boolean" || Number.isFinite(value)))).toBe(true);
    const bent = (part: keyof Pose["limbs"]) => most((pose, before) => Math.abs(pose.limbs[part] - before.limbs[part]));
    expect(Math.max(bent("hind"), bent("front"), bent("press"), bent("stretch"))).toBeLessThan(0.75);
    expect(Math.max(bent("nod"), bent("look"), bent("rear"))).toBeLessThan(0.3);
    expect(most((pose) => Math.hypot(pose.out, pose.aside))).toBeLessThan(TREE_SPACING / 2 - 0.4);
    expect(most((pose) => -pose.out)).toBeLessThan(0.01);
    // Only a mole goes below the ground.
    expect(most((pose) => -(place.height + pose.up))).toBeLessThan(id === "mole" ? DEPTH + 0.001 : 0.001);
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

  it("lets a hare push off, stretch out and gather itself again", () => {
    const poses = film("european-hare");
    const highest = poses.reduce((best, pose) => (pose.up > best.up ? pose : best));
    expect(highest.limbs.stretch).toBeGreaterThan(0.5);
    expect(highest.limbs.hind).toBeLessThan(-0.5);
    expect(poses.some(({ up, limbs }) => up === 0 && limbs.press > 0.6)).toBe(true);
    // The feet are never dragged over the ground: it only gets anywhere during a hop.
    expect(poses.every((pose, index) => index === 0 || moved(pose, poses[index - 1]) < 1e-6 || pose.limbs.stretch !== 0)).toBe(true);
  });

  it("keeps whoever cannot fly on its branch", () => {
    for (const id of ["red-squirrel", "european-fat-dormouse"] as const) {
      const place: Place = { room: { out: 0.81, aside: 0.8 }, height: 1.96, seed: 0.4 };
      expect(film(id, place).every((pose) => pose.out === 0 && pose.aside === 0 && pose.up >= 0)).toBe(true);
      expect(Array.from({ length: 60 }, (_, step) => arrivalAt(motions[id], place, step / 25).pose.out).every((out) => out <= 0)).toBe(true);
    }
  });

  it("gives a resting hare something to do, also without room to hop", () => {
    const crowd = [0.2, 0.5, 0.8].map((seed) => film("european-hare", { room: { out: 0.2, aside: 0.25 }, height: 0, seed }));
    const poses = crowd.flat();
    expect(poses.some(({ limbs }) => limbs.nod < -0.8)).toBe(true);
    expect(poses.some(({ limbs }) => limbs.rear > 0.5)).toBe(true);
    expect(poses.some(({ limbs }) => Math.abs(limbs.look) > 0.4)).toBe(true);
    // It turns with a little hop and not like a figure on a music box.
    expect(crowd[0].every((pose, index) => index === 0 || turned(pose, crowd[0][index - 1]) < 1e-6 || pose.limbs.press !== 0 || pose.up > 0)).toBe(true);
  });

  it.each(["common-toad", "tree-frog"] as const)("lets %s call from where it sits, and never in the middle of a hop", (id) => {
    const poses = film(id);
    const calls = poses.filter(({ limbs }) => limbs.croak > 0.9).length;
    expect(calls).toBeGreaterThan(20);
    expect(poses.every(({ limbs, stride, up }) => limbs.croak < 0.05 || (stride === 0 && up < 0.02))).toBe(true);
    expect(poses.some(({ limbs }) => limbs.croak === 0)).toBe(true);
    expect(film("european-hare").every(({ limbs }) => limbs.croak === 0)).toBe(true);
  });

  it.each(["chaffinch", "goshawk", "peacock-butterfly", "brown-long-eared-bat", "violet-carpenter-bee"] as const)("now and then lets %s circle above its tree", (id) => {
    const tree = { away: placeOf(id).height > 1.5 ? 1 : 1.05, top: 6.6 };
    for (const seed of [0.2, 0.8]) {
      const place = { ...placeOf(id, seed), tree };
      const poses = film(id, place);
      const high = poses.filter(({ up }) => place.height + up > tree.top);
      const share = high.length / poses.length;
      expect(share).toBeGreaterThan(0.02);
      expect(share).toBeLessThan(0.35);
      expect(high.every(({ airborne, fold }) => airborne && fold === 0)).toBe(true);
      // All around the trunk, but not over the trees next to it.
      expect(new Set(high.map(({ out, aside }) => `${out > -tree.away}${aside > 0}`)).size).toBe(4);
      expect(Math.max(...poses.map(({ out, aside }) => Math.hypot(out + tree.away, aside)))).toBeLessThan(3);
      poses.slice(1).forEach((pose, index) => {
        expect(moved(pose, poses[index])).toBeLessThan(0.2);
        expect(turned(pose, poses[index])).toBeLessThan(0.55);
      });
    }
  });

  it("keeps gnats and fireflies below the crown", () => {
    for (const id of ["gnat", "fireflies"] as const) {
      expect(film(id, { ...placeOf(id), tree: { away: 1.05, top: 6.6 } }).every(({ up }) => up < 1)).toBe(true);
    }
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
    expect(first.high < 0.01 || first.pose.up < -0.5 || first.grown === 0).toBe(true);
    const last = arrivalAt(motions[id], place, time - 0.001);
    const settled = arrivalAt(motions[id], place, time);
    expect(settled).toMatchObject({ done: true, across: 1, high: 1, grown: 1 });
    expect(moved(last.pose, settled.pose)).toBeLessThan(0.05);
    expect(turned(last.pose, settled.pose)).toBeLessThan(0.05);
    expect(last.high).toBeCloseTo(1, 1);
  });

  it("sets every foot down on the ground it covers: long legs take few steps, and short ones many", () => {
    /** How often each leg swings on a way of one unit. */
    const swings = (id: SpeciesId) => {
      const poses = film(id);
      let [way, angle] = [0, 0];
      poses.slice(1).forEach((pose, index) => {
        const [before, step] = [poses[index], moved(pose, poses[index])];
        if (step > 1e-6 && before.stride > 0) {
          way += step;
          angle += Math.max(0, pose.strideAt - before.strideAt);
        }
      });
      return angle / (Math.PI * 2) / way;
    };
    const bySize = (["red-deer", "wild-boar", "raccoon", "hedgehog"] as const).map(swings);
    expect(bySize).toEqual([...bySize].sort((a, b) => a - b));
    for (const id of ["red-deer", "wolf", "hedgehog", "fire-salamander"] as const) {
      const motion = motions[id];
      expect(swings(id) * (motion.kind === "walk" ? motion.step : 0)).toBeCloseTo(1, 1);
    }
  });

  it("lets a woodpecker touch the wood with every knock that is heard, and lift its beak in between", () => {
    expect(peckAt(-PECK.rises)).toEqual({ lean: 0, knock: 0 });
    for (let knock = 0; knock < KNOCKS; knock += 1) {
      expect(peckAt(knockAt(knock)).lean).toBeCloseTo(1);
      expect(peckAt(knockAt(knock)).knock).toBeCloseTo(1);
      if (knock > 0) {
        expect(peckAt((knockAt(knock - 1) + knockAt(knock)) / 2).knock).toBeCloseTo(0);
      }
    }
    expect(peckAt(DRUM_SECONDS + PECK.sinks)).toEqual({ lean: 0, knock: 0 });
  });

  it("lifts the head before a howl begins, and sinks it when it ends", () => {
    expect(howlAt(-HOWL.rises, 3.6)).toBe(0);
    expect(howlAt(0, 3.6)).toBe(1);
    expect(howlAt(2, 3.6)).toBe(1);
    expect(howlAt(3.6 + HOWL.sinks, 3.6)).toBe(0);
  });

  it("walks animals in and flies birds in", () => {
    const early = (id: SpeciesId) => arrivalAt(motions[id], placeOf(id), 0.6).pose;
    expect(early("wolf").out).toBeGreaterThan(0.8);
    expect(early("wolf").stride).toBeGreaterThan(0);
    expect(early("bullfinch")).toMatchObject({ airborne: true });
    expect(early("bullfinch").up).toBeGreaterThan(0.5);
  });
});
