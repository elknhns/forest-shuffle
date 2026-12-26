import { Color, CylinderGeometry, DataTexture, FloatType, IcosahedronGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, RGBAFormat, type Scene } from "three";

import { meadowShader, type Patch } from "./meadow";

/** More trees than any forest has. */
const MOST_PATCHES = 256;

const hash = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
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
  float depth = meadowDepth(at) + (soilNoise(at * 7.0) - 0.5) * 0.3;
  vec3 grass = mix(uLush, uBright, (soilNoise(at * 2.4 + 30.0) * 0.6 + soilNoise(at * 0.7 + 10.0) * 0.4) * 0.85) * (0.9 + grain * 0.2);
  grass = mix(uStraw, grass, smoothstep(0.0, 0.7, depth));
  soil = mix(soil, grass, smoothstep(-0.06, 0.12, depth));
  diffuseColor.rgb = mix(soil, uCrack, vSide);
}
`;
const soilNoise = /* glsl */ `
varying vec2 vGround;
varying float vSide;
uniform vec3 uEarth, uDry, uDamp, uCrack, uLush, uBright, uStraw;
float soilHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1137));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 97.31);
}
float soilNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 part = fract(p);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(soilHash(cell), soilHash(cell + vec2(1.0, 0.0)), part.x), mix(soilHash(cell + vec2(0.0, 1.0)), soilHash(cell + 1.0), part.x), part.y);
}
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

function soilMaterial(meadow: { uPatches: { value: DataTexture }; uPatchCount: { value: number } }): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    const colors = { uEarth: "#8f6d4a", uDry: "#b1946c", uDamp: "#6f5339", uCrack: "#4f3b29", uLush: "#5f8f38", uBright: "#93b956", uStraw: "#a99a5a" };
    Object.assign(shader.uniforms, meadow);
    for (const [name, color] of Object.entries(colors)) {
      shader.uniforms[name] = { value: new Color(color) };
    }
    shader.vertexShader = `varying vec2 vGround;\nvarying float vSide;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;\nvSide = normal.y > 0.5 ? 0.0 : 0.55;")}`;
    shader.fragmentShader = soilNoise + meadowShader + shader.fragmentShader.replace("#include <color_fragment>", soilPaint);
  };
  return material;
}

/** The ground of the whole clearing, with pebbles. It is bare until `paint` lays grass on it. */
export function createGround(scene: Scene) {
  const data = new Float32Array(MOST_PATCHES * 2 * 4);
  const meadow = { uPatches: { value: new DataTexture(data, MOST_PATCHES, 2, RGBAFormat, FloatType) }, uPatchCount: { value: 0 } };
  const material = soilMaterial(meadow);
  const slab = new CylinderGeometry(1, 0.95, 0.7, 96);
  const ground = new Mesh(slab, material);
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  const stone = new IcosahedronGeometry(1, 0);
  const stoneMaterial = new MeshStandardMaterial({ roughness: 1, flatShading: true });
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
      ground.scale.set(radius, 1, radius);
      clearPebbles();
      const count = Math.floor((radius / 0.75) ** 2);
      pebbles = new InstancedMesh(stone, stoneMaterial, count);
      pebbles.receiveShadow = true;
      const place = new Object3D();
      const color = new Color();
      for (let index = 0; index < count; index += 1) {
        // A spiral that only gets longer keeps every pebble in its place.
        const [angle, reach, size] = [index * 2.39996 + hash(index, 7), 0.75 * Math.sqrt(index + 0.5) * 0.97, 0.02 + hash(index, 8) ** 3 * 0.085];
        place.position.set(Math.cos(angle) * reach, size * 0.25, Math.sin(angle) * reach);
        place.rotation.set(hash(index, 1) * 3, hash(index, 2) * 6, 0);
        place.scale.set(size * 1.3, size * 0.75, size);
        place.updateMatrix();
        pebbles.setMatrixAt(index, place.matrix);
        pebbles.setColorAt(index, color.set("#a39480").lerp(new Color("#6b5a48"), hash(index, 3)));
      }
      scene.add(pebbles);
    },
    dispose() {
      meadow.uPatches.value.dispose();
      slab.dispose();
      clearPebbles();
      stone.dispose();
      stoneMaterial.dispose();
      material.dispose();
    }
  };
}
