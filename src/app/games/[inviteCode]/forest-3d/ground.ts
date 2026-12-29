import { BufferGeometry, Color, DataTexture, FloatType, IcosahedronGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, RGBAFormat } from "three";

import type { Biome } from "./biomes";
import { bumps } from "./bumps";
import { createCliffs, edgeOf, plateauOf } from "./cliffs";
import { hash } from "./hash";
import { meadowShader, type Patch } from "./meadow";
import { WIDEST, type Outline } from "./outline";
import { snowOn, type Snow } from "./snow";
import { soilNoise } from "./soil-noise";

/** More trees than any forest has. */
const MOST_PATCHES = 256;

/** Paints dry, cracked soil and the grass on it. The spots belong to the place, so they stay where they are when the forest grows. */
const soilPaint = /* glsl */ `
#include <color_fragment>
{
  vec2 at = vGround;
  float wide = soilNoise(at * 0.5 + 50.0) * 0.65 + soilNoise(at * 1.3 + 90.0) * 0.35;
  float grain = soilNoise(at * 9.0 + 200.0) * 0.6 + soilNoise(at * 26.0 + 300.0) * 0.4;
  vec3 soil = mix(uEarth, uDry, smoothstep(0.42, 0.75, wide));
  soil = mix(soil, uDamp, smoothstep(0.42, 0.2, wide) * 0.8);
  soil *= 0.84 + grain * 0.32;
  // Dry mud breaks into plates; the cracks run between them.
  float crack = 1.0 - smoothstep(0.012, 0.05, plateEdge(at * 1.15 + soilNoise(at * 4.0 + 20.0) * 0.22));
  soil = mix(soil, uCrack, crack * smoothstep(0.42, 0.62, wide) * 0.55);
  // In spring there is grass everywhere, and it is as green as nowhere else.
  float depth = meadowDepth(at) + uSpring * 9.0;
  vec3 lush = mix(uLush, vec3(0.1, 0.3, 0.045), uSpring);
  vec3 bright = mix(uBright, vec3(0.28, 0.56, 0.1), uSpring);
  // Soil that roots reach into is darker and has no cracks, long before the first tufts.
  float rooted = smoothstep(-3.6, 0.4, depth + (wide - 0.5) * 2.4);
  soil = mix(soil, mix(mix(uDamp, uEarth, 0.5), lush, 0.3 * rooted) * (0.8 + grain * 0.4), rooted * 0.85);
  // Above 0 grass grows here; right at 0 single blades still let the soil through.
  float turf = depth - meadowStart(at) + (grain - 0.5) * 1.2;
  vec3 grass = mix(lush, bright, (soilNoise(at * 2.4 + 30.0) * 0.6 + soilNoise(at * 0.7 + 10.0) * 0.4) * 0.85) * (0.9 + grain * 0.2);
  // Drier where it is thin, but in patches, so that no rim runs around the meadow.
  grass = mix(grass, mix(uStraw, lush, 0.45) * (0.8 + grain * 0.3), smoothstep(2.6, -0.6, depth + (soilNoise(at * 1.1 + 130.0) - 0.5) * 2.0) * 0.75);
  soil = mix(soil, grass, smoothstep(-0.9, 1.3, turf));
  diffuseColor.rgb = soil * footShade;
}
`;
/** Crumbs of earth that catch the low sun; from far away they would only flicker. */
const crumbs = /* glsl */ `
#include <normal_fragment_maps>
normal = bumped(normal, (soilNoise(vGround * 7.0) * 0.05 + soilNoise(vGround * 24.0 + 9.0) * 0.02) * smoothstep(40.0, 8.0, length(vViewPosition)));
`;
const soilShader = /* glsl */ `
varying vec2 vGround;
uniform vec3 uEarth, uDry, uDamp, uCrack, uLush, uBright, uStraw;
uniform float uSpring;
`;
const plates = /* glsl */ `
/** 0 where two plates of dry mud meet. */
float plateEdge(vec2 p) {
  vec2 cell = floor(p);
  float nearest = 9.0;
  float second = 9.0;
  for (int row = -1; row <= 1; row++) {
    for (int column = -1; column <= 1; column++) {
      vec2 at = cell + vec2(float(column), float(row));
      float away = distance(p, at + 0.15 + 0.7 * vec2(soilHash(at + 7.0), soilHash(at + 61.0)));
      second = min(second, max(nearest, away));
      nearest = min(nearest, away);
    }
  }
  return second - nearest;
}
`;

function soilMaterial({ soil, grass }: Biome, meadow: { uPatches: { value: DataTexture }; uPatchCount: { value: number } }, spring: Snow): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    const colors = { uEarth: soil.earth, uDry: soil.dry, uDamp: soil.damp, uCrack: soil.crack, uLush: grass.lush, uBright: grass.bright, uStraw: grass.straw };
    Object.assign(shader.uniforms, meadow, { uSpring: spring });
    for (const [name, color] of Object.entries(colors)) {
      shader.uniforms[name] = { value: new Color(color) };
    }
    shader.vertexShader = `varying vec2 vGround;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;")}`;
    shader.fragmentShader = soilShader + soilNoise + plates + meadowShader + shader.fragmentShader.replace("void main() {", `${bumps}void main() {`).replace("#include <color_fragment>", soilPaint).replace("#include <normal_fragment_maps>", crumbs);
  };
  return material;
}

/** The ground of one island, with its cliffs and pebbles. It is bare until `paint` lays grass on it. */
export function createGround(scene: Object3D, biome: Biome, outline: Outline, { snow, spring }: { snow: Snow; spring: Snow }) {
  const data = new Float32Array(MOST_PATCHES * 2 * 4);
  const meadow = { uPatches: { value: new DataTexture(data, MOST_PATCHES, 2, RGBAFormat, FloatType) }, uPatchCount: { value: 0 } };
  const material = snowOn(soilMaterial(biome, meadow, spring), snow, "soil");
  const [light, dark] = biome.pebbles.map((shade) => new Color(shade));
  const ground = new Mesh(new BufferGeometry(), material);
  const cliffs = createCliffs(scene, biome, snow);
  ground.receiveShadow = true;
  const stone = new IcosahedronGeometry(1, 0);
  const stoneMaterial = snowOn(new MeshStandardMaterial({ roughness: 1, flatShading: true }), snow, "pebbles");
  let pebbles: InstancedMesh | null = null;
  let shownRadius = 0;
  scene.add(ground);

  const clearPebbles = () => {
    if (pebbles) {
      scene.remove(pebbles);
      pebbles.dispose();
    }
  };
  return {
    paint(patches: Patch[]) {
      const shown = patches.slice(0, MOST_PATCHES);
      shown.forEach(({ x, z, towards, grown }, index) => {
        data.set([x, z, towards.x, towards.z], index * 4);
        data[(MOST_PATCHES + index) * 4] = grown;
      });
      meadow.uPatchCount.value = shown.length;
      meadow.uPatches.value.needsUpdate = true;
    },
    resize(radius: number) {
      if (radius === shownRadius) {
        return;
      }
      shownRadius = radius;
      const edge = edgeOf(outline, radius);
      ground.geometry.dispose();
      ground.geometry = plateauOf(edge);
      cliffs.follow(edge);
      clearPebbles();
      const count = Math.floor(((radius * WIDEST) / 0.75) ** 2);
      pebbles = new InstancedMesh(stone, stoneMaterial, count);
      pebbles.receiveShadow = true;
      const place = new Object3D();
      const color = new Color();
      let laid = 0;
      for (let index = 0; index < count; index += 1) {
        // A spiral that only gets longer keeps every pebble in its place.
        const [angle, reach, size] = [index * 2.39996 + hash(index, 7), 0.75 * Math.sqrt(index + 0.5) * 0.97, 0.02 + hash(index, 8) ** 3 * 0.085];
        if (reach > radius * outline(angle) - 0.3) {
          continue;
        }
        place.position.set(Math.cos(angle) * reach, size * 0.25, Math.sin(angle) * reach);
        place.rotation.set(hash(index, 1) * 3, hash(index, 2) * 6, 0);
        place.scale.set(size * 1.3, size * 0.75, size);
        place.updateMatrix();
        pebbles.setMatrixAt(laid, place.matrix);
        pebbles.setColorAt(laid, color.copy(light).lerp(dark, hash(index, 3)));
        laid += 1;
      }
      pebbles.count = laid;
      scene.add(pebbles);
    },
    dispose() {
      meadow.uPatches.value.dispose();
      ground.geometry.dispose();
      cliffs.dispose();
      clearPebbles();
      stone.dispose();
      stoneMaterial.dispose();
      material.dispose();
    }
  };
}
