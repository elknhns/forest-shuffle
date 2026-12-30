import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry } from "three";
import { SimplifyModifier } from "three/examples/jsm/modifiers/SimplifyModifier.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Detail } from "./catalog";
import type { Blades } from "./leaf-blade";
import type { LeafMorph } from "./leaf-morph";
import { woodIn } from "./wood";

/**
 * Sculpts an animal from bones. Each bone is a tapered capsule; neighbouring bones melt
 * into each other, and the skin is one smooth mesh with colours blended between them.
 */

export type Point = readonly [x: number, y: number, z: number];
export type Bone = {
  from: Point;
  to: Point;
  /** Thickness at both ends. */
  radius: readonly [number, number];
  color: string;
  endColor?: string;
  /** How softly this bone melts into the rest. */
  blend?: number;
  /** Makes the bone thinner from side to side (above 1) or front to back. */
  flattenZ?: number;
  flattenX?: number;
  flattenY?: number;
};
/** Changes the colour of a skin point, for example to add spots. */
export type Paint = (color: Color, point: Point, normal: Point) => void;

/** The same bones on the other side of the body. */
export const mirrored = (bones: Bone[]): Bone[] => [
  ...bones,
  ...bones.map((bone) => ({ ...bone, from: flip(bone.from), to: flip(bone.to) }))
];
const flip = ([x, y, z]: Point): Point => [x, y, -z];

export const smoothstep = (low: number, high: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Repeatable noise from 0 to 1 that varies smoothly in space. */
export function noise(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [smoothstep(0, 1, x - ix), smoothstep(0, 1, y - iy), smoothstep(0, 1, z - iz)];
  let value = 0;
  for (let corner = 0; corner < 8; corner += 1) {
    const [dx, dy, dz] = [corner & 1, (corner >> 1) & 1, corner >> 2];
    const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
    value += weight * hash(ix + dx, iy + dy, iz + dz);
  }
  return value;
}

function hash(x: number, y: number, z: number): number {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 873357470);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/** The shape that the bones make together: how far a point is from its skin (negative inside), and its colour. */
function shapeOf(bones: Bone[]) {
  const prepared = bones.map((bone) => ({ ...bone, start: new Color(bone.color), end: new Color(bone.endColor ?? bone.color) }));
  type Prepared = (typeof prepared)[number];

  let along = 0;
  function boneDistance(bone: Prepared, x: number, y: number, z: number): number {
    const { from, to, radius, flattenX = 1, flattenY = 1, flattenZ = 1 } = bone;
    const [bx, by, bz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const [px, py, pz] = [x - from[0], y - from[1], z - from[2]];
    const length = bx * bx + by * by + bz * bz;
    along = length === 0 ? 0 : Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / length));
    const dx = (px - bx * along) * flattenX;
    const dy = (py - by * along) * flattenY;
    const dz = (pz - bz * along) * flattenZ;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (radius[0] + (radius[1] - radius[0]) * along);
  }
  function distance(x: number, y: number, z: number): number {
    let result = 1e3;
    for (const bone of prepared) {
      const next = boneDistance(bone, x, y, z);
      const blend = bone.blend ?? 0.05;
      const overlap = Math.max(blend - Math.abs(result - next), 0) / blend;
      result = Math.min(result, next) - overlap * overlap * blend * 0.25;
    }
    return result;
  }

  function colorAt([x, y, z]: Point, result: Color): void {
    let [r, g, b, total] = [0, 0, 0, 0];
    for (const bone of prepared) {
      const weight = Math.exp(-Math.max(0, boneDistance(bone, x, y, z)) / 0.018);
      const { start, end } = bone;
      r += weight * (start.r + (end.r - start.r) * along);
      g += weight * (start.g + (end.g - start.g) * along);
      b += weight * (start.b + (end.b - start.b) * along);
      total += weight;
    }
    result.setRGB(r / total, g / total, b / total);
  }  return { distance, colorAt };
}

/** Where the skin is when you come from the side at this height, for placing eyes on it. */
export function skinFromSide(bones: Bone[], x: number, y: number): Point {
  const { distance } = shapeOf(bones);
  let z = 0.6;
  while (z > 0 && distance(x, y, z) > 0) {
    z -= 0.001;
  }
  return [x, y, z];
}

export function sculpt(bones: Bone[], detail: number, paint: Paint): BufferGeometry {
  const { distance, colorAt } = shapeOf(bones);

  // --- Sample the shape on a grid, then place one vertex in every cell the skin passes through ---
  const reach = (axis: number, sign: 1 | -1) =>
    Math.max(...bones.flatMap(({ from, to, radius }) => [sign * from[axis] + radius[0], sign * to[axis] + radius[1]])) + detail * 3;
  const low = [0, 1, 2].map((axis) => -reach(axis, -1));
  const size = [0, 1, 2].map((axis) => Math.ceil((reach(axis, 1) - low[axis]) / detail) + 1);
  const index = (x: number, y: number, z: number) => x + size[0] * (y + size[1] * z);
  const samples = new Float32Array(size[0] * size[1] * size[2]);
  for (let z = 0; z < size[2]; z += 1) {
    for (let y = 0; y < size[1]; y += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        samples[index(x, y, z)] = distance(low[0] + x * detail, low[1] + y * detail, low[2] + z * detail);
      }
    }
  }

  const vertexAt = new Int32Array(samples.length).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const steps = [1, size[0], size[0] * size[1]];
  const skin = new Color();

  for (let z = 0; z < size[2] - 1; z += 1) {
    for (let y = 0; y < size[1] - 1; y += 1) {
      for (let x = 0; x < size[0] - 1; x += 1) {
        const cell = index(x, y, z);
        const sum = [0, 0, 0];
        let crossings = 0;
        for (let corner = 0; corner < 8; corner += 1) {
          const offset = [corner & 1, (corner >> 1) & 1, corner >> 2];
          const here = samples[cell + offset[0] * steps[0] + offset[1] * steps[1] + offset[2] * steps[2]];
          for (let axis = 0; axis < 3; axis += 1) {
            if (offset[axis] === 1) {
              continue;
            }
            const there = samples[cell + offset[0] * steps[0] + offset[1] * steps[1] + offset[2] * steps[2] + steps[axis]];
            if (here < 0 !== there < 0) {
              crossings += 1;
              for (let part = 0; part < 3; part += 1) {
                sum[part] += offset[part] + (part === axis ? here / (here - there) : 0);
              }
            }
          }
        }
        if (crossings === 0) {
          continue;
        }

        let point = [x, y, z].map((value, axis) => low[axis] + (value + sum[axis] / crossings) * detail) as [number, number, number];
        const normal = slope(point);
        const error = distance(...point);
        point = point.map((value, axis) => value - normal[axis] * Math.max(-detail, Math.min(detail, error))) as typeof point;

        vertexAt[cell] = positions.length / 3;
        positions.push(...point);
        normals.push(...normal);
        colorAt(point, skin);
        paint(skin, point, normal);
        colors.push(skin.r, skin.g, skin.b);
      }
    }
  }

  // --- Join the four cells around every grid edge that crosses the skin ---
  for (let z = 1; z < size[2] - 1; z += 1) {
    for (let y = 1; y < size[1] - 1; y += 1) {
      for (let x = 1; x < size[0] - 1; x += 1) {
        const cell = index(x, y, z);
        for (let axis = 0; axis < 3; axis += 1) {
          const inside = samples[cell] < 0;
          if (inside === samples[cell + steps[axis]] < 0) {
            continue;
          }
          const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
          const [a, b, c, d] = [vertexAt[cell], vertexAt[cell - u], vertexAt[cell - u - v], vertexAt[cell - v]];
          faces.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  return geometry;

  function slope([x, y, z]: Point): [number, number, number] {
    const step = detail * 0.5;
    const [nx, ny, nz] = [
      distance(x + step, y, z) - distance(x - step, y, z),
      distance(x, y + step, z) - distance(x, y - step, z),
      distance(x, y, z + step) - distance(x, y, z - step)
    ];
    const length = Math.hypot(nx, ny, nz) || 1;
    return [nx / length, ny / length, nz / length];
  }
}

/** Flattens everything below the ground, where nobody would see it. */
export function cutAtGround(skin: BufferGeometry): BufferGeometry {
  const position = skin.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    position.setY(vertex, Math.max(-0.04, position.getY(vertex)));
  }
  return skin;
}

/** Joins separately made pieces into one model. */
export function finish(pieces: BufferGeometry[]): BufferGeometry {
  const indexed = pieces.map((piece) => (piece.index ? piece : mergeVertices(piece)));
  const result = mergeGeometries(indexed);
  const morphs: LeafMorph[] = [];
  const blades: Blades[] = [];
  let first = 0;
  for (const piece of indexed) {
    const morph = piece.userData.morph as LeafMorph | undefined;
    if (morph) {
      morphs.push({ ...morph, first });
    }
    if (piece.userData.blades) {
      blades.push({ ...(piece.userData.blades as Omit<Blades, "first">), first });
    }
    first += piece.getAttribute("position").count;
  }
  result.userData = { morphs, blades, wood: woodIn(indexed) };
  return result;
}

/** Keeps about this share of the vertices, for models seen from afar. */
export async function simplified(geometry: BufferGeometry, share: number): Promise<BufferGeometry> {
  const color = geometry.getAttribute("color");
  // The simplifier respects texture coordinates but not colours, so the markings travel as those.
  const markings = Array.from({ length: color.count }, (_, vertex) => [color.getX(vertex) * 2, color.getZ(vertex) * 2]).flat();
  geometry.setAttribute("uv", new Float32BufferAttribute(markings, 2));
  const result = await new SimplifyModifier().modify(geometry, Math.floor(color.count * (1 - share)));
  result.deleteAttribute("uv");
  return result;
}

/** Short hairs that lie along the skin, from the head towards the tail. `length` may differ per place. */
export function fur(skin: BufferGeometry, count: number, length: (point: Point) => number, { lift = 0.32, width: thickness = 0.0032, tip: tipLight = 1.12, vary = 0.34 } = {}): BufferGeometry {
  const [position, normal, color] = ["position", "normal", "color"].map((name) => skin.getAttribute(name));
  const [positions, normals, colors]: number[][] = [[], [], []];
  for (let hair = 0; hair < count; hair += 1) {
    const vertex = Math.floor(hash(hair, 11, 3) * position.count);
    const root: Point = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)];
    const [nx, ny, nz] = [normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex)];
    const reach = length(root) * (0.6 + hash(hair, 5, 7) * 0.8);
    if (reach <= 0) {
      continue;
    }
    // Backwards and a little down, kept close to the skin.
    const lean = [-1, -0.35, (hash(hair, 2, 9) - 0.5) * 0.5];
    const into = lean[0] * nx + lean[1] * ny + lean[2] * nz;
    const flow = [lean[0] - into * nx, lean[1] - into * ny, lean[2] - into * nz];
    const side = [ny * flow[2] - nz * flow[1], nz * flow[0] - nx * flow[2], nx * flow[1] - ny * flow[0]];
    const width = thickness / (Math.hypot(...side) || 1);
    const shade = 1.01 + (hash(hair, 8, 1) - 0.5) * vary;
    const tip = root.map((value, axis) => value + flow[axis] * reach + [nx, ny, nz][axis] * reach * lift);
    // In this order the hair faces outwards, so it is lit like the skin below it.
    positions.push(...root.map((value, axis) => value + side[axis] * width), ...root.map((value, axis) => value - side[axis] * width), ...tip);
    for (const light of [shade, shade, shade * tipLight]) {
      normals.push(nx, ny, nz);
      colors.push(Math.min(1, color.getX(vertex) * light), Math.min(1, color.getY(vertex) * light), Math.min(1, color.getZ(vertex) * light));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, index) => index));
  return geometry;
}

/** A small round detail, such as an eye or a nose. */
export function bead(at: Point, size: Point, color: string, detail: Detail): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, detail === "near" ? 2 : 0);
  geometry.deleteAttribute("uv");
  geometry.scale(...size);
  geometry.translate(...at);
  const { r, g, b } = new Color(color);
  geometry.setAttribute("color", new Float32BufferAttribute(Array.from({ length: geometry.getAttribute("position").count }, () => [r, g, b]).flat(), 3));
  return geometry;
}

/** Two dark eyes, each with a small glint. */
export const eyes = ([x, y, z]: Point, size: number, detail: Detail): BufferGeometry[] =>
  [1, -1].flatMap((side) => [
    bead([x, y, z * side], [size, size, size * 0.7], "#1a100b", detail),
    bead([x + size * 0.35, y + size * 0.4, z * side + side * size * 0.55], [size * 0.26, size * 0.26, size * 0.2], "#ffffff", detail)
  ]);
