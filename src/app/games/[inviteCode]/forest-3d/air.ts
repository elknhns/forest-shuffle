import { BackSide, Color, FogExp2, Mesh, ShaderMaterial, SphereGeometry, Vector3, Vector4, type Scene } from "three";

import { FIRST_ENVIRONMENT, type Environment } from "../../../../game/engine/environment";
import "./ground-haze";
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
/** Over the meadow the sky is clear and blue, and the light warm like that of an afternoon. */
const meadowTones: Record<Tone, readonly [clear: string, winter: string]> = {
  ...tones,
  horizon: ["#d3dfe0", "#c3cdd3"],
  zenith: ["#3f7dbd", "#7f97ad"],
  cloudLit: ["#fff4e2", "#d3dadf"],
  cloudDark: ["#a9b3c0", "#8d99a6"],
  sun: ["#ffe9bd", "#dbe5f7"],
  sky: ["#b9d2ec", "#c9d6e4"],
  soil: ["#7d7a45", "#8f959b"]
};
const pairsOf = (of: Record<Tone, readonly [string, string]>) => Object.entries(of).map(([name, pair]) => [name as Tone, ...pair.map((shade) => new Color(shade))] as [Tone, Color, Color]);
const pairs: Record<Environment, Array<[Tone, Color, Color]>> = { canyon: pairsOf(tones), meadow: pairsOf(meadowTones) };
const strengths = { sun: [4.6, 1.9], sky: [1.9, 2], glow: [1, 0.15], cover: { canyon: [0.9, 1], meadow: [0.38, 1] } } as const;

/** The light and the colours of the air, from dusk at 0 to the depth of winter at 1. */
export function moodAt(gloom: number, environment: Environment = FIRST_ENVIRONMENT) {
  const at = ([dusk, winter]: readonly [number, number]) => dusk + (winter - dusk) * gloom;
  return {
    colors: Object.fromEntries(pairs[environment].map(([name, dusk, winter]) => [name, dusk.clone().lerp(winter, gloom)])) as Record<Tone, Color>,
    sunStrength: at(strengths.sun),
    skyStrength: at(strengths.sky),
    glow: at(strengths.glow),
    cover: at(strengths.cover[environment])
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
uniform vec4 uGap; // where the sun breaks through, and how much
uniform vec3 uSun, uHorizon, uZenith, uCloudLit, uCloudDark;
float cloudsAt(vec2 p) {
  return soilNoise(p) * 0.52 + soilNoise(p * 2.1 + 7.0) * 0.28 + soilNoise(p * 4.3 + 19.0) * 0.2;
}
void main() {
  vec3 way = normalize(vWay);
  float up = max(0.0, way.y);
  vec3 sky = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.6, up), 0.7));
  vec2 at = way.xz / (up + 0.22) * 1.6 + vec2(uTime * 0.006, uTime * 0.002) + 90.0;
  float near = max(0.0, dot(way, uSun));
  float gap = pow(max(0.0, dot(way, uGap.xyz)), 26.0) * uGap.w;
  float thick = cloudsAt(at);
  // The side towards the sun is thinner there and shines.
  float shade = smoothstep(0.35, 0.75, cloudsAt(at + uSun.xz * 0.25));
  float cover = smoothstep(0.62 - uCover * 0.34, 0.96 - uCover * 0.34, thick) * (1.0 - gap * 0.75);
  vec3 cloud = mix(uCloudLit, uCloudDark, shade);
  // Their thin edges let the light through, the more the nearer they are to the sun.
  float edge = cover * (1.0 - cover) * 4.0;
  cloud += vec3(1.0, 0.78, 0.52) * edge * (0.08 + pow(near, 3.0) * 0.55 * uGlow + gap * 0.3);
  sky = mix(sky, cloud, cover * uCover * smoothstep(0.02, 0.22, up));
  // High and far above them, thin feathers of ice that hardly move.
  float feather = smoothstep(0.5, 0.85, soilNoise(vec2(at.x * 0.35, at.y * 1.9) + 31.0)) * (1.0 - cover);
  sky = mix(sky, uCloudLit, feather * 0.35 * smoothstep(0.1, 0.4, up));
  // The air is brightest where it is thickest, just above the horizon and under the sun.
  sky += vec3(1.0, 0.74, 0.46) * uGlow * exp(-up * 9.0) * pow(near, 2.0) * 0.16;
  sky += vec3(1.0, 0.72, 0.42) * uGlow * (pow(near, 4.0) * 0.2 + pow(near, 40.0) * 0.32 + pow(near, 420.0) * 0.5 * (1.0 - cover * 0.8));
  sky += vec3(1.0, 0.84, 0.6) * gap * 0.17;
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}
`;

/** The air over the meadow is clearer, because no mist rises from it. */
const CLEARER = 0.62;

/** The sky, and the haze that takes its colour. */
export function createAir(scene: Scene, environment: Environment = FIRST_ENVIRONMENT) {
  const uniforms = { uTime: clock, uGlow: { value: 1 }, uCover: { value: 1 }, uGap: { value: new Vector4(0, 1, 0, 0) }, uSun: { value: new Vector3(0, 1, 0) }, uHorizon: { value: new Color() }, uZenith: { value: new Color() }, uCloudLit: { value: new Color() }, uCloudDark: { value: new Color() } };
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
    /** The clouds open where a beam of the sun comes out of them. */
    part(gap: { at: Vector3; strength: number } | null, eye: Vector3, presence: number) {
      const { value } = uniforms.uGap;
      const { x, y, z } = gap ? gap.at.sub(eye).normalize() : { x: 0, y: 1, z: 0 };
      value.set(x, y, z, (gap?.strength ?? 0) * presence);
    },
    /** The camera is this far from what it looks at. */
    look(distance: number) {
      haze.density = hazeFrom(distance) * (environment === "meadow" ? CLEARER : 1);
    },
    dispose() {
      dome.geometry.dispose();
      dome.material.dispose();
      scene.fog = null;
    }
  };
}
