import { BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, type Object3D, PlaneGeometry, ShaderMaterial, Sphere, Vector3 } from "three";

import type { PlacedTree } from "../../../../game/engine/forest-layout";
import { hash } from "./hash";
import type { Outline } from "./outline";
import { type Snow } from "./snow";
import { soilNoise } from "./soil-noise";

/** One cloud of steam for so much ground, but never more than these, and so many from the snow in every crown. */
const CLOUDS = { ground: 2, most: 210, crown: 5 };
/** Crowns begin and end about here. */
const CROWN = { low: 1.9, high: 3.6, wide: 1.1 };
/** How long one cloud lasts, compared with all of the steam. */
const LASTS = 0.5;

export type Cloud = { x: number; y: number; z: number; /** When it rises, from 0 to 1. */ from: number; size: number; seed: number };

/** Where steam rises when the snow of a forest melts: everywhere from the ground, and out of the crowns. */
export function cloudsOn({ trees, radius }: { trees: PlacedTree[]; radius: number }, outline: Outline): Cloud[] {
  const count = Math.min(CLOUDS.most, Math.ceil((radius * radius * Math.PI) / CLOUDS.ground));
  const cloud = (x: number, y: number, z: number, index: number): Cloud => ({ x, y, z, from: hash(index, 71) * (1 - LASTS), size: 1.5 + hash(index, 72) * 1.3, seed: hash(index, 73) });
  const ground = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996 + hash(index, 74) * 0.6;
    const away = Math.sqrt((index + 0.5) / count) * (radius * outline(angle) - 0.6);
    return cloud(Math.cos(angle) * away, 0, Math.sin(angle) * away, index);
  });
  const crowns = trees.flatMap(({ position: [x, , z], face }, tree) =>
    face
      ? Array.from({ length: CLOUDS.crown }, (_, index) => {
          const own = 500 + tree * CLOUDS.crown + index;
          const [angle, away] = [hash(own, 75) * 6.283, CROWN.wide * Math.sqrt(hash(own, 76))];
          return cloud(x + Math.cos(angle) * away, CROWN.low + hash(own, 77) * (CROWN.high - CROWN.low), z + Math.sin(angle) * away, own);
        })
      : []
  );
  return [...ground, ...crowns];
}

const vertexShader = /* glsl */ `
uniform float uSteam;
attribute vec3 aFrom;
attribute vec3 aCloud;
varying vec2 vAt;
varying float vShown, vSeed, vHigh, vAge;
void main() {
  float age = (uSteam - aCloud.x) / ${LASTS};
  float seed = aCloud.z;
  // It comes out fast, slows down and drifts away with the wind while it spreads.
  float risen = 1.0 - pow(1.0 - clamp(age, 0.0, 1.0), 1.7);
  vec3 at = aFrom;
  at.y += 0.15 + risen * (1.8 + seed * 1.8);
  at.x += risen * risen * 0.9 + sin(age * 4.0 + seed * 30.0) * 0.12;
  at.z += risen * risen * 0.35 + cos(age * 3.3 + seed * 50.0) * 0.12;
  float wide = aCloud.y * (0.5 + risen * 1.1);
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  // Nobody flies through a cloud that fills the whole picture.
  vShown = step(0.0, age) * smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(0.4, 1.0, age)) * smoothstep(1.2, 4.0, -seen.z);
  seen.xy += position.xy * wide * vec2(1.0, 1.2);
  vAt = position.xy * 2.0;
  vSeed = seed * 90.0;
  vAge = age;
  // Towards the ground it fades, or the ground would cut it off in a line.
  vHigh = aFrom.y > 0.5 ? 1.0 : at.y + position.y * wide * 1.2;
  gl_Position = vShown > 0.0 ? projectionMatrix * seen : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const fragmentShader = /* glsl */ `
uniform float uShown;
varying vec2 vAt;
varying float vShown, vSeed, vHigh, vAge;
${soilNoise}
void main() {
  float away = length(vAt);
  vec2 curl = vAt * 1.5 + vec2(vSeed, vSeed * 1.7 - vAge * 1.6);
  float wisps = soilNoise(curl) * 0.6 + soilNoise(curl * 2.3 + 9.0) * 0.4;
  float soft = smoothstep(1.0, 0.1, away + (0.5 - wisps) * 0.7);
  gl_FragColor = vec4(vec3(0.93, 0.95, 0.96), soft * (0.35 + wisps * 0.65) * vShown * uShown * 0.85 * smoothstep(0.0, 0.5, vHigh));
  #include <colorspace_fragment>
}
`;

function shapeOf(clouds: Cloud[]): BufferGeometry {
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("aFrom", new InstancedBufferAttribute(new Float32Array(clouds.flatMap(({ x, y, z }) => [x, y, z])), 3));
  geometry.setAttribute("aCloud", new InstancedBufferAttribute(new Float32Array(clouds.flatMap(({ from, size, seed }) => [from, size, seed])), 3));
  geometry.instanceCount = clouds.length;
  const furthest = Math.max(1, ...clouds.map(({ x, z }) => Math.hypot(x, z)));
  geometry.boundingSphere = new Sphere(new Vector3(0, 2, 0), furthest + 6);
  return geometry;
}

/** The steam of melting snow, in one draw call. It is only there while `steam` goes from 0 to 1. */
export function createSteam(parent: Object3D, outline: Outline, steam: Snow) {
  const uShown = { value: 1 };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uSteam: steam, uShown }, transparent: true, depthWrite: false, blending: NormalBlending });
  let forest: Parameters<typeof cloudsOn>[0] = { trees: [], radius: 0 };
  let mesh: Mesh | null = null;

  function clear() {
    mesh?.geometry.dispose();
    mesh?.removeFromParent();
    mesh = null;
  }
  return {
    show(next: typeof forest) {
      forest = next;
    },
    /** `presence` is how much of the forest can be seen. */
    update(presence: number) {
      uShown.value = presence;
      if (steam.value === 0) {
        clear();
      } else if (!mesh) {
        mesh = new Mesh(shapeOf(cloudsOn(forest, outline)), material);
        mesh.name = "steam";
        // In front of everything else that can be seen through.
        mesh.renderOrder = 2;
        parent.add(mesh);
      }
    },
    dispose() {
      clear();
      material.dispose();
    }
  };
}
