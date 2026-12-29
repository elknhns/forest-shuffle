import { BackSide, Color, FogExp2, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Scene } from "three";

import { clock } from "./moving-material";
import { mistUniforms } from "./mist";
import { soilNoise } from "./soil-noise";

/** How much of the dusk is gone after so many winter cards: the gold fades, the clouds close and the light turns cold. */
export const gloomAfter = [0, 0.4, 0.8, 1] as const;

const tones = {
  /** Also the colour of the haze, so that whatever is far away melts into the sky. */
  horizon: ["#d4b8a4", "#b6c0c6"],
  zenith: ["#737ea4", "#74879a"],
  cloudLit: ["#ecc09c", "#bcc4ca"],
  cloudDark: ["#76708c", "#7d8793"],
  sun: ["#ffe6c2", "#cfdcf5"],
  sky: ["#b4b4dc", "#c3d0de"],
  soil: ["#8a5f48", "#868b92"],
  mistHollow: ["#8f8a97", "#7e949a"],
  mistWisp: ["#d6c0b0", "#c6d0d0"]
} as const satisfies Record<string, readonly [dusk: string, winter: string]>;
type Tone = keyof typeof tones;
const pairs = Object.entries(tones).map(([name, pair]) => [name as Tone, ...pair.map((shade) => new Color(shade))] as [Tone, Color, Color]);
const strengths = { sun: [4.6, 1.9], sky: [1.9, 2], glow: [1, 0.15], cover: [0.9, 1] } as const;

/** The light and the colours of the air, from dusk at 0 to the depth of winter at 1. */
export function moodAt(gloom: number) {
  const at = ([dusk, winter]: readonly [number, number]) => dusk + (winter - dusk) * gloom;
  return {
    colors: Object.fromEntries(pairs.map(([name, dusk, winter]) => [name, dusk.clone().lerp(winter, gloom)])) as Record<Tone, Color>,
    sunStrength: at(strengths.sun),
    skyStrength: at(strengths.sky),
    glow: at(strengths.glow),
    cover: at(strengths.cover)
  };
}

const HAZE = 0.0062;
/** Seen from this near the haze is as thick as it gets; from further away it gets thinner, so the islands never drown in it. */
const HAZY = 0.36;
export const hazeFrom = (distance: number): number => Math.min(HAZE, HAZY / Math.max(1, distance));

const vertexShader = /* glsl */ `
varying vec3 vWay;
void main() {
  vWay = position;
  // Infinitely far away: it turns with the camera, but nobody ever comes nearer.
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;
const fragmentShader = /* glsl */ `
varying vec3 vWay;
uniform float uTime, uGlow, uCover;
uniform vec3 uSun, uHorizon, uZenith, uCloudLit, uCloudDark;
float cloudsAt(vec2 p) {
  return soilNoise(p) * 0.52 + soilNoise(p * 2.1 + 7.0) * 0.28 + soilNoise(p * 4.3 + 19.0) * 0.2;
}
void main() {
  vec3 way = normalize(vWay);
  float up = max(0.0, way.y);
  vec3 sky = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, up), 0.7));
  vec2 at = way.xz / (up + 0.22) * 1.6 + vec2(uTime * 0.006, uTime * 0.002) + 90.0;
  // The side towards the sun is thinner there and shines.
  float shade = smoothstep(0.35, 0.75, cloudsAt(at + uSun.xz * 0.25));
  float cover = smoothstep(0.62 - uCover * 0.34, 0.96 - uCover * 0.34, cloudsAt(at));
  sky = mix(sky, mix(uCloudLit, uCloudDark, shade), cover * uCover * smoothstep(0.02, 0.22, up));
  float near = max(0.0, dot(way, uSun));
  sky += vec3(1.0, 0.72, 0.42) * uGlow * (pow(near, 4.0) * 0.2 + pow(near, 40.0) * 0.32);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}
`;

/** The sky, and the haze that takes its colour. */
export function createAir(scene: Scene) {
  const uniforms = { uTime: clock, uGlow: { value: 1 }, uCover: { value: 1 }, uSun: { value: new Vector3(0, 1, 0) }, uHorizon: { value: new Color() }, uZenith: { value: new Color() }, uCloudLit: { value: new Color() }, uCloudDark: { value: new Color() } };
  const dome = new Mesh(new SphereGeometry(1, 32, 20), new ShaderMaterial({ vertexShader, fragmentShader: soilNoise + fragmentShader, uniforms, side: BackSide, depthWrite: false }));
  dome.name = "sky";
  dome.frustumCulled = false;
  // Drawn after everything solid, so it only costs what is left of the picture.
  dome.renderOrder = 1;
  scene.add(dome);
  const haze = new FogExp2("#ffffff", HAZE);
  scene.fog = haze;
  return {
    paint({ colors, glow, cover }: ReturnType<typeof moodAt>) {
      uniforms.uHorizon.value.copy(colors.horizon);
      uniforms.uZenith.value.copy(colors.zenith);
      uniforms.uCloudLit.value.copy(colors.cloudLit);
      uniforms.uCloudDark.value.copy(colors.cloudDark);
      uniforms.uGlow.value = glow;
      uniforms.uCover.value = cover;
      haze.color.copy(colors.horizon);
      mistUniforms.uHollow.value.copy(colors.mistHollow);
      mistUniforms.uWisp.value.copy(colors.mistWisp);
    },
    /** `towards` points from the ground to the sun. */
    aim(towards: Vector3) {
      uniforms.uSun.value.copy(towards).normalize();
    },
    /** The camera is this far from what it looks at. */
    look(distance: number) {
      haze.density = hazeFrom(distance);
    },
    dispose() {
      dome.geometry.dispose();
      dome.material.dispose();
      scene.fog = null;
    }
  };
}
