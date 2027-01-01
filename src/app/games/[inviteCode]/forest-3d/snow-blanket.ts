import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial } from "three";

import { bumps } from "./bumps";
import type { Outline } from "./outline";
import type { Snow } from "./snow";
import { noiseAt, soilNoise } from "./soil-noise";

export type Hill = { x: number; z: number; wide: number; high: number; turn: number };

/** The corners of the blanket are this far apart. */
const CELL = 0.3;
/** Around a hill the snow gets thinner over so much ground, compared with the hill, but never over more than `most`. */
const THIN = { share: 0.55, most: 0.9 };
/** Just above the ground, or the two would flicker. */
const ABOVE = 0.012;

/**
 * All the hills of snow in one piece, so that they flow into each other instead of cutting through one another.
 * `deep` says how much snow lies on every corner: 1 on a hill, and less and less around it.
 */
export function blanketOf(hills: Hill[], radius: number, outline: Outline): BufferGeometry {
  const reach = Math.ceil((radius * 1.42) / CELL);
  const line = reach * 2 + 1;
  const [squares, deep] = [new Float32Array(line * line), new Float32Array(line * line)];
  for (const { x, z, wide, high, turn } of hills) {
    const margin = Math.min(wide * THIN.share, THIN.most);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const [fromX, toX, fromZ, toZ] = [x - wide - margin, x + wide + margin, z - wide - margin, z + wide + margin].map((value, index) => Math.min(reach, Math.max(-reach, index % 2 ? Math.ceil(value / CELL) : Math.floor(value / CELL))));
    for (let row = fromZ; row <= toZ; row += 1) {
      for (let column = fromX; column <= toX; column += 1) {
        const [awayX, awayZ] = [column * CELL - x, row * CELL - z];
        // A bit longer than wide, and not quite round.
        const bent = 1 + (noiseAt(column * CELL * 0.9 + 30, row * CELL * 0.9 + 60) - 0.5) * 0.3;
        const away = Math.hypot(awayX * cos - awayZ * sin, (awayX * sin + awayZ * cos) / 0.86) * bent;
        const corner = (row + reach) * line + column + reach;
        if (away < wide) {
          squares[corner] += (high * (1 - (away / wide) ** 2) ** 2) ** 2;
        }
        deep[corner] = Math.max(deep[corner], Math.min(1, 1 - (away - wide * 0.8) / (wide * 0.2 + margin)));
      }
    }
  }
  const [positions, depths, faces]: number[][] = [[], [], []];
  const numbers = new Int32Array(line * line).fill(-1);
  const cornerAt = (corner: number) => {
    if (numbers[corner] < 0) {
      numbers[corner] = depths.length;
      const [x, z] = [((corner % line) - reach) * CELL, (Math.floor(corner / line) - reach) * CELL];
      // No snow hangs over the edge of the land.
      const inside = radius * outline(Math.atan2(z, x)) - Math.hypot(x, z);
      const share = Math.min(1, Math.max(0, (inside - CELL * 1.5) / 0.6));
      positions.push(x, ABOVE + Math.sqrt(squares[corner]) * share, z);
      depths.push(deep[corner] * share);
    }
    return numbers[corner];
  };
  for (let row = 0; row < line - 1; row += 1) {
    for (let column = 0; column < line - 1; column += 1) {
      const corner = row * line + column;
      const square = [corner, corner + line, corner + 1, corner + line + 1];
      if (square.some((at) => deep[at] > 0)) {
        const [a, b, c, d] = square.map(cornerAt);
        faces.push(a, b, c, c, b, d);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("deep", new Float32BufferAttribute(depths, 1));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** Snow that ends in crumbs, like the thin snow on the ground around it. `drifts` is how much of it has come. */
export function driftMaterial(drifts: Snow): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: "#f1f4f7", roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDrifts = drifts;
    shader.vertexShader = `attribute float deep;\nvarying float vDeep;\nvarying vec2 vGround;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvDeep = deep;\nvGround = position.xz;")}`;
    shader.fragmentShader = `uniform float uDrifts;\nvarying float vDeep;\nvarying vec2 vGround;\n${soilNoise}${shader.fragmentShader
      .replace("void main() {", `${bumps}void main() {`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
float cover = vDeep * uDrifts;
if (cover < 0.04 + soilNoise(vGround * 1.7 + 70.0) * 0.4 + soilNoise(vGround * 11.0) * 0.28 + soilNoise(vGround * 31.0 + 5.0) * 0.24) {
  discard;
}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
normal = bumped(normal, (soilNoise(vGround * 1.9 + 11.0) * 0.07 + (soilNoise(vGround * 7.0) * 0.03 + soilNoise(vGround * 24.0 + 9.0) * 0.012) * (1.0 - 0.6 * vDeep)) * smoothstep(40.0, 8.0, length(vViewPosition)));`)}`;
  };
  return material;
}
