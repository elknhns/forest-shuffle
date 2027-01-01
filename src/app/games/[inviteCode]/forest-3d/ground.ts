import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, FloatType, IcosahedronGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, RGBAFormat, Vector3 } from "three";

import type { Biome } from "./biomes";
import { bumps } from "./bumps";
import { denShader, dimGround } from "./den";
import { createCliffs, edgeOf, plateauOf } from "./cliffs";
import { hash } from "./hash";
import { meadowShader, type Patch } from "./meadow";
import { WIDEST, type Outline } from "./outline";
import { photoShader, photosOf } from "./photos";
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
  vec2 right = dFdx(at);
  vec2 up = dFdy(at);
  if (uPhotos > 0.0) {
    // Real floors: trodden earth where it is bare, moss and twigs in the meadow, leaves below the trees.
    mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
    // Two pictures of the same floor take turns, so that nobody sees it repeat.
    float patchy = smoothstep(0.4, 0.6, soilNoise(at * 0.45 + 170.0));
    float grown = smoothstep(0.15, 0.75, rooted);
    float shed = smoothstep(0.8, 0.6, footShade) * 0.85;
    Photo real = Photo(vec3(1.0), vec2(0.0), 1.0);
    if (grown < 1.0) {
      real = photoMix(photoAt(u_moss, u_mossRelief, turn * at * 0.23, turn * right * 0.23, turn * up * 0.23), photoAt(u_litter, u_litterRelief, at * 0.31, right * 0.31, up * 0.31), 0.35);
      real.tint = vec3(mix(1.0, dot(real.tint, vec3(0.33)), 0.8));
    }
    if (grown > 0.0) {
      Photo mossy = photoMix(photoAt(u_moss, u_mossRelief, at * 0.3, right * 0.3, up * 0.3), photoAt(u_moss, u_mossRelief, turn * at * 0.37 + 0.4, turn * right * 0.37, turn * up * 0.37), patchy);
      real = photoMix(real, mossy, grown);
    }
    if (shed > 0.0) {
      real = photoMix(real, photoAt(u_litter, u_litterRelief, at * 0.5, right * 0.5, up * 0.5), shed);
    }
    floorSlope = real.slope * uPhotos;
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.0), real.tint, 0.9) * mix(0.55, 1.08, real.shade), uPhotos);
  }
}
`;
/** Crumbs of earth that catch the low sun, until snow fills the gaps between them; from far away they would only flicker. */
const crumbs = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + normalMatrix * vec3(floorSlope.x, 0.0, floorSlope.y) * 0.9 * (1.0 - 0.8 * uSnow));
normal = bumped(normal, (soilNoise(vGround * 7.0) * 0.05 + soilNoise(vGround * 24.0 + 9.0) * 0.02) * (1.0 - 0.45 * uSnow) * smoothstep(40.0, 8.0, length(vViewPosition)));
`;
const soilShader = /* glsl */ `
varying vec2 vGround;
uniform vec3 uEarth, uDry, uDamp, uCrack, uLush, uBright, uStraw;
uniform float uSpring;
uniform mat3 normalMatrix;
vec2 floorSlope = vec2(0.0);
${photoShader("moss", "litter")}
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

type Den = { uDen: { value: Vector3 }; uDenSize: { value: number } };

function soilMaterial({ soil, grass }: Biome, meadow: { uPatches: { value: DataTexture }; uPatchCount: { value: number } }, spring: Snow, den: Den): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    const colors = { uEarth: soil.earth, uDry: soil.dry, uDamp: soil.damp, uCrack: soil.crack, uLush: grass.lush, uBright: grass.bright, uStraw: grass.straw };
    Object.assign(shader.uniforms, meadow, photosOf("moss", "litter"), { uSpring: spring }, den);
    for (const [name, color] of Object.entries(colors)) {
      shader.uniforms[name] = { value: new Color(color) };
    }
    shader.vertexShader = `varying vec2 vGround;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;")}`;
    shader.fragmentShader = soilShader + soilNoise + plates + meadowShader + denShader + shader.fragmentShader.replace("void main() {", `${bumps}void main() {`).replace("#include <color_fragment>", `float den = denAt(vGround);\nif (den < 1.0) {\n  discard;\n}\n${soilPaint}\ndiffuseColor.rgb *= mix(0.4, 1.0, smoothstep(1.0, 1.45, den));`).replace("#include <normal_fragment_maps>", crumbs).replace("#include <opaque_fragment>", dimGround);
  };
  return material;
}

/** Lets the ground thin out towards its edge, in patches, so that whatever lies below it takes over without a line. */
function meltEdge(material: MeshStandardMaterial): MeshStandardMaterial {
  const dress = material.onBeforeCompile;
  material.transparent = true;
  material.onBeforeCompile = (shader, renderer) => {
    dress.call(material, shader, renderer);
    shader.vertexShader = `attribute float rim;\nvarying float vRim;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRim = rim;")}`;
    shader.fragmentShader = `varying float vRim;\n${shader.fragmentShader.replace("#include <opaque_fragment>", `float ragged = (soilNoise(vGround * 0.9 + 60.0) - 0.5) * 0.3 + (soilNoise(vGround * 3.4 + 15.0) - 0.5) * 0.2 + (soilNoise(vGround * 13.0) - 0.5) * 0.12;
diffuseColor.a *= (1.0 - smoothstep(0.62, 1.1, vRim + ragged)) * (1.0 - smoothstep(0.86, 1.0, vRim));
#include <opaque_fragment>`)}`;
  };
  return material;
}

/** No pebbles hang over the way down into a cave, however large it gets. */
const CAVE_CLEAR = 1.95;

/** The ground of one island, with its cliffs, if it has any, and pebbles. It is bare until `paint` lays grass on it. One that `melts` has no visible edge. */
export function createGround(scene: Object3D, biome: Biome, outline: Outline, { snow, spring }: { snow: Snow; spring: Snow }, cave: readonly [x: number, y: number, z: number] | null = null, hasCliffs = true, melts = false) {
  const data = new Float32Array(MOST_PATCHES * 2 * 4);
  const meadow = { uPatches: { value: new DataTexture(data, MOST_PATCHES, 2, RGBAFormat, FloatType) }, uPatchCount: { value: 0 } };
  const den: Den = { uDen: { value: new Vector3() }, uDenSize: { value: 0 } };
  const soil = soilMaterial(biome, meadow, spring, den);
  const material = snowOn(melts ? meltEdge(soil) : soil, snow, melts ? "soil-melting" : "soil");
  const [light, dark] = biome.pebbles.map((shade) => new Color(shade));
  const ground = new Mesh(new BufferGeometry(), material);
  const cliffs = hasCliffs ? createCliffs(scene, biome, snow) : null;
  ground.receiveShadow = true;
  if (melts) {
    // Before everything else that can be seen through, because all of it lies on the ground.
    ground.renderOrder = -1;
  }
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
    /** Opens the ground where a cave leads down; a `size` of 0 closes it. */
    dig(x: number, z: number, turn: number, size: number) {
      den.uDen.value.set(x, z, turn);
      den.uDenSize.value = size;
    },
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
      if (melts) {
        ground.geometry.setAttribute("rim", new Float32BufferAttribute([0, ...edge.map(() => 1)], 1));
      }
      cliffs?.follow(edge);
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
        const inCave = cave && Math.hypot(Math.cos(angle) * reach - cave[0], Math.sin(angle) * reach - cave[2]) < CAVE_CLEAR;
        if (inCave || reach > radius * outline(angle) - 0.3) {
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
      cliffs?.dispose();
      clearPebbles();
      stone.dispose();
      stoneMaterial.dispose();
      material.dispose();
    }
  };
}
