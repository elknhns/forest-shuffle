import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, type Object3D } from "three";

import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Biome } from "./biomes";
import { hash } from "./hash";
import { MIST_LEVEL, mistShader, mistUniforms } from "./mist";
import type { Outline } from "./outline";
import { photoShader, photosOf } from "./photos";
import { rockRelief } from "./rock-relief";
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
  diffuseColor.rgb = rock * layRock(seam);
}
`;
/**
 * The relief laid on from three sides, by the way a facet looks. `rockSide` is the normal of that facet, seen from the island.
 * Large blocks give the shape, the same relief again in small makes the surface rough. `layRock` returns the colour
 * that this gives to the rock; the photo does the same and takes over once it is there.
 */
const reliefShader = /* glsl */ `
uniform sampler2D uRelief;
uniform mat3 normalMatrix;
vec3 rockSide;
vec3 rockSlope;
vec4 reliefAt(vec2 at) {
  vec4 large = texture2D(uRelief, at * 0.13);
  vec4 small = texture2D(uRelief, at * 0.47 + 0.37);
  return vec4((large.xy * 2.0 - 1.0) + (small.xy * 2.0 - 1.0) * 0.6, 0.0, large.a * 0.65 + small.a * 0.35);
}
float layRelief() {
  vec3 share = pow(abs(rockSide), vec3(4.0));
  share /= share.x + share.y + share.z;
  vec4 x = reliefAt(vRock.zy);
  vec4 y = reliefAt(vRock.xz);
  vec4 z = reliefAt(vRock.xy);
  rockSlope = (vec3(0.0, x.y, x.x) * share.x + vec3(y.x, 0.0, y.y) * share.y + vec3(z.x, z.y, 0.0) * share.z) * 0.9;
  return x.a * share.x + y.a * share.y + z.a * share.z;
}
vec3 layRock(float seam) {
  vec3 right = dFdx(vRock);
  vec3 up = dFdy(vRock);
  rockSide = normalize(cross(right, up));
  // Little light gets into the cracks.
  vec3 painted = vec3((1.0 - seam * 0.35) * mix(0.5, 1.15, smoothstep(0.2, 0.75, layRelief())));
  if (uPhotos <= 0.0) return painted;
  Wrapped large = wrapped(u_cliff, u_cliffRelief, vRock * 0.11, right * 0.11, up * 0.11, rockSide);
  Wrapped small = wrapped(u_cliff, u_cliffRelief, vRock * 0.43 + 0.37, right * 0.43, up * 0.43, rockSide);
  rockSlope = mix(rockSlope, (large.slope + small.slope * 0.6) * 1.1, uPhotos);
  vec3 tint = large.tint * mix(vec3(1.0), small.tint, 0.45);
  // The photo is of yellow stone; a grey cliff only takes a hint of that.
  vec3 real = mix(tint, vec3(dot(tint, vec3(0.33))), 0.7) * mix(0.4, 1.1, large.shade * mix(1.0, small.shade, 0.5));
  return mix(painted, real * (1.0 - seam * 0.2), uPhotos);
}
`;
/** The low sun would turn every facet either white or black; leaning them all upwards brings them closer together. */
const weathered = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normalMatrix * (normalize(rockSide + vec3(0.0, 0.45, 0.0)) + rockSlope));
`;
/** After everything else, so that the rock ends in exactly the colour of the mist beside it. */
const sinking = /* glsl */ `
#include <fog_fragment>
{
  float cloud = mistCloud(vMist.xz);
  float sunk = smoothstep(-5.0, ${(MIST_LEVEL + 5.5).toFixed(1)}, vMist.y - (cloud - 0.5) * 6.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(mistColor(cloud), 1.0)).rgb, max(sunk, smoothstep(${(MIST_LEVEL + 2).toFixed(1)}, ${MIST_LEVEL.toFixed(1)}, vMist.y)));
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
    Object.assign(shader.uniforms, mistUniforms, photosOf("cliff"), { uRelief: { value: rockRelief() } });
    for (const [name, color] of Object.entries({ uEarth: soil.earth, uDry: soil.dry, uDamp: soil.damp })) {
      shader.uniforms[name] = { value: new Color(color) };
    }
    shader.vertexShader = `varying vec3 vRock;\nvarying vec3 vMist;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;\nvMist = (modelMatrix * vec4(position, 1.0)).xyz;")}`;
    shader.fragmentShader = `varying vec3 vRock;\nvarying vec3 vMist;\nuniform vec3 uEarth, uDry, uDamp;\n${soilNoise}${mistShader}${photoShader("cliff")}${reliefShader}${shader.fragmentShader
      .replace("#include <color_fragment>", rockPaint)
      .replace("#include <normal_fragment_maps>", weathered)
      .replace("#include <fog_fragment>", sinking)}`;
  };
  // On single facets of a wall snow would look like shards.
  return snowOn(material, snow, "rock", 0.7);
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
