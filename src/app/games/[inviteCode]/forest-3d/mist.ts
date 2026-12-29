import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from "three";

import { clock } from "./moving-material";
import { soilNoise } from "./soil-noise";

/** The mist hides the canyon from here down. */
export const MIST_LEVEL = -19;

export const mistUniforms = { uTime: clock, uHollow: { value: new Color() }, uWisp: { value: new Color() } };
/** The cliffs sink into the same mist that covers the canyon, so no line shows where they meet. */
export const mistShader = /* glsl */ `
uniform float uTime;
uniform vec3 uHollow, uWisp;
float mistCloud(vec2 at) {
  vec2 drift = at * 0.085 + vec2(uTime * 0.018, uTime * 0.007);
  return soilNoise(drift + 40.0) * 0.62 + soilNoise(drift * 2.7 - uTime * 0.012 + 80.0) * 0.38;
}
vec3 mistColor(float cloud) {
  return mix(uHollow, uWisp, smoothstep(0.25, 0.75, cloud));
}
`;

const vertexShader = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
}
`;
const fragmentShader = /* glsl */ `
varying vec3 vPlace;
void main() {
  // Far away the mist dissolves into the sky.
  gl_FragColor = vec4(mistColor(mistCloud(vPlace.xz)), 1.0 - smoothstep(70.0, 210.0, distance(vPlace, cameraPosition)));
  #include <colorspace_fragment>
}
`;

/** Thin banks that drift above it, one after the other as the level of the graphics allows. */
const VEILS = [4.6, 2.2, 7.2];
const veilShader = /* glsl */ `
varying vec3 vPlace;
uniform float uBank;
void main() {
  vec2 at = vPlace.xz * (1.0 + uBank * 0.35) + uBank * 31.0;
  float cloud = mistCloud(at) * 0.7 + mistCloud(at * 2.3 + 17.0) * 0.3;
  float away = distance(vPlace, cameraPosition);
  gl_FragColor = vec4(uWisp, smoothstep(0.44, 0.78, cloud) * (0.6 - uBank * 0.12) * (1.0 - smoothstep(60.0, 170.0, away)));
  #include <colorspace_fragment>
}
`;

/** The mist at the bottom of the canyon between the islands: a few flat planes, so it costs little to draw. */
export function createMist(scene: Scene) {
  const geometry = new PlaneGeometry(600, 600);
  geometry.rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({ vertexShader, fragmentShader: soilNoise + mistShader + fragmentShader, transparent: true, uniforms: mistUniforms });
  const mist = new Mesh(geometry, material);
  mist.position.y = MIST_LEVEL;
  mist.name = "mist";
  scene.add(mist);
  const veils = VEILS.map((above, bank) => {
    const veil = new Mesh(geometry, new ShaderMaterial({ vertexShader, fragmentShader: soilNoise + mistShader + veilShader, transparent: true, depthWrite: false, uniforms: { ...mistUniforms, uBank: { value: bank } } }));
    veil.position.y = MIST_LEVEL + above;
    veil.renderOrder = above;
    veil.name = "veil";
    scene.add(veil);
    return veil;
  });
  return {
    /** Shows this many of the banks above the flat mist. */
    layer(count: number) {
      veils.forEach((veil, bank) => {
        veil.visible = bank < count;
      });
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      veils.forEach((veil) => veil.material.dispose());
    }
  };
}
