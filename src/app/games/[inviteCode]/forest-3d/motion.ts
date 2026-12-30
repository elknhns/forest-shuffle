import type { SpeciesId } from "../../../../game/engine/cards";

/** Where the legs begin, in the model's own measurements; insects move six legs instead of four. */
type Legs = { hip: number; many?: boolean };

/** How something moves. Speeds are in forest units per second and flaps are wingbeats per second. */
export type Motion =
  /** Rooted plants, moved by the wind. */
  /** `sprouts` grow out of the ground, each at its own place, instead of unfolding like a tree. */
  | { kind: "sway"; amount: number; sprouts?: boolean }
  | { kind: "stay" }
  | { kind: "walk"; speed: number; legs: Legs; wriggle?: number }
  /** `upright` ones sit on their hind legs and lean forward to hop; `manners` is how much they look around, stand up and feed while they rest. */
  | { kind: "hop"; leap: number; height: number; upright?: boolean; manners: number }
  /** Sits on the branch most of the time. `lands` pays the ground a visit; the others only fly a round. */
  | { kind: "perch"; speed: number; flaps: number; hinge: number; lands: boolean; flutter: number }
  | { kind: "hover"; speed: number; flaps: number; hinge: number; flutter: number };

const walk = (speed: number, hip: number, more: { many?: boolean; wriggle?: number } = {}): Motion => ({ kind: "walk", speed, legs: { hip, many: more.many }, wriggle: more.wriggle });
const bird = (flaps: number, lands: boolean): Motion => ({ kind: "perch", speed: 1.5, flaps, hinge: 0.15, lands, flutter: 0 });
const butterfly: Motion = { kind: "perch", speed: 0.75, flaps: 5.5, hinge: 0.03, lands: true, flutter: 0.12 };
/** For butterflies that have no seat, or that dance around one that does. */
export const fluttering: Motion = { kind: "hover", speed: 0.5, flaps: 4.5, hinge: 0.03, flutter: 0.06 };
const bat: Motion = { kind: "hover", speed: 1.1, flaps: 3.2, hinge: 0.1, flutter: 0.05 };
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
  "red-deer": walk(0.55, 0.8),
  "fallow-deer": walk(0.55, 0.55),
  "roe-deer": walk(0.6, 0.65),
  wolf: walk(0.7, 0.66),
  "red-fox": walk(0.7, 0.34),
  lynx: walk(0.55, 0.7),
  "brown-bear": walk(0.45, 0.5),
  "wild-boar": walk(0.55, 0.45),
  squeaker: walk(0.6, 0.27),
  "european-badger": walk(0.38, 0.13),
  raccoon: walk(0.4, 0.23),
  "beech-marten": walk(0.6, 0.18),
  hedgehog: walk(0.2, 0.1),
  "european-fat-dormouse": walk(0.25, 0.12),
  "european-hare": { kind: "hop", leap: 0.42, height: 0.2, manners: 1 },
  "red-squirrel": { kind: "hop", leap: 0.3, height: 0.13, upright: true, manners: 0.45 },
  "common-toad": { kind: "hop", leap: 0.2, height: 0.09, manners: 0.15 },
  "tree-frog": { kind: "hop", leap: 0.28, height: 0.2, manners: 0.15 },
  mole: { kind: "stay" },
  "fire-salamander": walk(0.13, 0.1, { wriggle: 0.09 }),
  "pond-turtle": walk(0.08, 0.1),
  /** The hill stays; its ants are a crowd of their own. */
  "wood-ant": { kind: "sway", amount: 0, sprouts: true },
  "stag-beetle": walk(0.12, 0.17, { many: true }),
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
  "violet-carpenter-bee": { kind: "hover", speed: 0.7, flaps: 11, hinge: 0.09, flutter: 0.03 },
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
export type Place = { room: { out: number; aside: number }; height: number; seed: number };

const TAU = Math.PI * 2;
/** Whoever sits on a stone hops down from it; from a branch nobody does. */
const stoneOf = ({ height }: Place) => (height < 0.5 ? height : 0);
/** Whoever cannot fly stays on its branch. */
const isOnBranch = ({ height }: Place) => height > 0.5;
/** With less room than this, it stays in its place. */
const TOO_NARROW = 0.3;
/** Rising from a seat and settling on it, and how long wings take to open or close there, in seconds. */
const [LIFT, UNFOLD] = [0.65, 0.42];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const vary = (seed: number, turn: number) => (Math.sin(seed * 91.7 + turn * 47.3) * 4375.85) % 1;
const between = (low: number, high: number, seed: number, turn: number) => low + (high - low) * Math.abs(vary(seed, turn));

const relaxed: Limbs = { press: 0, stretch: 0, hind: 0, front: 0, nod: 0, look: 0, ears: 0, rear: 0 };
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

type Keys = [at: number, value: number][];
/** Goes from one value to the next without a jerk. */
function through(keys: Keys, at: number) {
  const next = keys.findIndex(([moment]) => moment >= at);
  if (next <= 0) {
    return next === 0 ? keys[0][1] : keys[keys.length - 1][1];
  }
  const [[from, low], [to, high]] = [keys[next - 1], keys[next]];
  return low + (high - low) * ease((at - from) / (to - from));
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
  // An ear flicks for no reason at all.
  const flick = Math.max(0, Math.sin(time * 1.7 + seed * 20) - 0.93) * 6 * Math.sin(time * 26) * calm * motion.manners;
  const limbs = Object.fromEntries(Object.entries(hop.limbs).map(([part, value]) => [part, value + (doing[part as keyof Limbs] ?? 0) * amount])) as Limbs;
  return { up: hop.up, tilt: hop.tilt, turn: (facing(mood - 1) + (facing(mood) - facing(mood - 1)) * hop.along) * calm, limbs: { ...limbs, ears: limbs.ears + flick } };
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

/** What it is doing after `time` seconds in its place. The same input always gives the same pose. */
export function poseAt(motion: Motion, place: Place, time: number): Pose {
  const { room, seed } = place;
  const glance = Math.sin(time * (0.35 + seed * 0.2) + seed * 9) * 0.12 * Math.min(1, time / 3);
  switch (motion.kind) {
    case "sway":
      return resting;
    case "stay":
      return { ...resting, turn: glance };
    case "walk":
    case "hop": {
      if (room.out < TOO_NARROW || isOnBranch(place)) {
        return motion.kind === "hop" ? { ...resting, ...idleAt(motion, seed, time) } : { ...resting, turn: glance * 2 };
      }
      // Slow animals do not get as far.
      const speed = motion.kind === "walk" ? motion.speed : motion.leap * 1.7;
      const out = Math.min(room.out, speed * 4);
      const aside = Math.min(room.aside, out * 0.7);
      const half = (out + aside * 1.2) / speed;
      const durations = [between(4, 12, seed, 1), 0.9, half, between(3, 8, seed, 2), half, 0.9];
      const { step, share, cycle } = stepAt(durations, time);
      const side = cycle % 2 ? -1 : 1;
      const home = round(0, out, aside, side).turn;
      const legs = { stride: 0, strideAt: 0 };
      if (motion.kind === "hop") {
        return hoppingAt(motion, place, { step, share, cycle, seconds: durations[step], out, aside, speed });
      }
      if (step === 0) {
        return { ...resting, turn: glance };
      }
      if (step === 1 || step === 5) {
        const [from, to] = step === 1 ? [0, home] : [round(1, out, aside, side).turn, side * TAU];
        return { ...resting, turn: from + (to - from) * ease(share) + glance, stride: Math.sin(share * Math.PI) * 0.45, strideAt: share * TAU * 1.5 };
      }
      if (step === 3) {
        return { ...resting, ...round(0.5, out, aside, side), turn: round(0.5, out, aside, side).turn + glance };
      }
      const base = step === 2 ? 0 : 0.5;
      legs.stride = Math.min(1, Math.sin(share * Math.PI) * 1.6);
      legs.strideAt = ease(share) * half * TAU * 1.3;
      const at = round(base + ease(share) / 2, out, aside, side);
      return { ...resting, ...at, turn: at.turn + glance, ...legs, up: Math.abs(Math.sin(legs.strideAt)) * 0.012 * legs.stride };
    }
    case "perch": {
      const flapAt = time * motion.flaps * TAU;
      const out = room.out * 1.1;
      const aside = room.aside * 1.3;
      const leg = (out + aside * 1.2) / motion.speed;
      const farUp = motion.lands ? -place.height + 0.02 : 0.45;
      const durations = [between(6, 16, seed, 1), LIFT, leg, motion.lands ? between(3, 7, seed, 2) : 0.001, leg, LIFT];
      const { step, share, cycle } = stepAt(durations, time);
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
      const { step, share, cycle } = stepAt([between(2, 5, seed, 1), 0.7, half, between(1.5, 4, seed, 2), half, 0.7], time);
      const side = cycle % 2 ? -1 : 1;
      const [first, last] = [round(0, out, aside, side).turn, round(1, out, aside, side).turn];
      const progress = [0, 0, ease(share) / 2, 0.5, 0.5 + ease(share) / 2, 1][step];
      const at = round(progress, out, aside, side);
      const turn = step === 0 ? 0 : step === 1 ? first * ease(share) : step === 5 ? last + (side * TAU - last) * ease(share) : at.turn;
      return { ...resting, out: at.out, aside: at.aside + bob.aside, up: bob.up + Math.sin(progress * Math.PI) * 0.25, turn: turn + glance, ...flying };
    }
  }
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
  return { sway: 1.5, stay: 1.1, walk: 2.4, hop: 2.2, perch: 2.4, hover: 2.4 }[motion.kind];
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
    case "stay":
      return { pose: { ...resting, up: -0.7 * (1 - ease(progress)) }, across: 1, high: 1, grown: 1, done };
    case "walk":
    case "hop": {
      const [walking, turning] = [clamp(progress / 0.75), ease((progress - 0.75) / 0.25)];
      const onBranch = isOnBranch(place);
      // On a branch it comes from the trunk, everywhere else from the edge of the clearing.
      const far = onBranch ? -0.7 : motion.kind === "walk" ? Math.min(2.2, motion.speed * 4) : motion.leap * 5;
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
      return { pose: { ...resting, out: far * (1 - ease(walking)), turn, stride: progress < 0.75 ? Math.sin(walking * Math.PI) : Math.sin(turning * Math.PI) * 0.45, strideAt: progress * 18 }, across: size, high: size, grown: 1, done };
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
