import { BufferGeometry, Color, Float32BufferAttribute } from "three";

import { CAVE } from "../../../../game/engine/forest-layout";
import type { Biome } from "./biomes";
import { hash } from "./hash";
import { noiseAt } from "./soil-noise";

/** The grass one tree adds: a round patch, and a strip towards the nearest tree that was there before, or towards the cave. */
export type Patch = { x: number; z: number; towards: { x: number; z: number }; grown: number };

export const PATCH_RADIUS = 3.8;
const STRIP_RADIUS = 2.5;
/** How softly two patches flow into each other. */
const BLEND = 0.8;
const BLADE_SPACING = 0.15;
/** Trees within this distance of the cave bring the grass up to it. */
const CAVE_REACH = 6.9;

/** Makes the edge ragged. Any stronger, and it opens bare specks where the grass is thin. */
const wobble = (x: number, z: number) => Math.sin(x * 1.7 + z * 0.6) * 0.08 + Math.sin(z * 2.3 - x * 0.9) * 0.065 + Math.sin(x * 4.1 + z * 3.3) * 0.035;

/** The outermost tufts stand this far outside the edge, and this far inside it the grass has closed. */
const TUFTS = { outside: 2.1, inside: 1.3 };

/**
 * How deep inside the meadow grass begins to grow at this place. It differs from tuft to tuft, in large and in small
 * patches, so that the meadow thins out instead of ending at a line. The shader below does the same.
 */
export function startsAt(x: number, z: number): number {
  const clump = noiseAt(x * 0.7 + 11, z * 0.7 + 47) * 0.3 + noiseAt(x * 2.6 + 71, z * 2.6 + 5) * 0.32 + noiseAt(x * 8.3 + 29, z * 8.3 + 83) * 0.38;
  // Noise like this stays around its middle; stretched, it uses the whole range.
  const spread = Math.min(1, Math.max(0, (clump - 0.22) / 0.56));
  return spread * (TUFTS.inside + TUFTS.outside) - TUFTS.outside;
}

/** Trees only join at the end, so a tree always finds the same neighbour. */
export function patchesFor(trees: Array<{ x: number; z: number }>): Patch[] {
  return trees.map(({ x, z }, index) => {
    const distance = (tree: { x: number; z: number }) => Math.hypot(tree.x - x, tree.z - z);
    const nearest = trees.slice(0, index).reduce((best, tree) => (distance(tree) < distance(best) ? tree : best), trees[0]);
    const [caveX, , caveZ] = CAVE.position;
    // The first tree keeps the cave bare for a while; the grass gets there with its next neighbours.
    const towards = index > 0 && distance({ x: caveX, z: caveZ }) < CAVE_REACH ? { x: caveX, z: caveZ } : { x: nearest.x, z: nearest.z };
    return { x, z, towards, grown: 1 };
  });
}

/** What a patch adds at this place. The shader below does the same. */
function share({ x, z, towards, grown }: Patch, atX: number, atZ: number): number {
  if (grown <= 0) {
    return 0;
  }
  const [alongX, alongZ] = [(towards.x - x) * grown, (towards.z - z) * grown];
  const length = alongX * alongX + alongZ * alongZ;
  const part = length === 0 ? 0 : Math.min(1, Math.max(0, ((atX - x) * alongX + (atZ - z) * alongZ) / length));
  const round = PATCH_RADIUS * grown - Math.hypot(atX - x, atZ - z);
  const strip = STRIP_RADIUS * grown - Math.hypot(atX - x - alongX * part, atZ - z - alongZ * part);
  return Math.exp(Math.max(round, strip) / BLEND);
}

/** How far inside the grass a place is; below 0 the soil is bare. */
export function depthAt(patches: Patch[], x: number, z: number): number {
  return BLEND * Math.log(patches.reduce((sum, patch) => sum + share(patch, x, z), 1e-6)) + wobble(x, z);
}

export const meadowShader = /* glsl */ `
float meadowStart(vec2 at) {
  float clump = soilNoise(at * 0.7 + vec2(11.0, 47.0)) * 0.3 + soilNoise(at * 2.6 + vec2(71.0, 5.0)) * 0.32 + soilNoise(at * 8.3 + vec2(29.0, 83.0)) * 0.38;
  return clamp((clump - 0.22) / 0.56, 0.0, 1.0) * ${(TUFTS.inside + TUFTS.outside).toFixed(2)} - ${TUFTS.outside.toFixed(2)};
}
uniform highp sampler2D uPatches;
uniform int uPatchCount;
/** Below 1 at the foot of a tree, where little light gets to. */
float footShade = 1.0;
float meadowDepth(vec2 at) {
  float sum = 1e-6;
  for (int index = 0; index < uPatchCount; index++) {
    vec4 ends = texelFetch(uPatches, ivec2(index, 0), 0);
    float grown = texelFetch(uPatches, ivec2(index, 1), 0).x;
    if (grown <= 0.0) continue;
    vec2 along = (ends.zw - ends.xy) * grown;
    vec2 away = at - ends.xy;
    footShade *= 1.0 - 0.5 * grown * exp(-dot(away, away) * 1.1);
    float part = clamp(dot(away, along) / max(dot(along, along), 1e-6), 0.0, 1.0);
    float round_ = ${PATCH_RADIUS.toFixed(2)} * grown - length(away);
    float strip = ${STRIP_RADIUS.toFixed(2)} * grown - length(away - along * part);
    sum += exp(max(round_, strip) / ${BLEND.toFixed(2)});
  }
  return ${BLEND.toFixed(2)} * log(sum) + sin(at.x * 1.7 + at.y * 0.6) * 0.08 + sin(at.y * 2.3 - at.x * 0.9) * 0.065 + sin(at.x * 4.1 + at.y * 3.3) * 0.035;
}
`;

/**
 * The blades on the ground that the last of these patches adds, in the order in which its grass reaches them.
 * `countAt(grown)` tells how many of the geometry's indices to draw by then.
 */
export function bladesOf(patches: Patch[], grass: Biome["grass"]): { geometry: BufferGeometry; countAt(grown: number): number } {
  const [patch, before] = [patches[patches.length - 1], patches.slice(0, -1)];
  const { x, z, towards } = patch;
  const margin = PATCH_RADIUS + 3;
  const steps = 16;
  const blades: Array<{ x: number; z: number; column: number; row: number; step: number; edge: boolean }> = [];
  const [fromColumn, toColumn] = [Math.min(x, towards.x) - margin, Math.max(x, towards.x) + margin].map((edge) => Math.round(edge / BLADE_SPACING));
  const [fromRow, toRow] = [Math.min(z, towards.z) - margin, Math.max(z, towards.z) + margin].map((edge) => Math.round(edge / BLADE_SPACING));
  for (let column = fromColumn; column <= toColumn; column += 1) {
    for (let row = fromRow; row <= toRow; row += 1) {
      const [atX, atZ] = [(column + hash(column, row)) * BLADE_SPACING, (row + hash(row, column + 0.5)) * BLADE_SPACING];
      const inCave = Math.hypot(atX - CAVE.position[0], atZ - CAVE.position[2]) < 1.8;
      // A few blades stray from their tuft, which hides where the paint ends.
      const start = startsAt(atX, atZ) + (hash(column + 9, row - 4) - 0.6) * 0.5;
      if (inCave || depthAt(patches, atX, atZ) < start || depthAt(before, atX, atZ) >= start) {
        continue;
      }
      let step = 1;
      while (step < steps && depthAt([...before, { ...patch, grown: step / steps }], atX, atZ) < start) {
        step += 1;
      }
      blades.push({ x: atX, z: atZ, column, row, step, edge: depthAt(patches, atX, atZ) < TUFTS.inside });
    }
  }
  blades.sort((a, b) => a.step - b.step);

  const [lush, bright, straw] = [grass.lush, grass.bright, grass.straw].map((color) => new Color(color));
  const [positions, colors, normals, faces]: number[][] = [[], [], [], []];
  blades.forEach((blade, index) => {
    const [lean, tone, facing, kind] = [3, 4, 5, 6].map((salt) => hash(blade.column + salt * 17, blade.row - salt * 5));
    const fromTrunk = Math.min(...patches.map((tree) => Math.hypot(blade.x - tree.x, blade.z - tree.z)));
    // Short where the small animals live, taller at the trunks and, in tufts, between the trees.
    const tall = fromTrunk < 0.75 || (fromTrunk > 2.6 && kind > 0.55);
    const height = (tall ? 0.13 + tone * 0.18 : 0.045 + tone * 0.05) * (blade.edge ? 1.25 : 1);
    const [wideX, wideZ] = [Math.cos(facing * Math.PI) * 0.016, Math.sin(facing * Math.PI) * 0.016];
    positions.push(blade.x - wideX, 0, blade.z - wideZ, blade.x + wideX, 0, blade.z + wideZ, blade.x + (lean - 0.5) * height, height, blade.z + (tone - 0.5) * height);
    const color = lush.clone().lerp(bright, tone).lerp(straw, kind > (blade.edge ? 0.55 : 0.9) ? 0.5 : 0);
    colors.push(...[0.85, 0.85, 1.2].flatMap((light) => [color.r * light, color.g * light, color.b * light]));
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    // Both sides are lit from above, so no blade looks black from behind.
    faces.push(index * 3, index * 3 + 1, index * 3 + 2, index * 3, index * 3 + 2, index * 3 + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(faces);
  const upTo = Array.from({ length: steps + 1 }, (_, step) => blades.filter((blade) => blade.step <= step).length * 6);
  return { geometry, countAt: (grown) => upTo[Math.floor(Math.min(1, Math.max(0, grown)) * steps)] };
}
