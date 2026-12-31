import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

import { hash } from "./hash";
import { noiseAt } from "./soil-noise";

function shape(positions: number[], colors: number[], normals?: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals ?? positions.map((_, index) => (index % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/** Eight blades of tall grass, up to 1 high. From far away each is a single triangle. */
export function tuft(isNear: boolean): BufferGeometry {
  const positions: number[] = [];
  for (let blade = 0; blade < 8; blade += 1) {
    const [angle, out, wide, high, lean] = [hash(blade, 1) * 6.28, hash(blade, 2) * 0.24, 0.018 + hash(blade, 3) * 0.016, 0.55 + hash(blade, 4) * 0.45, (hash(blade, 5) - 0.5) * 0.45];
    const [x, z, sideX, sideZ] = [Math.cos(angle) * out, Math.sin(angle) * out, Math.sin(angle * 3) * wide, Math.cos(angle * 3) * wide];
    const [left, right, tip] = [[x - sideX, 0, z - sideZ], [x + sideX, 0, z + sideZ], [x + lean, high, z + lean * 0.6]];
    if (isNear) {
      const [bendX, bendY, bendZ] = [x + lean * 0.35, high * 0.6, z + lean * 0.2];
      const [upLeft, upRight] = [[bendX - sideX * 0.8, bendY, bendZ - sideZ * 0.8], [bendX + sideX * 0.8, bendY, bendZ + sideZ * 0.8]];
      positions.push(...left, ...right, ...upRight, ...left, ...upRight, ...upLeft, ...upLeft, ...upRight, ...tip);
    } else {
      positions.push(...left, ...right, ...tip);
    }
  }
  return shape(positions, positions.map(() => 1));
}

/** Six petals on a stalk, as high as the grass around it. */
export function wildFlower(): BufferGeometry {
  const positions = [-0.01, 0, 0, 0.01, 0, 0, 0, 0.8, 0];
  const colors = [0, 1, 2].flatMap(() => [0.12, 0.25, 0.05]);
  for (let petal = 0; petal < 6; petal += 1) {
    const [from, to] = [(petal / 6) * Math.PI * 2, ((petal + 1) / 6) * Math.PI * 2];
    positions.push(0, 0.78, 0, Math.cos(from) * 0.1, 0.84, Math.sin(from) * 0.1, Math.cos(to) * 0.1, 0.84, Math.sin(to) * 0.1);
    colors.push(0.5, 0.42, 0.2, 1, 1, 1, 1, 1, 1);
  }
  return shape(positions, colors);
}

type Leaf = { positions: number[]; colors: number[]; normals: number[] };

/** Loose leaves around a round or, with `pointed`, a cone-shaped crown with a radius of about 1. */
function leavesOf(count: number, pointed = false): Leaf {
  const [positions, colors, normals]: number[][] = [[], [], []];
  // Fewer leaves are larger, so it stays as dense.
  const larger = Math.sqrt(1500 / count);
  for (let leaf = 0; leaf < count; leaf += 1) {
    const [up, angle, depth] = [hash(leaf, 11) * 1.15 - 0.15, hash(leaf, 12) * Math.PI * 2, 0.8 + hash(leaf, 13) * 0.24];
    const lump = 0.72 + noiseAt(Math.cos(angle) * 1.8 + 5 + up * 2, Math.sin(angle) * 1.8 + 5) * 0.5;
    const out = pointed ? (1 - Math.max(0, up) ** 0.8) * 0.8 : Math.sqrt(1 - Math.min(1, up * up)) * lump;
    const at = new Vector3(Math.cos(angle) * out, Math.max(0.02, up * (pointed ? 1 : lump * 0.95)), Math.sin(angle) * out).multiplyScalar(depth);
    const outwards = at.clone().setY(at.y + 0.25).normalize();
    const side = new Vector3(hash(leaf, 15) - 0.5, hash(leaf, 16) - 0.5, hash(leaf, 17) - 0.5).normalize();
    const along = side.clone().cross(outwards).normalize();
    const size = (0.05 + hash(leaf, 14) * 0.05) * larger;
    const light = (0.6 + depth * depth * 0.9) * (0.8 + hash(leaf, 18) * 0.5) * (0.75 + at.y * 0.6);
    for (const corner of [at.clone().addScaledVector(side, size), at.clone().addScaledVector(along, size * 1.6), at.clone().addScaledVector(side, -size)]) {
      positions.push(...corner.toArray());
      normals.push(...outwards.toArray());
      colors.push(light, light, light);
    }
  }
  return { positions, colors, normals };
}

export function bush(leaves: number): BufferGeometry {
  const { positions, colors, normals } = leavesOf(leaves);
  return shape(positions, colors, normals);
}

/** A tree that is only ever seen from far away, 1 high. Its real models would cost more than everything else in the meadow. */
export function distantTree(pointed: boolean): BufferGeometry {
  const { positions, colors, normals } = leavesOf(260, pointed);
  const [foot, wide, high] = pointed ? [0.1, 0.3, 0.9] : [0.36, 0.42, 0.6];
  const placed = positions.map((value, index) => (index % 3 === 1 ? foot + value * high : value * wide));
  for (let side = 0; side < 5; side += 1) {
    const [from, to] = [side, side + 1].map((corner) => (corner / 5) * Math.PI * 2);
    placed.push(Math.cos(from) * 0.035, 0, Math.sin(from) * 0.035, 0, foot + 0.35, 0, Math.cos(to) * 0.035, 0, Math.sin(to) * 0.035);
    for (let corner = 0; corner < 3; corner += 1) {
      normals.push(Math.cos(from), 0, Math.sin(from));
      colors.push(0.45, 0.32, 0.24);
    }
  }
  return shape(placed, colors, normals);
}
