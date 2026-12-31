import type { SpeciesId } from "../../../../game/engine/cards";
import { clamp, ease } from "./easing";

type Spot = [x: number, y: number];
/**
 * How an animal looks at somebody. `neck` is where it begins to turn and `head` where it is fully turned, in the measurements of the finished model;
 * those with joints of their own do not need them. `aside` is how far its eyes sit from the direction of its nose, and `most` how far the neck turns, in radians.
 */
export type Gaze = { neck?: Spot; head?: Spot; aside: number; most: number };

/** Bats and moles find their way without their eyes, insects cannot turn theirs, and so none of them is here. */
export const gazeOf: Partial<Record<SpeciesId, Gaze>> = {
  wolf: { neck: [0.45, 0.97], head: [0.83, 1.25], aside: 0, most: 1.2 },
  "red-fox": { neck: [0.36, 0.53], head: [0.6, 0.74], aside: 0, most: 1.2 },
  lynx: { neck: [0.46, 0.97], head: [0.74, 1.22], aside: 0, most: 1.2 },
  "brown-bear": { neck: [0.6, 0.93], head: [0.99, 1.09], aside: 0, most: 0.8 },
  "european-badger": { neck: [0.4, 0.32], head: [0.64, 0.35], aside: 0.2, most: 0.7 },
  raccoon: { neck: [0.32, 0.41], head: [0.56, 0.53], aside: 0, most: 1 },
  "beech-marten": { neck: [0.38, 0.34], head: [0.61, 0.48], aside: 0, most: 1.1 },
  hedgehog: { neck: [0.2, 0.27], head: [0.4, 0.24], aside: 0.5, most: 0.45 },
  "european-fat-dormouse": { neck: [0.18, 0.26], head: [0.33, 0.34], aside: 0.7, most: 0.8 },
  // Whoever is hunted sees to the sides, and shows one eye.
  "wild-boar": { neck: [0.5, 0.76], head: [0.84, 0.74], aside: 0.8, most: 0.6 },
  squeaker: { neck: [0.29, 0.44], head: [0.49, 0.5], aside: 0.8, most: 0.7 },
  "roe-deer": { neck: [0.34, 0.88], head: [0.61, 1.26], aside: 0.9, most: 1.4 },
  "red-deer": { neck: [0.42, 1.09], head: [0.75, 1.52], aside: 0.9, most: 1.3 },
  "fallow-deer": { neck: [0.38, 0.97], head: [0.66, 1.35], aside: 0.9, most: 1.3 },
  "european-hare": { aside: 1.2, most: 1.1 },
  "red-squirrel": { aside: 0.9, most: 1.1 },
  "common-toad": { aside: 0.7, most: 0.35 },
  "tree-frog": { aside: 0.7, most: 0.35 },
  "fire-salamander": { neck: [0.42, 0.14], head: [0.6, 0.14], aside: 0.8, most: 0.5 },
  "pond-turtle": { neck: [0.3, 0.17], head: [0.55, 0.27], aside: 0.8, most: 0.8 },
  // Birds turn their heads much further, and owls furthest of all; the measurements are those of their bodies.
  "great-spotted-woodpecker": { aside: 1, most: 2.2 },
  chaffinch: { aside: 1, most: 2.2 },
  bullfinch: { aside: 1, most: 2.2 },
  "eurasian-jay": { aside: 0.9, most: 2.2 },
  goshawk: { aside: 0.5, most: 2.2 },
  "tawny-owl": { aside: 0, most: 2.8 }
};

/** Seconds: it turns its head, looks for a moment, and goes back to what it did. */
export const GLANCE = { turns: 0.55, looks: 2.1, returns: 0.7 };
export const GLANCE_SECONDS = GLANCE.turns + GLANCE.looks + GLANCE.returns;
/** How far it looks, from 0 to 1. */
export const glanceAt = (since: number) => Math.min(ease(since / GLANCE.turns), ease((GLANCE_SECONDS - since) / GLANCE.returns));

export const wrapped = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** How far it has to turn until an eye faces whoever is at this angle from its nose. With eyes at the sides it takes the nearer one. */
export function turnTowards(angle: number, aside: number): number {
  const [left, right] = [wrapped(angle - aside), wrapped(angle + aside)];
  return Math.abs(left) <= Math.abs(right) ? left : right;
}

/** The neck turns as far as it can and the body does the rest, up to `body`. */
export function sharedTurn(turn: number, most: number, body = Math.PI): { neck: number; body: number } {
  const neck = clamp(Math.abs(turn) / most) * most * Math.sign(turn);
  return { neck, body: clamp(Math.abs(turn - neck) / body) * body * Math.sign(turn) };
}

export const glanceShader = /* glsl */ `
uniform vec4 uNape;   // where the neck begins and where the head is
uniform vec2 uGlance; // how far the head turns to the side and up
/** The neck twists little by little from the shoulders to the head. Legs that stand in front of it stay on the ground. */
void glance(inout vec3 point, inout vec3 normal, vec3 rest) {
  vec2 neck = uNape.zw - uNape.xy;
  float head = smoothstep(0.0, 1.0, dot(rest.xy - uNape.xy, neck) / dot(neck, neck)) * smoothstep(0.35, 0.6, rest.y / uNape.y);
  float up = uGlance.y * head;
  point.xy = uNape.zw + turned(point.xy - uNape.zw, up);
  normal.xy = turned(normal.xy, up);
  float aside = uGlance.x * head;
  vec2 axis = vec2(mix(uNape.x, uNape.z, 0.5), 0.0);
  point.xz = axis + turned(point.xz - axis, aside);
  normal.xz = turned(normal.xz, aside);
}
`;
