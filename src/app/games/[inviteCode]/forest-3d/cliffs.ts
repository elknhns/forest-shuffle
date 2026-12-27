import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, type Object3D } from "three";

import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Biome } from "./biomes";
import { MIST_LEVEL, mistShader, mistUniforms } from "./mist";
import type { Outline } from "./outline";
import { snowOn, type Snow } from "./snow";
import { soilNoise } from "./soil-noise";

/** Corners of the edge; the ground on top uses the same ones, so both fit together. */
export const EDGE_STEPS = 160;
const LAYERS = 16;
/** How far the foot of a wall stands out. */
const FOOT = 3.5;
/** Rock stacks in the canyon. They stay lower than the ground of the islands, so an island may simply swallow one. */
const STACKS = 90;
const STACK_STEPS = 18;
const STACK_COLORS = { earth: "#857a6d", dry: "#a89c8a", damp: "#5f5850" };

const hash = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** Rock layers of the player's soil that sink into the mist. */
const rockPaint = /* glsl */ `
#include <color_fragment>
{
  float along = vRock.x * 0.35 + vRock.z * 0.35;
  float height = vRock.y + soilNoise(vec2(along, vRock.y * 0.3) + 60.0) * 0.9;
  float layer = soilNoise(vec2(height * 1.9, 5.0));
  float seam = smoothstep(0.1, 0.0, abs(fract(height * 0.8) - 0.5));
  vec3 rock = mix(uDamp, uEarth, smoothstep(0.2, 0.5, layer));
  rock = mix(rock, uDry, smoothstep(0.55, 0.8, layer) * 0.8);
  rock *= 0.8 + 0.35 * soilNoise(vec2(along * 9.0, vRock.y * 5.0) + 120.0);
  diffuseColor.rgb = rock * (1.0 - seam * 0.35);
}
`;
const sinking = /* glsl */ `
#include <opaque_fragment>
{
  float cloud = mistCloud(vMist.xz);
  float sunk = smoothstep(-5.0, ${(MIST_LEVEL + 5.5).toFixed(1)}, vMist.y - (cloud - 0.5) * 6.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mistColor(cloud), max(sunk, smoothstep(${(MIST_LEVEL + 2).toFixed(1)}, ${MIST_LEVEL.toFixed(1)}, vMist.y)));
}
`;

/** The corners of an island's edge, for the ground and the wall below it. */
export function edgeOf(outline: Outline, radius: number): Array<[x: number, z: number]> {
  return Array.from({ length: EDGE_STEPS }, (_, step) => {
    const angle = (step / EDGE_STEPS) * Math.PI * 2;
    return [Math.cos(angle) * radius * outline(angle), Math.sin(angle) * radius * outline(angle)];
  });
}

/** A steep wall from an edge at height `top` down into the mist. */
function wallOf(edge: Array<[number, number]>, top = 0): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let layer = 0; layer <= LAYERS; layer += 1) {
    const depth = layer / LAYERS;
    edge.forEach(([x, z], step) => {
      const reach = Math.hypot(x, z);
      // Ribs run down the whole wall, ledges stand out of it here and there. The top follows the ground exactly.
      const rib = hash(Math.floor(step / 3), 3) * 1.3 + hash(step, 4) * 0.5;
      const ledge = hash(Math.floor(step / 4), 10 + Math.floor(layer / 2)) * 0.9;
      const outwards = layer === 0 ? 0 : depth * FOOT + Math.min(1, layer / 3) * (rib + ledge - 1.3);
      const share = (reach + outwards) / reach;
      const jolt = layer === 0 || layer === LAYERS ? 0 : (hash(step, 30 + layer) - 0.5) * 0.6;
      positions.push(x * share, top + depth * (MIST_LEVEL - 0.5 - top) + jolt, z * share);
      if (layer < LAYERS) {
        const next = (step + 1) % edge.length;
        const [here, right] = [layer * edge.length + step, layer * edge.length + next];
        index.push(here, right, here + edge.length, right, right + edge.length, here + edge.length);
      }
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Flat ground within an edge. */
export function plateauOf(edge: Array<[number, number]>, height = 0): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, height, 0, ...edge.flatMap(([x, z]) => [x, height, z])], 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(Array.from({ length: edge.length + 1 }, () => [0, 1, 0]).flat(), 3));
  geometry.setIndex(edge.flatMap((_, step) => [0, ((step + 1) % edge.length) + 1, step + 1]));
  return geometry;
}

function rockMaterial(soil: { earth: string; dry: string; damp: string }, snow: Snow): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, flatShading: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mistUniforms);
    for (const [name, color] of Object.entries({ uEarth: soil.earth, uDry: soil.dry, uDamp: soil.damp })) {
      shader.uniforms[name] = { value: new Color(color) };
    }
    shader.vertexShader = `varying vec3 vRock;\nvarying vec3 vMist;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;\nvMist = (modelMatrix * vec4(position, 1.0)).xyz;")}`;
    shader.fragmentShader = `varying vec3 vRock;\nvarying vec3 vMist;\nuniform vec3 uEarth, uDry, uDamp;\n${soilNoise}${mistShader}${shader.fragmentShader
      .replace("#include <color_fragment>", rockPaint)
      .replace("#include <opaque_fragment>", sinking)}`;
  };
  return snowOn(material, snow, "rock");
}

/** The steep wall below one island. */
export function createCliffs(parent: Object3D, { soil }: Biome, snow: Snow) {
  const material = rockMaterial(soil, snow);
  const wall = new Mesh(new BufferGeometry(), material);
  wall.name = "cliffs";
  parent.add(wall);
  return {
    follow(edge: Array<[number, number]>) {
      wall.geometry.dispose();
      wall.geometry = wallOf(edge);
    },
    dispose() {
      wall.geometry.dispose();
      material.dispose();
    }
  };
}

/** Low rock stacks that rise from the mist all over the canyon. They never move, so they are one single model. */
export function createStacks(parent: Object3D, snow: Snow) {
  const parts = Array.from({ length: STACKS }, (_, index) => {
    const [angle, away] = [index * 2.39996, 13 * Math.sqrt(index + 0.3)];
    const [size, top] = [1.6 + hash(index, 41) * 3.4, -4.5 - hash(index, 42) * 8];
    const edge = Array.from({ length: STACK_STEPS }, (_, step): [number, number] => {
      const turn = (step / STACK_STEPS) * Math.PI * 2;
      const reach = size * (0.75 + hash(index * 31 + step, 43) * 0.45);
      return [Math.cos(turn) * reach * 1.3, Math.sin(turn) * reach];
    });
    return [wallOf(edge, top), plateauOf(edge, top)].map((part) => part.rotateY(index).translate(Math.cos(angle) * away, 0, Math.sin(angle) * away));
  }).flat();
  const material = rockMaterial(STACK_COLORS, snow);
  const stacks = new Mesh(mergeGeometries(parts), material);
  parts.forEach((part) => part.dispose());
  stacks.name = "stacks";
  parent.add(stacks);
  return {
    dispose() {
      stacks.geometry.dispose();
      material.dispose();
    }
  };
}
