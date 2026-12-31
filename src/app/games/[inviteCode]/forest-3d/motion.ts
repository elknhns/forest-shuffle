import type { SpeciesId } from "../../../../game/engine/cards";
import { DRUM_SECONDS, knockAt } from "../../../sound/drum";
import { burrowAt, DEPTH } from "./burrow";
import { between, clamp, ease, through, vary, type Keys } from "./easing";

/**
 * Where the legs begin, in the model's own measurements; insects move six legs instead of four. `splay` is for legs that stick
 * out to the sides: how far from the middle they begin and end, how the body leans in the model, and where the tail starts.
 */
type Legs = { hip: number; many?: boolean; splay?: { from: number; to: number; lean: number; tail: number } };

/** How something moves. Speeds are in forest units per second and flaps are wingbeats per second. */
export type Motion =
  /** Rooted plants, moved by the wind. */
  /** `sprouts` grow out of the ground, each at its own place, instead of unfolding like a tree. */
  | { kind: "sway"; amount: number; sprouts?: boolean }
  /** Digs holes around its place and looks out of them. */
  | { kind: "burrow" }
  /** `step` is how far it gets while each leg swings once, in forest units: long legs take long, slow steps and short ones many quick ones. */
  | { kind: "walk"; speed: number; step: number; legs: Legs; wriggle?: number }
  /** `upright` ones sit on their hind legs and lean forward to hop; `manners` is how much they look around, stand up and feed while they rest, and `croaks` how often a second they call. */
  | { kind: "hop"; leap: number; height: number; upright?: boolean; manners: number; croaks?: number }
  /** Sits on the branch most of the time. `lands` pays the ground a visit; the others only fly a round. Now and then all of them circle above their tree. */
  | { kind: "perch"; speed: number; flaps: number; hinge: number; lands: boolean; flutter: number }
  /** Only those that `soars` is set for leave their place for the sky above the tree. */
  | { kind: "hover"; speed: number; flaps: number; hinge: number; flutter: number; soars?: boolean };

const walk = (speed: number, step: number, hip: number, more: Omit<Legs, "hip"> & { wriggle?: number } = {}): Motion => ({ kind: "walk", speed, step, legs: { hip, many: more.many, splay: more.splay }, wriggle: more.wriggle });
const bird = (flaps: number, lands: boolean): Motion => ({ kind: "perch", speed: 1.5, flaps, hinge: 0.15, lands, flutter: 0 });
const butterfly: Motion = { kind: "perch", speed: 0.75, flaps: 5.5, hinge: 0.03, lands: true, flutter: 0.12 };
/** For butterflies that have no seat, or that dance around one that does. */
export const fluttering: Motion = { kind: "hover", speed: 0.5, flaps: 4.5, hinge: 0.03, flutter: 0.06, soars: true };
const bat: Motion = { kind: "hover", speed: 1.1, flaps: 3.2, hinge: 0.1, flutter: 0.05, soars: true };
const tree: Motion = { kind: "sway", amount: 0.13 };
const mushroom: Motion = { kind: "sway", amount: 0.012, sprouts: true };

export const motions: Record<SpeciesId, Motion> = {
  linden: tree,
  oak: { kind: "sway", amount: 0.09 },
  "silver-fir": tree,
  birch: { kind: "sway", amount: 0.2 },
  beech: tree,
  sycamore: tree,
  "douglas-fir": tree,
  "horse-chestnut": tree,
  "red-deer": walk(0.42, 1.17, 0.8),
  "fallow-deer": walk(0.46, 0.8, 0.55),
  "roe-deer": walk(0.5, 0.92, 0.65),
  wolf: walk(0.6, 0.85, 0.66),
  "red-fox": walk(0.6, 0.36, 0.34),
  lynx: walk(0.48, 0.85, 0.7),
  "brown-bear": walk(0.36, 0.78, 0.5),
  "wild-boar": walk(0.46, 0.56, 0.45),
  squeaker: walk(0.55, 0.3, 0.27),
  "european-badger": walk(0.36, 0.17, 0.13),
  raccoon: walk(0.4, 0.22, 0.23),
  "beech-marten": walk(0.5, 0.18, 0.18),
  hedgehog: walk(0.2, 0.08, 0.1),
  "european-fat-dormouse": walk(0.25, 0.09, 0.12),
  "european-hare": { kind: "hop", leap: 0.42, height: 0.2, manners: 1 },
  "red-squirrel": { kind: "hop", leap: 0.3, height: 0.13, upright: true, manners: 0.45 },
  "common-toad": { kind: "hop", leap: 0.2, height: 0.09, manners: 0.15, croaks: 1.1 },
  "tree-frog": { kind: "hop", leap: 0.28, height: 0.2, manners: 0.15, croaks: 2.4 },
  mole: { kind: "burrow" },
  "fire-salamander": walk(0.13, 0.12, 0.2, { wriggle: 0.04, splay: { from: 0.09, to: 0.27, lean: 0.15, tail: -0.46 } }),
  "pond-turtle": walk(0.08, 0.11, 0.135, { splay: { from: 0.22, to: 0.36, lean: 0, tail: -0.6 } }),
  /** The hill stays; its ants are a crowd of their own. */
  "wood-ant": { kind: "sway", amount: 0, sprouts: true },
  "stag-beetle": walk(0.12, 0.05, 0.17, { many: true }),
  "great-spotted-woodpecker": bird(5, false),
  chaffinch: bird(7, true),
  bullfinch: bird(7, true),
  "tawny-owl": bird(3, false),
  "eurasian-jay": bird(4.5, true),
  goshawk: bird(3.5, false),
  "large-tortoiseshell": butterfly,
  "camberwell-beauty": butterfly,
  "purple-emperor": butterfly,
  "silver-washed-fritillary": butterfly,
  "peacock-butterfly": butterfly,
  "greater-horseshoe-bat": bat,
  "brown-long-eared-bat": bat,
  "barbastelle-bat": bat,
  "bechsteins-bat": bat,
  gnat: { kind: "hover", speed: 0.35, flaps: 12, hinge: 0.05, flutter: 0.05 },
  "violet-carpenter-bee": { kind: "hover", speed: 0.7, flaps: 11, hinge: 0.09, flutter: 0.03, soars: true },
  fireflies: { kind: "hover", speed: 0.2, flaps: 0, hinge: 1, flutter: 0.06 },
  "penny-bun": mushroom,
  "parasol-mushroom": mushroom,
  chanterelle: mushroom,
  "fly-agaric": mushroom,
  blackberries: { kind: "sway", amount: 0.04, sprouts: true },
  "wild-strawberries": { kind: "sway", amount: 0.03, sprouts: true },
  "tree-ferns": { kind: "sway", amount: 0.07, sprouts: true },
  moss: { kind: "sway", amount: 0, sprouts: true }
};

export const saplingMotion: Motion = { kind: "sway", amount: 0.09 };

/** How an animal with joints bends. All are 0 while it simply sits; angles are in radians. */
export type Limbs = {
  /** Pressed towards the ground, and stretched to its full length. */
  press: number;
  stretch: number;
  /** Below 0 the legs point backwards. */
  hind: number;
  front: number;
  /** Below 0 the head goes down. */
  nod: number;
  look: number;
  /** Ears laid back. */
  ears: number;
  /** Its front rises from the ground. */
  rear: number;
  /** How far the sac below its mouth is blown up, from 0 to 1. */
  croak: number;
  /** How far its muzzle is raised to the sky, from 0 to 1. */
  howl: number;
  /** How far a bird bends its neck down to the wood in front of it, and how near its beak is to it, both from 0 to 1. */
  lean: number;
  knock: number;
};

/** Seen from its place: `out` leads away from the trunk, `aside` to the side, and a turn of 0 faces outwards. */
export type Pose = {
  out: number;
  up: number;
  aside: number;
  turn: number;
  /** Nose up, in radians. */
  tilt: number;
  airborne: boolean;
  /** How far legs or wings swing, from 0 to 1, and how far they are in their cycle, in radians. */
  stride: number;
  strideAt: number;
  flap: number;
  flapAt: number;
  /** How far a bird holds its wings against its body, from 0 to 1. */
  fold: number;
  limbs: Limbs;
};

/** What a dweller may do: its room beside the tree, how high its place is, and a number from 0 to 1 that makes it differ from others. */
export type Place = {
  room: { out: number; aside: number };
  height: number;
  seed: number;
  /** How far away its trunk is, and how high the crown above it. */
  tree?: { away: number; top: number };
};

const TAU = Math.PI * 2;
/** Whoever sits on a stone hops down from it; from a branch nobody does. */
const stoneOf = ({ height }: Place) => (height < 0.5 ? height : 0);
/** Whoever cannot fly stays on its branch. */
const isOnBranch = ({ height }: Place) => height > 0.5;
/** With less room than this, it stays in its place. */
const TOO_NARROW = 0.3;
/** Rising from a seat and settling on it, and how long wings take to open or close there, in seconds. */
const [LIFT, UNFOLD] = [0.65, 0.42];
const relaxed: Limbs = { press: 0, stretch: 0, hind: 0, front: 0, nod: 0, look: 0, ears: 0, rear: 0, croak: 0, howl: 0, lean: 0, knock: 0 };
const resting: Pose = { out: 0, up: 0, aside: 0, turn: 0, tilt: 0, airborne: false, stride: 0, strideAt: 0, flap: 0, flapAt: 0, fold: 1, limbs: relaxed };

/** A drop-shaped round: at 0 and 1 it is home, at 0.5 it is furthest away. */
function round(progress: number, out: number, aside: number, side: number) {
  const headingAt = (at: number) => Math.atan2(-2 * aside * Math.cos(TAU * at), out * Math.cos(Math.PI * at));
  const start = headingAt(0);
  let turn = headingAt(progress);
  if (turn < start - 1e-6) {
    turn += TAU;
  }
  return { out: out * Math.sin(Math.PI * progress), aside: side * aside * Math.sin(TAU * progress), turn: side * turn };
}

/** Points along a round for which the way is measured. */
const MARKS = 64;
const ways = new Map<string, number[]>();
/** How far it is from home to each of these points. A round looks the same from home to its far end and back. */
function wayOf(out: number, aside: number): number[] {
  const key = `${out}:${aside}`;
  const known = ways.get(key);
  if (known) {
    return known;
  }
  const way = [0];
  for (let mark = 1; mark <= MARKS; mark += 1) {
    const [from, to] = [round((mark - 1) / MARKS, out, aside, 1), round(mark / MARKS, out, aside, 1)];
    way.push(way[mark - 1] + Math.hypot(to.out - from.out, to.aside - from.aside));
  }
  if (ways.size > 500) {
    ways.clear();
  }
  ways.set(key, way);
  return way;
}
/** How much of the round is over after so far a way. */
function progressAfter(way: number[], walked: number): number {
  const mark = Math.min(MARKS - 1, Math.max(0, way.findIndex((far) => far > walked) - 1));
  return walked >= way[MARKS] ? 1 : (mark + clamp((walked - way[mark]) / (way[mark + 1] - way[mark]))) / MARKS;
}

/** Share of a way on which a walker gets going, and again on which it comes to a halt. */
const RAMP = 0.16;
/** Once it is going, it neither hurries nor hesitates. */
function steady(share: number): number {
  const ramped = (at: number) => (at * at) / (2 * RAMP);
  const whole = 1 - RAMP;
  return (share < RAMP ? ramped(share) : share > 1 - RAMP ? whole - ramped(1 - share) : share - RAMP / 2) / whole;
}
/** Its legs swing with the ground below them: once for every `step`, and less just after it set off and before it stops. */
const gaitAfter = (walked: number, left: number, step: number) => ({ stride: ease(Math.min(walked, left) / (step * 0.3)), strideAt: (walked / step) * TAU });
/** How long an animal with such steps needs to turn around on the spot, in seconds, and how often its legs swing meanwhile. */
const turningOf = (step: number) => ({ seconds: 0.8 + step * 0.9, swings: Math.min(3, Math.max(1, 0.55 / step)) });

/** Finds the step that is going on in a list of durations that repeats, and how far along it is. */
function stepAt(durations: number[], time: number) {
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  let left = time % total;
  let step = 0;
  while (left >= durations[step] && step < durations.length - 1) {
    left -= durations[step];
    step += 1;
  }
  return { step, share: clamp(left / durations[step]), cycle: Math.floor(time / total) };
}

/** One hop: it crouches, pushes off with its hind legs, flies stretched out, lands on its front paws and gathers itself again. */
const HOP = {
  up: [[0.18, 0], [0.32, 0.45], [0.52, 1], [0.7, 0.5], [0.82, 0]],
  tilt: [[0, 0], [0.18, -0.05], [0.36, 0.3], [0.55, 0], [0.76, -0.3], [0.9, -0.06], [1, 0]],
  press: [[0, 0], [0.18, 1], [0.36, -0.35], [0.62, 0], [0.8, 0.1], [0.91, 0.75], [1, 0]],
  stretch: [[0, 0], [0.18, -0.6], [0.42, 1], [0.58, 0.8], [0.82, -0.8], [1, 0]],
  hind: [[0, 0], [0.18, 0.12], [0.42, -1.1], [0.58, -0.9], [0.82, 0.5], [0.92, 0.2], [1, 0]],
  front: [[0, 0], [0.18, -0.12], [0.34, -0.7], [0.56, 0.75], [0.76, 0.5], [0.9, -0.15], [1, 0]],
  ears: [[0, 0], [0.18, 0.08], [0.46, 0.5], [0.7, 0.3], [0.88, -0.22], [1, 0]]
} satisfies Record<string, Keys>;

/** `share` is how much of the hop is over, and `force` how big it is. */
function hopAt(motion: Motion & { kind: "hop" }, share: number, force = 1) {
  const at = (keys: Keys) => through(keys, share) * force;
  const tilt = at(HOP.tilt);
  return {
    up: at(HOP.up) * motion.height,
    tilt,
    along: ease((share - 0.2) / 0.66),
    limbs: {
      ...relaxed,
      press: at(HOP.press),
      stretch: at(HOP.stretch),
      hind: at(HOP.hind),
      front: at(HOP.front),
      ears: at(HOP.ears),
      // Its eyes stay on the horizon.
      nod: tilt * -0.7
    }
  };
}

/** Whoever sits upright stays on all fours from the first hop to the last. */
const lean = (motion: Motion & { kind: "hop" }, hopsDone: number, hopsLeft: number) => (motion.upright ? -0.75 * ease(Math.min(hopsDone, hopsLeft) / 0.7) : 0);

/** Calls one after the other: the sac fills quickly and gives way more slowly, but never quite. */
function croakAt(perSecond: number, time: number): number {
  const at = (time * perSecond) % 1;
  return 0.3 + 0.7 * (ease(at / 0.35) - ease((at - 0.4) / 0.6));
}

/** Seconds that a resting animal spends on one thing. */
const MOOD = 5.5;
/** Turning on the spot takes a little hop, in seconds. */
const SHUFFLE = 0.7;

/** What it does while it sits: it feeds, looks around, stands up to see further, and now and then turns with a little hop. `calm` is 0 when it is about to leave. */
function idleAt(motion: Motion & { kind: "hop" }, seed: number, time: number, calm = 1): Pick<Pose, "turn" | "up" | "tilt" | "limbs"> {
  const mood = Math.floor(time / MOOD);
  const since = time - mood * MOOD;
  const facing = (index: number) => (index < 1 ? 0 : (index % 2 ? 1 : -1) * between(0.12, 0.5, seed, index * 1.7));
  const shuffle = clamp(since / SHUFFLE);
  const hop = hopAt(motion, mood > 0 ? shuffle : 0, 0.3 * calm);
  const choice = mood < 1 ? 0.5 : Math.abs(vary(seed, mood * 3.1 + 5));
  const amount = calm * motion.manners * ease((since - 0.8) / 0.7) * ease((MOOD - since) / 0.7);
  const glance = Math.sin(time * 0.9 + seed * 9) * 0.5 + Math.sin(time * 0.37 + seed * 4) * 0.5;
  const doing: Partial<Limbs> =
    choice < 0.42
      ? // Feeding, with its head going up a little to chew.
        { nod: -1.05 + 0.12 * Math.sin(time * 5.2) * ease(Math.sin(time * 1.1) + 0.4), press: 0.25, look: glance * 0.25, ears: 0.25 }
      : choice < 0.72
        ? { look: glance * 0.9, nod: 0.08, ears: -0.18 }
        : { rear: 0.62, nod: -0.4 + 0.08 * glance, look: glance * 0.7, press: -0.15, ears: -0.2 };
  // It calls first of all when it sits down, and then every other time.
  const call = motion.croaks && mood % 2 === 0 ? calm * ease((since - 0.8) / 0.5) * ease((MOOD - since) / 0.7) : 0;
  // An ear flicks for no reason at all.
  const flick = Math.max(0, Math.sin(time * 1.7 + seed * 20) - 0.93) * 6 * Math.sin(time * 26) * calm * motion.manners;
  const limbs = Object.fromEntries(Object.entries(hop.limbs).map(([part, value]) => [part, value + (doing[part as keyof Limbs] ?? 0) * amount])) as Limbs;
  return { up: hop.up, tilt: hop.tilt, turn: (facing(mood - 1) + (facing(mood) - facing(mood - 1)) * hop.along) * calm, limbs: { ...limbs, ears: limbs.ears + flick, nod: limbs.nod + call * 0.14, croak: call * croakAt(motion.croaks ?? 1, since) } };
}

type Outing = { step: number; share: number; cycle: number; seconds: number; out: number; aside: number; speed: number };

/** Hops away from its place, rests there and comes back: 0 and 3 are the rests, 1 and 5 the turns, 2 and 4 the ways. */
function hoppingAt(motion: Motion & { kind: "hop" }, place: Place, { step, share, cycle, seconds, out, aside, speed }: Outing): Pose {
  const { seed } = place;
  const side = cycle % 2 ? -1 : 1;
  const at = (progress: number) => round(progress, out, aside, side);
  if (step === 0 || step === 3) {
    const since = share * seconds;
    const idle = idleAt(motion, seed + cycle * 0.31 + step * 0.17, since, ease((seconds - since) / 0.9));
    const spot = step === 0 ? resting : { ...resting, ...at(0.5), up: -stoneOf(place) };
    return { ...spot, ...idle, turn: spot.turn + idle.turn, up: spot.up + idle.up };
  }
  if (step === 1 || step === 5) {
    // Two little hops on the spot instead of turning like a figure on a music box.
    const [from, to] = step === 1 ? [0, at(0).turn] : [at(1).turn, side * TAU];
    const [first, second] = [hopAt(motion, clamp(share * 2), 0.35), hopAt(motion, clamp(share * 2 - 1), 0.35)];
    const { up, tilt, limbs } = share < 0.5 ? first : second;
    return { ...resting, up, tilt, limbs, turn: from + ((to - from) * (first.along + second.along)) / 2 };
  }
  const base = step === 2 ? 0 : 0.5;
  const hops = Math.max(1, Math.round((out + aside * 1.2) / speed / (motion.leap / speed)));
  const index = Math.min(hops - 1, Math.floor(share * hops));
  // No two hops are alike.
  const force = between(0.72, 1.12, seed, index + cycle * 11 + step * 3);
  const { along, up, tilt, limbs } = hopAt(motion, share * hops - index, force);
  const progress = base + (index + along) / hops / 2;
  const spot = at(progress);
  return { ...resting, ...spot, up: up - stoneOf(place) * ease((1 - Math.abs(progress * 2 - 1)) * hops), tilt, limbs: { ...limbs, rear: lean(motion, share * hops, (1 - share) * hops) } };
}

/** High above its own tree: how wide it circles there and on its way up, how far above the crown, and how fast, in units a second. */
const SOAR = { wide: 2.7, above: 1.5, clear: 0.9, turns: 2, speed: 2.7, least: 1.6 };

type Flier = Motion & { kind: "perch" | "hover" };
/** Where on its way around the tree somebody is, from 0 to 1. It leaves from its place and comes back to it. */
function aboveTree(place: Place, side: number, share: number) {
  const { away, top } = place.tree!;
  const angle = side * SOAR.turns * TAU * ease(share);
  const wide = through([[0, away], [0.14, SOAR.wide], [0.3, SOAR.wide - 0.2], [0.42, SOAR.above], [0.58, SOAR.above], [0.7, SOAR.wide - 0.2], [0.86, SOAR.wide], [1, away]], share);
  const high = ease(share / 0.36) * ease((1 - share) / 0.36);
  return { out: wide * Math.cos(angle) - away, aside: wide * Math.sin(angle), up: 0.14 + (top + SOAR.clear - place.height) * high };
}
const soarTime = ({ speed }: Flier) => 29 / Math.max(SOAR.least, Math.min(SOAR.speed, speed * 1.9));

/** Rises from its place, circles above the crown and settles again, `since` seconds after it left. */
function soarAt(motion: Flier, place: Place, since: number, cycle: number): Pick<Pose, "out" | "aside" | "up" | "turn" | "tilt" | "fold"> {
  const lasts = soarTime(motion);
  const side = cycle % 2 ? -1 : 1;
  const share = clamp((since - LIFT) / lasts);
  const [before, after] = [aboveTree(place, side, Math.max(0, share - 0.004)), aboveTree(place, side, Math.min(1, share + 0.004))];
  const [outwards, sideways, upwards] = [after.out - before.out, after.aside - before.aside, after.up - before.up];
  const heading = Math.atan2(-sideways, outwards);
  const left = LIFT + lasts + LIFT - since;
  // Back at its place it still faces the trunk, and turns around.
  const settles = ease(1 - left / LIFT);
  const flown = aboveTree(place, side, share);
  return {
    ...flown,
    up: flown.up * ease(since / LIFT) * ease(left / LIFT),
    turn: heading + ((heading < 0 ? -TAU : TAU) - heading) * settles,
    tilt: Math.atan2(upwards, Math.hypot(outwards, sideways)) * 0.45 * ease((since - LIFT) / 0.8) * ease((LIFT + lasts - since) / 0.8),
    fold: 1 - ease(Math.min(since, left) / UNFOLD)
  };
}

/** Every other time that it would leave its place, it goes up into the sky first. Returns since when, or the time that is left for everything else. */
function skyward(motion: Flier, place: Place, usual: number, time: number): { since: number; cycle: number } | { time: number } {
  if (!place.tree || (motion.kind === "hover" && !motion.soars)) {
    return { time };
  }
  const flight = soarTime(motion) + LIFT * 2;
  const cycle = Math.floor(time / (usual * 2 + flight));
  const within = time - cycle * (usual * 2 + flight);
  // Not everybody goes up at the same time.
  const first = place.seed > 0.5 ? usual : usual * 2;
  if (within >= first && within < first + flight) {
    return { since: within - first, cycle };
  }
  return { time: cycle * usual * 2 + (within < first ? within : within - flight) };
}

/** What it is doing after `time` seconds in its place. The same input always gives the same pose. */
export function poseAt(motion: Motion, place: Place, time: number): Pose {
  const { room, seed } = place;
  const glance = Math.sin(time * (0.35 + seed * 0.2) + seed * 9) * 0.12 * Math.min(1, time / 3);
  switch (motion.kind) {
    case "sway":
      return resting;
    case "burrow": {
      const { out, aside, deep, turn, digs } = burrowAt(place, time);
      // It comes out nose first, and trembles with its work.
      return { ...resting, out, aside, up: -deep, turn: turn + glance * 2.5 * (1 - deep / DEPTH), tilt: 0.55 * (deep / DEPTH) + digs * 0.05 * Math.sin(time * 21) };
    }
    case "walk":
    case "hop": {
      if (room.out < TOO_NARROW || isOnBranch(place)) {
        return motion.kind === "hop" ? { ...resting, ...idleAt(motion, seed, time) } : { ...resting, turn: glance * 2 };
      }
      // Slow animals do not get as far.
      const speed = motion.kind === "walk" ? motion.speed : motion.leap * 1.7;
      const out = Math.min(room.out, speed * 4);
      const aside = Math.min(room.aside, out * 0.7);
      const way = motion.kind === "walk" ? wayOf(out, aside) : null;
      const half = way ? way[MARKS] / 2 / (speed * (1 - RAMP)) : (out + aside * 1.2) / speed;
      const turning = motion.kind === "walk" ? turningOf(motion.step) : { seconds: 0.9, swings: 0 };
      const durations = [between(4, 12, seed, 1), turning.seconds, half, between(3, 8, seed, 2), half, turning.seconds];
      const { step, share, cycle } = stepAt(durations, time);
      const side = cycle % 2 ? -1 : 1;
      const home = round(0, out, aside, side).turn;
      if (motion.kind === "hop" || !way) {
        return hoppingAt(motion as Motion & { kind: "hop" }, place, { step, share, cycle, seconds: durations[step], out, aside, speed });
      }
      if (step === 0) {
        return { ...resting, turn: glance };
      }
      if (step === 1 || step === 5) {
        const [from, to] = step === 1 ? [0, home] : [round(1, out, aside, side).turn, side * TAU];
        return { ...resting, turn: from + (to - from) * ease(share) + glance, stride: Math.sin(share * Math.PI) * 0.5, strideAt: ease(share) * TAU * turning.swings };
      }
      if (step === 3) {
        return { ...resting, ...round(0.5, out, aside, side), turn: round(0.5, out, aside, side).turn + glance };
      }
      const far = way[MARKS] / 2;
      const walked = steady(share) * far;
      const legs = gaitAfter(walked, far - walked, motion.step);
      const at = round(progressAfter(way, (step === 2 ? 0 : far) + walked), out, aside, side);
      return { ...resting, ...at, turn: at.turn + glance, ...legs, up: Math.abs(Math.sin(legs.strideAt)) * Math.min(0.02, motion.step * 0.025) * legs.stride };
    }
    case "perch": {
      const flapAt = time * motion.flaps * TAU;
      const out = room.out * 1.1;
      const aside = room.aside * 1.3;
      const leg = (out + aside * 1.2) / motion.speed;
      const farUp = motion.lands ? -place.height + 0.02 : 0.45;
      const durations = [between(6, 16, seed, 1), LIFT, leg, motion.lands ? between(3, 7, seed, 2) : 0.001, leg, LIFT];
      const total = durations.reduce((sum, duration) => sum + duration, 0);
      const sky = skyward(motion, place, total, time);
      if ("since" in sky) {
        const flight = soarAt(motion, place, sky.since, sky.cycle);
        return { ...resting, ...flight, turn: flight.turn + glance * 2, airborne: true, flap: 1 - flight.fold, flapAt };
      }
      const { step, share, cycle } = stepAt(durations, sky.time);
      const [since, left] = [share * durations[step], (1 - share) * durations[step]];
      const side = cycle % 2 ? -1 : 1;
      // A sitting butterfly opens and closes its wings slowly. They are flat whenever one rhythm gives way to the other.
      const idle = motion.flutter > 0 ? { flap: 0.55 * ease(Math.min(since, left) / 0.8), flapAt: time * 1.6 } : { flap: 0, flapAt: 0 };
      // The wings open before the first beat and close after the last one, at home and on the ground.
      const fromSeat = step === 1 || (step === 4 && motion.lands) ? since : step === 5 || (step === 2 && motion.lands) ? left : UNFOLD;
      const open = ease(fromSeat / UNFOLD);
      const flying = { airborne: true, flap: open, flapAt, fold: 1 - open };
      if (step === 0) {
        return { ...resting, turn: glance * 2, ...idle };
      }
      if (step === 1 || step === 5) {
        const [from, to] = step === 1 ? [0, round(0, out, aside, side).turn] : [round(1, out, aside, side).turn, side * TAU];
        return { ...resting, turn: from + (to - from) * ease(share) + glance * 2, up: 0.14 * ease(step === 1 ? share : 1 - share), ...flying };
      }
      if (step === 3 && motion.lands) {
        const at = round(0.5, out, aside, side);
        return { ...resting, ...at, turn: at.turn + glance * 2, up: farUp, ...idle };
      }
      const leaving = step < 4;
      const along = motion.lands ? ease(share) : leaving ? share * share * (1.5 - share * 0.5) : 1 - (1 - share) ** 2 * (1.5 - (1 - share) * 0.5);
      const progress = step === 3 ? 0.5 : (leaving ? 0 : 0.5) + along / 2;
      // 0 at home and 1 at the far end.
      const away = 1 - Math.abs(progress * 2 - 1);
      const clear = motion.lands ? 0.14 * (1 - ease((away - 0.8) / 0.2)) : 0.14;
      const waver = Math.sin(away * Math.PI) * motion.flutter;
      const at = round(progress, out, aside, side);
      return {
        ...resting,
        ...at,
        turn: at.turn + glance * 2,
        aside: at.aside + Math.sin(time * 5.1) * waver,
        up: farUp * ease(away) + clear + Math.sin(away * Math.PI) * 0.3 + Math.sin(time * 7.3) * waver,
        ...flying
      };
    }
    case "hover": {
      const flying = { airborne: true, flap: motion.flaps ? 1 : 0, flapAt: time * motion.flaps * TAU, fold: 0 };
      const bob = {
        up: Math.sin(time * 1.9 + seed * 6) * 0.07 + Math.sin(time * 5.3) * motion.flutter,
        aside: Math.sin(time * 1.3 + seed * 3) * 0.05 + Math.sin(time * 6.1) * motion.flutter * 0.6
      };
      if (room.out < TOO_NARROW) {
        return { ...resting, ...bob, turn: glance * 3, ...flying };
      }
      const out = Math.min(room.out, motion.speed * 4);
      const aside = Math.min(room.aside, out * 0.8);
      const half = (out + aside * 1.2) / motion.speed;
      const durations = [between(2, 5, seed, 1), 0.7, half, between(1.5, 4, seed, 2), half, 0.7];
      const total = durations.reduce((sum, duration) => sum + duration, 0);
      const sky = skyward(motion, place, total, time);
      if ("since" in sky) {
        const { out: away, aside: over, up, turn, tilt } = soarAt(motion, place, sky.since, sky.cycle);
        return { ...resting, out: away, aside: over + bob.aside, up: up + bob.up, turn: turn + glance, tilt, ...flying };
      }
      const { step, share, cycle } = stepAt(durations, sky.time);
      const side = cycle % 2 ? -1 : 1;
      const [first, last] = [round(0, out, aside, side).turn, round(1, out, aside, side).turn];
      const progress = [0, 0, ease(share) / 2, 0.5, 0.5 + ease(share) / 2, 1][step];
      const at = round(progress, out, aside, side);
      const turn = step === 0 ? 0 : step === 1 ? first * ease(share) : step === 5 ? last + (side * TAU - last) * ease(share) : at.turn;
      return { ...resting, out: at.out, aside: at.aside + bob.aside, up: bob.up + Math.sin(progress * Math.PI) * 0.25, turn: turn + glance, ...flying };
    }
  }
}

/** The head goes up before the call, stays there and comes down after it, in seconds. */
export const HOWL = { rises: 0.55, sinks: 0.9 };
/** How far an animal has raised its head for a call that lasts so long, `since` seconds after it began; below 0 the call is still to come. */
export const howlAt = (since: number, lasts: number): number => ease((since + HOWL.rises) / HOWL.rises) * (1 - ease((since - lasts + 0.2) / HOWL.sinks));

/** A bird bends down before it drums, and straightens up after the last knock, in seconds. */
export const PECK = { rises: 0.4, sinks: 0.6 };
/** How it drums, `since` seconds after the first knock: its beak touches the wood exactly when a knock is heard, and is furthest away between two. */
export function peckAt(since: number): Pick<Limbs, "lean" | "knock"> {
  const lean = ease((since + PECK.rises) / PECK.rises) * (1 - ease((since - DRUM_SECONDS) / PECK.sinks));
  if (since < 0 || since >= DRUM_SECONDS) {
    // It strikes out for the first knock, and rests after the last one.
    return { lean, knock: since < 0 ? ease(1 + since / 0.06) : 1 - ease((since - DRUM_SECONDS) / 0.1) };
  }
  let knock = 0;
  while (knockAt(knock + 1) <= since) {
    knock += 1;
  }
  const share = (since - knockAt(knock)) / (knockAt(knock + 1) - knockAt(knock));
  return { lean, knock: (1 + Math.cos(share * TAU)) / 2 };
}

/** How often a bat visits a swarm of gnats, how fast it gets there, and how long it hunts in it, in seconds. */
const HUNT = { every: [18, 38], speed: 2.4, least: 1.4, lasts: 4.5 };

/** Where a bat is between its own place, at 0, and a swarm this far away, at 1. It turns around the swarm by `angle`. */
export function huntAt(seed: number, distance: number, time: number): { share: number; angle: number } {
  const way = Math.max(HUNT.least, distance / HUNT.speed);
  const { step, share } = stepAt([between(HUNT.every[0], HUNT.every[1], seed, 5) * (0.35 + seed * 0.65), way, HUNT.lasts, way, between(4, 12, seed, 6)], time);
  return { share: [0, ease(share), 1, 1 - ease(share), 0][step], angle: seed * TAU + time * 2.7 };
}

/** How something new comes into the forest: its pose, and its size across and upwards. */
/** `across` and `high` are the size of the whole model; `grown` is how far its sprouts have come out of the ground. */
export type Arrival = { pose: Pose; across: number; high: number; grown: number; done: boolean };

const popUp = (progress: number) => {
  const left = clamp(progress) - 1;
  return Math.max(0.001, 1 + 2.4 * left ** 3 + 1.4 * left ** 2);
};

export function arrivalTime(motion: Motion): number {
  if (motion.kind === "sway" && motion.sprouts) {
    return 2.1;
  }
  return { sway: 1.5, burrow: 3.2, walk: 2.4, hop: 2.2, perch: 2.4, hover: 2.4 }[motion.kind];
}

/** Plants grow, animals come from the edge of the clearing, and whatever has wings flies in. */
export function arrivalAt(motion: Motion, place: Place, time: number): Arrival {
  const progress = clamp(time / arrivalTime(motion));
  const done = progress === 1;
  const side = place.seed > 0.5 ? 1 : -1;
  if (done) {
    return { pose: poseAt(motion, place, 0), across: 1, high: 1, grown: 1, done };
  }
  switch (motion.kind) {
    case "sway":
      if (motion.sprouts) {
        return { pose: resting, across: 1, high: 1, grown: progress, done };
      }
      // The stem shoots up first and then spreads.
      return { pose: resting, across: popUp(progress * 1.25 - 0.25), high: popUp(progress * 1.1), grown: 1, done };
    case "burrow":
      // First there is only a heap that grows.
      return { pose: { ...poseAt(motion, place, 0), up: -DEPTH * (1 - ease((progress - 0.7) / 0.3)), tilt: 0.55 * (1 - ease((progress - 0.7) / 0.3)) }, across: 1, high: 1, grown: 1, done };
    case "walk":
    case "hop": {
      const [walking, turning] = [clamp(progress / 0.75), ease((progress - 0.75) / 0.25)];
      const onBranch = isOnBranch(place);
      // On a branch it comes from the trunk, everywhere else from the edge of the clearing.
      const far = onBranch ? -0.7 : motion.kind === "walk" ? Math.min(1.7, motion.speed * 4) : motion.leap * 5;
      const size = Math.max(0.001, ease(progress / 0.2));
      const turn = onBranch ? 0 : Math.PI + Math.PI * turning;
      if (motion.kind === "hop") {
        const hop = Math.min(4, Math.floor(walking * 5));
        const { along, up, tilt, limbs } = hopAt(motion, clamp(walking * 5 - hop));
        const spin = hopAt(motion, progress < 0.75 ? 0 : (progress - 0.75) / 0.25, 0.35);
        const spot = { out: far * (1 - (hop + along) / 5), turn: onBranch ? 0 : Math.PI + Math.PI * spin.along };
        const body = progress < 0.75 ? { up, tilt, limbs: { ...limbs, rear: lean(motion, 1, 5 - walking * 5) } } : { up: spin.up, tilt: spin.tilt, limbs: spin.limbs };
        return { pose: { ...resting, ...spot, ...body, up: body.up - stoneOf(place) * (hop < 4 ? 1 : 1 - along) }, across: size, high: size, grown: 1, done };
      }
      const walked = Math.abs(far) * steady(walking);
      const legs = progress < 0.75 ? gaitAfter(walked, Math.abs(far) - walked, motion.step) : { stride: Math.sin(turning * Math.PI) * 0.5, strideAt: turning * TAU * turningOf(motion.step).swings };
      return { pose: { ...resting, out: far * (1 - steady(walking)), turn, ...legs }, across: size, high: size, grown: 1, done };
    }
    case "perch":
    case "hover": {
      const [near, turning] = [ease(progress / 0.8), ease((progress - 0.7) / 0.3)];
      const left = 1 - near;
      const size = Math.max(0.001, ease(progress / 0.2));
      const at = poseAt(motion, place, 0);
      const open = motion.kind === "perch" ? 1 - ease((progress - 0.8) / 0.2) : 1;
      return {
        pose: {
          ...at,
          out: 3 * left,
          aside: at.aside + side * Math.sin(left * Math.PI) * 0.9,
          up: at.up + 1.6 * left ** 1.5 + (motion.kind === "perch" ? 0.12 * (1 - ease((progress - 0.8) / 0.2)) : 0),
          turn: Math.PI + Math.PI * turning,
          airborne: true,
          flap: motion.flaps ? open : 0,
          flapAt: time * motion.flaps * TAU,
          fold: 1 - open
        },
        across: size,
        high: size,
        grown: 1,
        done
      };
    }
  }
}
