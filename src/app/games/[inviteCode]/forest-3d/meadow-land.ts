import type { Outline } from "./outline";
import { noiseAt } from "./soil-noise";

/** Flat ground in the meadow: the land of one player, or the clearing. */
export type Flat = { x: number; z: number; turn: number; radius: number; outline: Outline };
/** One place of the meadow: how high it is, how far from flat ground, from the middle of a stream, and to whose land it belongs. */
export type Ground = { y: number; edge: number; stream: number; owner: number };

/** The valleys between the players are this deep, and the water stands at the bottom. */
const DEEP = 1.35;
export const WATER = -DEEP - 0.1;
/** Half of the width of a stream. */
export const STREAM = 1.5;
/** Just below the ground of the players, which covers it. */
const COVERED = -0.07;
/** The hills only begin to fall this far outside, so the edge of the flat ground always lies on them. */
const RIM = 0.6;
/** Further away than this from a stream nothing depends on it any more. */
const NO_STREAM = 18;

export const ease = (value: number) => {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
};

/** A place of the meadow on the map of this flat ground. */
export function onMapOf({ x: atX, z: atZ, turn }: Flat, x: number, z: number): [x: number, z: number] {
  const [awayX, awayZ, cos, sin] = [x - atX, z - atZ, Math.cos(turn), Math.sin(turn)];
  return [awayX * cos - awayZ * sin, awayX * sin + awayZ * cos];
}

/** How far outside its edge a place is; below 0 it is on it. */
export function outside(flat: Flat, x: number, z: number): number {
  const [onX, onZ] = onMapOf(flat, x, z);
  return Math.hypot(onX, onZ) - flat.radius * flat.outline(Math.atan2(onZ, onX));
}

/** The hills around the players, with a stream wherever two of them are equally near. */
export function landAround(flats: Flat[]): (x: number, z: number) => Ground {
  // This is asked for so many places that the turns are worth remembering.
  const maps = flats.map((flat) => ({ ...flat, cos: Math.cos(flat.turn), sin: Math.sin(flat.turn) }));
  /** The two nearest edges. Bends in them make the streams wind. */
  function nearest(x: number, z: number): { first: number; second: number; owner: number } {
    const bend = (noiseAt(x * 0.13 + 50, z * 0.13 + 20) - 0.5) * 5;
    const found = { first: Infinity, second: Infinity, owner: 0 };
    for (let index = 0; index < maps.length; index += 1) {
      const { x: atX, z: atZ, cos, sin, radius, outline } = maps[index];
      const [awayX, awayZ] = [x - atX, z - atZ];
      const straight = Math.hypot(awayX, awayZ) - radius * outline(Math.atan2(awayX * sin + awayZ * cos, awayX * cos - awayZ * sin));
      const away = straight + (index % 2 ? bend : -bend) * ease(straight / 5);
      if (away < found.first) {
        found.second = found.first;
        found.first = away;
        found.owner = index;
      } else if (away < found.second) {
        found.second = away;
      }
    }
    // Around a single one there is no stream.
    found.second = Math.min(found.second, 1000);
    return found;
  }
  /** `free` is how far a stream may leave its straight way here. */
  const winding = (x: number, z: number, free: number) => nearest(x + (noiseAt(x * 0.055 + 200, z * 0.055 + 7) - 0.5) * free, z + (noiseAt(x * 0.055 + 31, z * 0.055 + 90) - 0.5) * free);
  const between = (x: number, z: number, free: number) => {
    const { first, second } = winding(x, z, free);
    return second - first;
  };

  return (x, z) => {
    const { first, second } = nearest(x, z);
    if (first <= 0) {
      return { y: COVERED, edge: first, stream: Infinity, owner: flats.findIndex((flat) => outside(flat, x, z) <= 0) };
    }
    const free = ease((first - 1) / 6) * 9;
    const { first: here, second: there, owner } = winding(x, z, free);
    let stream = there - here;
    if (stream < NO_STREAM) {
      const slope = Math.hypot(between(x + 0.5, z, free) - stream, between(x, z + 0.5, free) - stream) * 2;
      stream = stream / Math.max(0.5, slope) - (noiseAt(x * 0.12 + 8, z * 0.12) - 0.35) * 1.5;
    }
    const wide = Math.min(17, (first + second) / 2);
    const hills = noiseAt(x * 0.017 + 9, z * 0.017 + 4) * 24 + noiseAt(x * 0.05 + 3, z * 0.05) * 5;
    const bumps = 0.8 * ease(first / 6) * (noiseAt(x * 0.16, z * 0.16) - 0.4);
    const slopes = -DEEP * ease((first - RIM) / Math.max(0.5, wide - RIM)) + bumps + hills * ease((first - 3) / 42) * ease((second - first) / 32) + ease((Math.hypot(x, z) - 120) / 90) * 9;
    const banks = Math.max(slopes, WATER + 0.35 + ease(stream / 9) * 0.5);
    return { y: banks - 1.5 * (1 - ease((stream - STREAM * 0.5) / (STREAM * 1.1))), edge: first, stream, owner };
  };
}
