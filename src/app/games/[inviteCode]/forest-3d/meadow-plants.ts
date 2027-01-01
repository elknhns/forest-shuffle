import { Color } from "three";

import { CAVE } from "../../../../game/engine/forest-layout";
import { hash } from "./hash";
import { ease, onMapOf, outside, STREAM, type Flat } from "./meadow-land";
import type { Relief } from "./meadow-relief";
import { noiseAt } from "./soil-noise";

/** A plant of the meadow. `size` is how wide it is and `high` how tall. */
export type Plant = { x: number; y: number; z: number; size: number; high: number; turn: number; color: Color };
/** Grass or a flower on the land of a player: where it is on their map, how ragged the grass around a tree is there, and its tone or what a flower needs. */
export type OwnPlant = Plant & { mapX: number; mapZ: number; ragged: number; kind: number };

/** Grass grows this far from the middle of the meadow; the hills behind it are too far away to see blades on them. */
export const GRASS_REACH = 92;
/** The least distance to a tree that counts as far away. */
export const FAR = 9;
const petals = ["#d8301f", "#4a63c9", "#f6f2e4", "#f0c419", "#a763b8"].map((color) => new Color(color));

/** The ground around the cave and below the sign with the name stays free. */
const isKeptFree = (x: number, z: number) => Math.hypot(x - CAVE.position[0], z - CAVE.position[2]) < 3.1 || (Math.abs(x + 0.4) < 1.1 && Math.abs(z - 5.4) < 0.9);

/** So far into the clearing single tufts still grow. */
export const OVERGROWN = 4;
/** How much of the grass is left so far inside the clearing, from 1 at its edge to 0. It ends in patches. */
const thickness = (inside: number, x: number, z: number) => (inside > OVERGROWN ? 0 : Math.min(1, Math.max(0, 1.1 - inside / OVERGROWN + (noiseAt(x * 0.9 + 12, z * 0.9 + 70) - 0.5) * 0.6)));

/** The tall grass, a tuft for every square with this `spacing`, and the flowers that wait for a forest. The first `players` of the flats belong to players, the others to nobody. */
export function grassOn(relief: Relief, flats: Flat[], players: number, tones: Color[][], spacing: number) {
  const wild: Plant[] = [];
  const own = Array.from({ length: players }, () => ({ grass: [] as OwnPlant[], flowers: [] as OwnPlant[] }));
  const squares = Math.ceil(GRASS_REACH / spacing);
  for (let column = -squares; column < squares; column += 1) {
    for (let row = -squares; row < squares; row += 1) {
      const [x, z] = [(column + hash(column, row)) * spacing, (row + hash(row, column + 0.5)) * spacing];
      const [away, rare] = [Math.hypot(x, z), hash(column + 3, row - 8)];
      if (away > GRASS_REACH || rare > 1 - 0.75 * ease((away - 72) / 20)) {
        continue;
      }
      const ground = relief.at(x, z);
      if (rare > 1 - 0.75 * ease((ground.edge - 10) / 16) || ground.stream < STREAM * 1.15) {
        continue;
      }
      const flat = flats[ground.owner];
      const isFlat = ground.edge < 0.3 && outside(flat, x, z) < 0.25;
      const isOwn = isFlat && ground.owner < players;
      const [mapX, mapZ] = isOwn ? onMapOf(flat, x, z) : [0, 0];
      // The cards of the clearing lie in the open. Towards them there is less and less grass, and it is shorter.
      const thick = isFlat && !isOwn ? thickness(-outside(flat, x, z), x, z) : 1;
      if ((isOwn && isKeptFree(mapX, mapZ)) || hash(column + 17, row + 5) >= thick) {
        continue;
      }
      const [low, high, ears] = tones[ground.owner];
      const wide = noiseAt(x * 0.07 + 5, z * 0.07 + 5) * 0.6 + noiseAt(x * 0.25 + 40, z * 0.25 + 40) * 0.4;
      const plant: Plant = {
        x,
        y: (isFlat ? 0 : ground.y) - 0.03,
        z,
        size: 1 + 0.7 * ease((ground.edge - 8) / 20),
        high: (0.3 + 0.7 * thick) * (0.34 + noiseAt(x * 0.4, z * 0.4) * 0.5 + hash(column, row + 4) * 0.16) * (ground.stream < 4 ? 1.35 : 1),
        turn: hash(column, row + 1) * Math.PI * 2,
        color: low.clone().lerp(high, ease((wide - 0.3) / 0.42)).lerp(ears, ease((noiseAt(x * 0.13 + 77, z * 0.13 + 77) - 0.55) / 0.3) * 0.6).multiplyScalar(0.8 + hash(column, row + 9) * 0.4)
      };
      if (!isOwn) {
        wild.push(plant);
        continue;
      }
      const [tone, ragged] = [hash(column, row + 33), (noiseAt(x * 1.3, z * 1.3) - 0.5) * 1.6];
      own[ground.owner].grass.push({ ...plant, mapX, mapZ, ragged, kind: tone > 0.88 ? 2 : tone > 0.42 ? 1 : 0 });
      const needs = hash(column + 40, row) / (0.05 + Math.max(0, noiseAt(x * 0.22 + 130, z * 0.22 + 9) - 0.45) * 0.6);
      if (needs < 1) {
        const petal = Math.floor(noiseAt(x * 0.09 + 300, z * 0.09) * 6.5 + hash(column, row + 70) * 1.3) % petals.length;
        own[ground.owner].flowers.push({ ...plant, y: 0, size: 1.25, high: plant.high * 1.3 + 0.08, color: petals[petal], mapX, mapZ, ragged, kind: needs });
      }
    }
  }
  return { wild, own };
}

/** Muted, so that the woods in the distance never compete with the forests of the players. */
const leaves = ["#5f7348", "#6e7d4c", "#7f8a52", "#a08a4c", "#a8794a"].map((color) => new Color(color));

/** Bushes along the streams, and woods on the hills far behind the players. */
export function shrubsOn(relief: Relief, mostTrees: number): { bushes: Plant[]; trees: Plant[] } {
  const [bushes, trees]: [Plant[], Plant[]] = [[], []];
  const [olive, dry] = ["#56683c", "#6f7550"].map((color) => new Color(color));
  for (let index = 0; index < 1500; index += 1) {
    const [x, z] = [(hash(index, 21) - 0.5) * 230, (hash(index, 22) - 0.5) * 230];
    const { y, edge, stream } = relief.at(x, z);
    const group = noiseAt(x * 0.09 + 60, z * 0.09 + 31);
    if (edge < 2.5 || stream < 2.6) {
      continue;
    }
    if (edge > 26 && group > 0.55) {
      if (trees.length < mostTrees) {
        const high = 5.5 + hash(index, 23) * 3;
        trees.push({ x, y: y - 0.1, z, size: high, high, turn: hash(index, 24) * 6, color: leaves[Math.floor(hash(index, 26) * leaves.length)] });
      }
      continue;
    }
    if ((stream < 6.5 && group > 0.42) || (edge > 12 && group > 0.68)) {
      const size = 0.7 + hash(index, 25);
      for (let beside = 0; beside < 3; beside += 1) {
        const [atX, atZ] = [x + (hash(index, 30 + beside) - 0.5) * 2.4 * size, z + (hash(index, 40 + beside) - 0.5) * 2.4 * size];
        const ground = relief.at(atX, atZ);
        if (ground.stream > 2.4 && ground.edge > 2) {
          bushes.push({ x: atX, y: ground.y - 0.1, z: atZ, size: size * (0.6 + hash(index, 50 + beside) * 0.6), high: size * (0.6 + hash(index, 55 + beside) * 0.6), turn: beside * 2 + index, color: olive.clone().lerp(dry, hash(index, 60 + beside)) });
        }
      }
    }
  }
  return { bushes, trees };
}

/** How far the nearest tree is for the grass at a place, up to `FAR`. */
export function awayFromTrees({ mapX, mapZ, ragged }: Pick<OwnPlant, "mapX" | "mapZ" | "ragged">, trees: ReadonlyArray<readonly [x: number, z: number]>): number {
  let nearest = Infinity;
  for (const [x, z] of trees) {
    nearest = Math.min(nearest, (x - mapX) ** 2 + (z - mapZ) ** 2);
  }
  return Math.min(FAR, Math.max(0, Math.sqrt(nearest) + ragged));
}
