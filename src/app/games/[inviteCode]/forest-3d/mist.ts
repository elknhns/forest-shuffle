import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from "three";

import { clock } from "./moving-material";
import { soilNoise } from "./soil-noise";

/** The mist hides the canyon from here down. */
export const MIST_LEVEL = -19;

export const mistUniforms = { uTime: clock, uHollow: { value: new Color("#8ea7ae") }, uWisp: { value: new Color("#dce7e6") } };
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

/** The mist at the bottom of the canyon between the islands: one flat plane, so it costs little to draw. */
export function createMist(scene: Scene) {
  const geometry = new PlaneGeometry(600, 600);
  geometry.rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({ vertexShader, fragmentShader: soilNoise + mistShader + fragmentShader, transparent: true, uniforms: mistUniforms });
  const mist = new Mesh(geometry, material);
  mist.position.y = MIST_LEVEL;
  mist.name = "mist";
  scene.add(mist);
  return {
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
