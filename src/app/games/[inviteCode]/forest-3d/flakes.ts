import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector3, type Scene } from "three";

import { clock } from "./moving-material";

const WIND = { calm: new Vector3(0.35, -1.05, 0.12), storm: new Vector3(2.3, -1.9, 0.7) };
const BOX = new Vector3(46, 28, 46);
/** A few flakes of the second winter drift by right in front of the eye, large and out of focus. */
const CLOSE = { box: new Vector3(9, 6.5, 9), count: 46 };
const MOST = 2200;
/** So many seconds of its flight a flake shows at once when the wind drives it, like in a photograph. */
const EXPOSURE = { calm: 0, storm: 0.022 };
const vertexShader = /* glsl */ `
uniform float uTime, uScale, uExposure;
uniform vec3 uBox, uCloseBox, uWind;
uniform int uClose;
attribute vec4 aFlake; // its size, how it flutters, how quickly, and its shape
varying float vShown, vShape, vTurn, vStretch, vSoft;
varying vec2 vAlong;
void main() {
  bool isClose = gl_VertexID < uClose;
  vec3 box = isClose ? uCloseBox : uBox;
  // Large tufts are heavier, and each finds its own way down: it slides aside, slows down and slips again.
  float heavy = 0.75 + aFlake.x * 0.55;
  float pace = 0.5 + aFlake.z * 0.9;
  float phase = aFlake.y * 6.2832;
  vec3 flutter = vec3(sin(uTime * pace + phase) + 0.4 * sin(uTime * pace * 2.3 + phase * 3.0), 0.35 * sin(uTime * pace * 2.0 + phase), cos(uTime * pace * 0.8 + phase * 1.7)) * (0.16 + 0.34 * aFlake.w);
  // The box goes along in front of the camera, where all of it is seen, but its flakes stay where they are in the world.
  vec3 middle = cameraPosition - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * box.x * 0.42;
  vec3 here = mod(position * box + uWind * uTime * heavy * (isClose ? 0.45 : 1.0) + flutter - middle, box) - box * 0.5;
  vec4 seen = viewMatrix * vec4(here + middle, 1.0);
  gl_Position = projectionMatrix * seen;
  float away = max(0.1, -seen.z);
  float wide = mix(0.09, 0.21, aFlake.x * aFlake.x) * uScale / away;
  // Driven by the wind it leaves a short streak.
  vec2 driven = (mat3(viewMatrix) * uWind).xy * heavy * uExposure * uScale / away;
  float drawn = max(2.4, wide);
  vStretch = 1.0 + length(driven) / drawn;
  vAlong = length(driven) > 0.001 ? normalize(vec2(driven.x, -driven.y)) : vec2(1.0, 0.0);
  gl_PointSize = min(drawn * vStretch, uScale * 0.05);
  // What is smaller than a point only gets fainter; close to the eye a flake is out of focus, and the furthest ones are lost in the haze.
  vShown = min(1.0, wide / 1.5) * smoothstep(isClose ? 0.3 : 0.6, isClose ? 1.4 : 3.2, away) * (1.0 - smoothstep(0.42, 0.5, max(abs(here.y) / box.y, max(abs(here.x), abs(here.z)) / box.x)));
  vSoft = isClose ? 1.0 : smoothstep(5.0, 1.5, away);
  vShape = aFlake.w * 6.2832;
  vTurn = phase + uTime * (aFlake.z - 0.5) * 2.4;
}
`;
const fragmentShader = /* glsl */ `
uniform float uOpacity;
uniform vec3 uTint;
varying float vShown, vShape, vTurn, vStretch, vSoft;
varying vec2 vAlong;
void main() {
  vec2 at = (gl_PointCoord - 0.5) * 2.0;
  at = vec2(dot(at, vAlong), dot(at, vec2(-vAlong.y, vAlong.x)) * vStretch);
  float cos_ = cos(vTurn);
  float sin_ = sin(vTurn);
  vec2 turned = vec2(at.x * cos_ - at.y * sin_, at.x * sin_ + at.y * cos_);
  // A tuft of several crystals: no two have the same outline, and as it tumbles it is seen from the side now and then.
  turned.y /= 0.55 + 0.45 * abs(cos(vTurn * 0.7 + vShape));
  float angle = atan(turned.y, turned.x);
  // Out of focus only the coarsest of its outline is left.
  float rim = 0.7 + 0.13 * sin(angle * 3.0 + vShape) + (1.0 - vSoft) * (0.1 * sin(angle * 5.0 - vShape * 2.0) + 0.06 * sin(angle * 9.0 + vShape * 5.0));
  float away = length(turned);
  float body = smoothstep(rim, rim * mix(0.35, 0.0, vSoft), away);
  gl_FragColor = vec4(uTint * (0.9 + 0.1 * body), body * vShown * uOpacity * mix(1.0, 0.55, vSoft));
  #include <colorspace_fragment>
}
`;

/** Falling snow around the camera, all of it in one draw call. */
export function createFlakes(scene: Scene) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(Array.from({ length: MOST * 3 }, () => Math.random()), 3));
  // Most flakes are small.
  geometry.setAttribute("aFlake", new Float32BufferAttribute(Array.from({ length: MOST }, () => [Math.random() ** 1.7, Math.random(), Math.random(), Math.random()]).flat(), 4));
  const uniforms = { uTime: clock, uScale: { value: 800 }, uExposure: { value: 0 }, uBox: { value: BOX }, uCloseBox: { value: CLOSE.box }, uClose: { value: 0 }, uWind: { value: WIND.calm.clone() }, uOpacity: { value: 0.95 }, uTint: { value: new Color("#ffffff") } };
  const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  const flakes = new Points(geometry, material);
  flakes.name = "flakes";
  flakes.frustumCulled = false;
  flakes.visible = false;
  scene.add(flakes);
  return {
    /** `height` is that of the picture in its own pixels. */
    fall(count: number, stage: number, height: number) {
      const weather = stage > 1 ? "storm" : "calm";
      flakes.visible = count > 0;
      geometry.setDrawRange(0, Math.min(MOST, count));
      uniforms.uScale.value = height;
      // The second winter comes with wind.
      uniforms.uWind.value.copy(WIND[weather]);
      uniforms.uExposure.value = EXPOSURE[weather];
      uniforms.uClose.value = stage > 1 ? CLOSE.count : 0;
    },
    dispose() {
      scene.remove(flakes);
      geometry.dispose();
      material.dispose();
    }
  };
}
