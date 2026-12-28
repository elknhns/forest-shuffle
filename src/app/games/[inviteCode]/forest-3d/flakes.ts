import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector3, type Scene } from "three";

import { clock } from "./moving-material";

const WIND = { calm: new Vector3(0.3, -1.6, 0.1), storm: new Vector3(4.2, -4.4, 1.2) };
const BOX = new Vector3(46, 32, 46);
const MOST = 2200;
const vertexShader = /* glsl */ `
uniform float uTime, uScale;
uniform vec3 uBox, uWind;
attribute float size;
void main() {
  vec3 swing = vec3(sin(uTime * 0.9 + size * 40.0), 0.0, cos(uTime * 0.7 + size * 60.0)) * 0.4;
  // The box goes along with the camera, but its flakes stay where they are in the world.
  vec3 here = mod(position * uBox + uWind * uTime * (0.7 + size * 0.6) + swing - cameraPosition, uBox) - uBox * 0.5;
  vec4 seen = viewMatrix * vec4(here + cameraPosition, 1.0);
  gl_Position = projectionMatrix * seen;
  gl_PointSize = clamp((0.05 + size * 0.09) * uScale / -seen.z, 1.0, uScale * 0.012);
}
`;
const fragmentShader = /* glsl */ `
uniform float uOpacity;
void main() {
  float away = distance(gl_PointCoord, vec2(0.5));
  gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.2, away) * uOpacity);
}
`;

/** Falling snow around the camera, all of it in one draw call. */
export function createFlakes(scene: Scene) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(Array.from({ length: MOST * 3 }, () => Math.random()), 3));
  geometry.setAttribute("size", new Float32BufferAttribute(Array.from({ length: MOST }, () => Math.random()), 1));
  const uniforms = { uTime: clock, uScale: { value: 800 }, uBox: { value: BOX }, uWind: { value: WIND.calm.clone() }, uOpacity: { value: 0.9 } };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  const flakes = new Points(geometry, material);
  flakes.name = "flakes";
  flakes.frustumCulled = false;
  flakes.visible = false;
  scene.add(flakes);
  return {
    /** `height` is that of the picture in its own pixels. */
    fall(count: number, stage: number, height: number) {
      flakes.visible = count > 0;
      geometry.setDrawRange(0, Math.min(MOST, count));
      uniforms.uScale.value = height;
      // The second winter comes with wind.
      uniforms.uWind.value.copy(stage > 1 ? WIND.storm : WIND.calm);
    },
    dispose() {
      scene.remove(flakes);
      geometry.dispose();
      material.dispose();
    }
  };
}
