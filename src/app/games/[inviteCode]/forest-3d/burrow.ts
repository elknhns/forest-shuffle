import { between, clamp, ease, vary } from "./easing";
import type { Place } from "./motion";

/** So many holes a mole digs around its place; after that it only comes up in one of them. */
export const HILLS = 5;
/** How long it stays with one hole, in seconds: on its way below the ground, digging, up, and down again. */
export const VISIT = 10;
const [WAY, DIGS, RISES, SINKS] = [1.7, 2.6, 0.8, 0.7];
/** Deep enough for nothing of it to be seen. */
export const DEPTH = 0.6;
/** Where the holes are, compared with the room that the mole has. */
const SPOTS = [[0, 0], [0.72, 0.42], [0.12, -0.95], [0.8, -0.5], [0.06, 1]];
const REACH = { out: 0.72, aside: 0.62, least: 0.3 };
/** The heap grows with each of three pushes. */
const push = (share: number) => [0, 1, 2].reduce((grown, step) => grown + ease(clamp(share) * 3.6 - step * 1.2) / 3, 0);

const isRoomy = ({ room }: Place) => room.out >= REACH.least;
/** Where one of its holes is, seen from its place. */
export function holeAt(place: Place, hole: number): { out: number; aside: number } {
  const [out, aside] = SPOTS[isRoomy(place) ? hole : 0];
  return { out: out * Math.min(place.room.out, REACH.out), aside: aside * Math.min(place.room.aside, REACH.aside) * (place.seed > 0.5 ? 1 : -1) };
}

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
  const [from, to] = [holeAt(place, holeOf(seed, Math.max(0, visit - 1))), holeAt(place, holeOf(seed, visit))];
  const way = visit === 0 ? 1 : ease(since / WAY);
  const digging = visit > 0 && since > WAY ? Math.min(1, (since - WAY) * 4) * clamp((WAY + (isNew ? DIGS : 0.9) - since) * 3) : 0;
  return {
    out: from.out + (to.out - from.out) * way,
    aside: from.aside + (to.aside - from.aside) * way,
    deep: DEPTH * (1 - ease((since - comesUp) / RISES) + ease((since - goes) / SINKS)),
    turn: facing(seed, Math.max(0, visit - 1)) * (1 - way) + facing(seed, visit) * way,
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
