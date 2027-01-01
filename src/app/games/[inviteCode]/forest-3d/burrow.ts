import { between, clamp, ease, vary } from "./easing";
import type { Place } from "./motion";

/** So many holes a mole digs around its tree; after that it only comes up in one of them. */
export const HILLS = 5;
/** How long it stays with one hole, in seconds: on its way below the ground, digging, up, and down again. */
export const VISIT = 10;
const [WAY, DIGS, RISES, SINKS] = [1.7, 2.6, 0.8, 0.7];
/** Deep enough for nothing of it to be seen. */
export const DEPTH = 0.6;
/** Where the holes are, all the way around the trunk: how far from the first one, in radians, and how much further out. Right beside the trunk other animals stand. */
const SPOTS = [[0, 0], [0.8, 0.2], [2.3, 0.04], [-2.3, 0.24], [-0.85, 0.1]];
/** With less room than this, other animals live around the tree too. */
const LEAST = { out: 0.3, aside: 0.5 };
/** The heap grows with each of three pushes. */
const push = (share: number) => [0, 1, 2].reduce((grown, step) => grown + ease(clamp(share) * 3.6 - step * 1.2) / 3, 0);

const isRoomy = ({ room, tree }: Place) => tree !== undefined && room.out >= LEAST.out && room.aside >= LEAST.aside;
type Around = { angle: number; away: number };
/** Where one of its holes is, seen from the trunk. Every mole goes its own way around, and not in a perfect circle. */
function aroundTree(place: Place, hole: number): Around {
  const spot = isRoomy(place) ? hole : 0;
  const [angle, further] = SPOTS[spot];
  const own = spot === 0 ? 0 : vary(place.seed, spot + 20) * 0.14;
  return { angle: (angle + own) * (place.seed > 0.5 ? 1 : -1), away: (place.tree?.away ?? 0) + further };
}
const fromPlace = ({ tree }: Place, { angle, away }: Around) => ({ out: Math.cos(angle) * away - (tree?.away ?? 0), aside: Math.sin(angle) * away });
/** Where one of its holes is, seen from its place. */
export const holeAt = (place: Place, hole: number): { out: number; aside: number } => fromPlace(place, aroundTree(place, hole));

/** Which hole it comes out of: first a new one every time, then any of them, but never the same one twice in a row. */
export function holeOf(seed: number, visit: number): number {
  if (visit < HILLS) {
    return visit;
  }
  const any = (turn: number, holes: number[]) => holes[Math.floor(Math.abs(vary(seed, turn * 1.9 + 3)) * holes.length) % holes.length];
  const all = Array.from({ length: HILLS }, (_, hole) => hole);
  if (visit % 2 === 0) {
    return any(visit, all);
  }
  const taken = [visit === HILLS ? HILLS - 1 : any(visit - 1, all), any(visit + 1, all)];
  return any(visit, all.filter((hole) => !taken.includes(hole)));
}

const facing = (seed: number, visit: number) => (visit === 0 ? 0 : (vary(seed, visit * 2.3 + 1) % 1) * 1.1);

/** What a mole does after `time` seconds in its place: where it is, how deep, and how hard it throws earth around. */
export function burrowAt(place: Place, time: number): { out: number; aside: number; deep: number; turn: number; digs: number } {
  const { seed } = place;
  const visit = Math.floor(time / VISIT);
  const since = time - visit * VISIT;
  const isNew = visit < HILLS && isRoomy(place);
  const comesUp = visit === 0 ? -RISES : WAY + (isNew ? DIGS - RISES * 0.5 : 0);
  const goes = between(VISIT - 2, VISIT - SINKS, seed, visit + 0.5);
  const [from, to] = [aroundTree(place, holeOf(seed, Math.max(0, visit - 1))), aroundTree(place, holeOf(seed, visit))];
  // It digs around the trunk, never through it, and takes the shorter way.
  const turned = Math.atan2(Math.sin(to.angle - from.angle), Math.cos(to.angle - from.angle));
  const way = visit === 0 ? 1 : ease(since / WAY);
  const digging = visit > 0 && since > WAY ? Math.min(1, (since - WAY) * 4) * clamp((WAY + (isNew ? DIGS : 0.9) - since) * 3) : 0;
  const at = { angle: from.angle + turned * way, away: from.away + (to.away - from.away) * way };
  return {
    ...fromPlace(place, at),
    deep: DEPTH * (1 - ease((since - comesUp) / RISES) + ease((since - goes) / SINKS)),
    // Away from the trunk, more or less.
    turn: facing(seed, Math.max(0, visit - 1)) * (1 - way) + facing(seed, visit) * way - at.angle,
    digs: digging * (isNew ? 1 : 0.45)
  };
}

/** How far the heap over a hole has grown, from 0 to 1. The first one comes with the mole. */
export function heapAt(place: Place, hole: number, time: number): number {
  if (hole === 0) {
    return 1;
  }
  return isRoomy(place) ? push((time - hole * VISIT - WAY) / DIGS) : 0;
}
/** While the mole arrives. */
export const firstHeap = (share: number) => push(share / 0.7);
