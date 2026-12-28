/** x and y of the middle of a part, and its radius. */
type Ball = readonly [x: number, y: number, radius: number];
export type BirdBody = { scale: number; rump: Ball; chest: Ball; head: Ball };

/** The recipes put the feet at this height; the finished bird is lowered to stand at 0. */
export const GROUND = 0.075;
/** How much of its slope a body loses in flight. */
export const LEVELLING = 0.85;
/** Where the spread wings begin, seen from the middle of the chest; the height is in chest radii. */
export const SHOULDER = { forward: 0.05, up: 0.5 };

/** Shared by the recipes and by the graphics card, which folds the spread wings back onto the sitting body. */
export const birdBodies = {
  "great-spotted-woodpecker": { scale: 1.22, rump: [-0.11, 0.27, 0.1], chest: [0.02, 0.42, 0.135], head: [0.1, 0.63, 0.098] },
  chaffinch: { scale: 0.98, rump: [-0.16, 0.27, 0.095], chest: [0.03, 0.34, 0.14], head: [0.13, 0.53, 0.094] },
  bullfinch: { scale: 1.02, rump: [-0.16, 0.27, 0.1], chest: [0.03, 0.34, 0.165], head: [0.12, 0.53, 0.108] },
  "tawny-owl": { scale: 1.38, rump: [-0.07, 0.24, 0.14], chest: [0.02, 0.39, 0.175], head: [0.05, 0.64, 0.15] },
  "eurasian-jay": { scale: 1.32, rump: [-0.16, 0.27, 0.1], chest: [0.04, 0.35, 0.138], head: [0.15, 0.55, 0.096] },
  goshawk: { scale: 1.5, rump: [-0.12, 0.29, 0.115], chest: [0.03, 0.42, 0.155], head: [0.11, 0.64, 0.094] }
} as const satisfies Record<string, BirdBody>;
