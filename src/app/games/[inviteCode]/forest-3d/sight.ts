import type { Vector3 } from "three";

/** Everybody looks from `eye` at something that reaches this far around `focus`. */
export type Sight = { eye: Vector3; focus: Vector3; reach: number; /** The tree that belongs to it, and stays wherever it stands. */ own?: string };
/** What may stand in the way: thin at the bottom, and wide above `from`. */
export type Obstacle = { x: number; z: number; stem: number; crown: number; from: number; height: number };

export const treeShape = { stem: 0.4, crown: 1.9, from: 1.9, height: 6 };
export const saplingShape = { stem: 0.2, crown: 0.45, from: 0.5, height: 1.4 };

/** Whatever stands this near to the focus belongs to it. */
const OWN_REACH = 1;
const STEPS = 32;

/** This far to the side of a trunk, whoever sits on it is still in plain sight. */
const BESIDE = Math.PI / 3;

/** How far a camera that looks from the direction `from` has to turn until the trunk no longer stands before what is `outwards` of it. */
export function turnAround(from: Vector3, outwards: Vector3): number {
  if (Math.hypot(outwards.x, outwards.z) < 0.1) {
    return 0;
  }
  const angle = Math.atan2(outwards.x, outwards.z) - Math.atan2(from.x, from.z);
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  return Math.sign(turn) * Math.max(0, Math.abs(turn) - BESIDE);
}

/** Whether something hides a part of what everybody looks at. */
export function isInTheWay({ x, z, stem, crown, from, height }: Obstacle, { eye, focus, reach }: Sight): boolean {
  if (Math.hypot(x - focus.x, z - focus.z) < OWN_REACH) {
    return false;
  }
  return Array.from({ length: STEPS }, (_, step) => step / STEPS).some((share) => {
    const [atX, atY, atZ] = [eye.x + (focus.x - eye.x) * share, eye.y + (focus.y - eye.y) * share, eye.z + (focus.z - eye.z) * share];
    // The view is a cone: a point at the eye, and as wide as the thing itself where that stands.
    const wide = reach * share;
    const own = atY + wide > from ? crown : stem;
    return atY - wide < height && Math.hypot(atX - x, atZ - z) < own + wide;
  });
}
