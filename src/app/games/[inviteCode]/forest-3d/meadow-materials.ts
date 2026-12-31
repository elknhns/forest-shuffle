import { type Color, DoubleSide, MeshStandardMaterial, ShaderMaterial, Vector2, type WebGLProgramParametersWithUniforms } from "three";

import { clock } from "./moving-material";
import { snowOn, type Snow } from "./snow";
import { soilNoise } from "./soil-noise";

/** More spots than a player can ever choose from. */
export const MOST_SPOTS = 16;

const wind = /* glsl */ `
uniform float uTime;
${soilNoise}
float gust(vec2 at) { return soilNoise(at * 0.11 - vec2(uTime * 0.45, uTime * 0.16)); }
`;

/** The hills: the grass that is too short to be seen as blades, and mud along the streams. */
export function hillMaterial(snow: Snow): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = clock;
    shader.vertexShader = `attribute float bank;\nattribute vec3 low, high, ears;\nvarying vec3 vLow, vHighest, vEars;\nvarying float vBank;\nvarying vec2 vAt;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position.xz; vBank = bank; vLow = low; vHighest = high; vEars = ears;")}`;
    shader.fragmentShader = `varying float vBank;\nvarying vec2 vAt;\nvarying vec3 vLow, vHighest, vEars;\n${wind}${shader.fragmentShader.replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
{
  float wide = soilNoise(vAt * 0.07 + 5.0) * 0.6 + soilNoise(vAt * 0.25 + 40.0) * 0.4;
  float grain = soilNoise(vAt * 5.0) * 0.5 + soilNoise(vAt * 17.0) * 0.5;
  vec3 grass = mix(vLow * 0.8, vHighest * 0.72, smoothstep(0.3, 0.72, wide));
  grass = mix(grass, vEars * 0.7, smoothstep(0.55, 0.85, soilNoise(vAt * 0.13 + 77.0)) * 0.6);
  grass *= (0.75 + grain * 0.5) * (0.86 + 0.34 * smoothstep(0.45, 0.75, gust(vAt)));
  vec3 mud = mix(vec3(0.17, 0.125, 0.075), vec3(0.36, 0.31, 0.22), grain);
  diffuseColor.rgb = mix(mud, grass, smoothstep(0.9, 2.4, vBank + (grain - 0.5) * 1.2));
}`)}`;
  };
  return snowOn(material, snow, "meadow-hills", 0.2);
}

/** What the grass on a player's land has to know. */
export type OwnGrass = {
  /** Its colours near the trees. */
  tones: Color[];
  spring: Snow;
  /** How much of the grass around the newest tree has come, from 0 to 1. */
  grown: { value: number };
  /** Where it makes room for the marks of the spots that can be chosen. */
  spots: { value: Vector2[] };
  spotCount: { value: number };
};

/**
 * Tall grass in the wind, or the flowers in it. It lies down before the camera, so that it never hides what somebody
 * looks at. On a player's land it leaves the ground below the trees free and takes on the player's colours around them.
 */
export function grassMaterial(snow: Snow, presence: { value: number }, own: OwnGrass | null, blooms = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, side: DoubleSide, vertexColors: true });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, { uTime: clock, uPresence: presence }, own && { uTones: { value: own.tones }, uSpring: own.spring, uGrown: own.grown, uSpots: own.spots, uSpotCount: own.spotCount });
    const near = own ? /* glsl */ `
float away = mix(aNear.x, aNear.y, uGrown);
tall *= smoothstep(2.6, 3.2, away) * (0.5 + 0.5 * smoothstep(3.0, 5.5, away));
for (int index = 0; index < ${MOST_SPOTS}; index++) {
  if (index >= uSpotCount) break;
  tall *= smoothstep(1.4, 2.4, distance(uSpots[index], aMap));
}
vLively = max(1.0 - smoothstep(3.6, 6.2, away), uSpring);
${blooms ? "tall *= smoothstep(aNear.z, aNear.z + 0.06, vLively);" : "vOwn = uTones[int(aNear.z + 0.5)] * (0.8 + 0.4 * fract(rootAt.x * 7.3 + rootAt.y * 3.1));"}` : "";
    const known = own ? `/** How far the nearest tree was, how far it is now, and the tone of this tuft or what a flower needs. */\nattribute vec3 aNear;\nattribute vec2 aMap;\nuniform vec3 uTones[3];\nuniform vec2 uSpots[${MOST_SPOTS}];\nuniform int uSpotCount;\nuniform float uGrown, uSpring;\nvarying float vLively;\nvarying vec3 vOwn;\n` : "";
    shader.vertexShader = `${known}varying float vHigh, vGust;\nuniform float uPresence, uSnow;\n${wind}${shader.vertexShader
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace("#include <begin_vertex>", /* glsl */ `vec3 transformed = position;
vec2 rootAt = instanceMatrix[3].xz;
float eye = distance(cameraPosition, instanceMatrix[3].xyz);
float tall = smoothstep(1.2, 3.8, eye) * uPresence * (1.0 - 0.45 * uSnow);
${near}
vHigh = clamp(position.y, 0.0, 1.0);
vGust = gust(rootAt);
// Seen from far away there are fewer tufts, but wider ones.
transformed.xz *= 1.0 + 0.9 * smoothstep(25.0, 80.0, eye);
transformed.xz += (vGust * 0.75 - 0.2 + sin(uTime * 2.6 + rootAt.x * 1.7 + rootAt.y) * 0.06) * vHigh * vHigh * vec2(0.8, 0.35);
transformed *= tall > 0.02 ? vec3(1.0, tall, 1.0) : vec3(0.0);`)}`;
    shader.fragmentShader = `varying float vHigh, vGust;\n${own ? "varying float vLively;\nvarying vec3 vOwn;\n" : ""}${shader.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>\n${own && !blooms ? "diffuseColor.rgb = mix(diffuseColor.rgb, vOwn, vLively);\n" : ""}diffuseColor.rgb *= mix(0.5, 1.15, vHigh) * (0.84 + 0.4 * smoothstep(0.45, 0.75, vGust));`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")}`;
  };
  return snowOn(material, snow, `meadow-${blooms ? "flower" : "grass"}${own ? "-own" : ""}`);
}

/** Bushes, lit like the round shape that their leaves make. */
export function bushMaterial(snow: Snow): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  return snowOn(material, snow, "meadow-bush", -0.35);
}

/** The streams, which freeze as the snow comes. */
export function waterMaterial(snow: Snow): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: clock, uSnow: snow },
    vertexShader: /* glsl */ `
varying vec3 vAt;
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vAt;
uniform float uTime, uSnow;
${soilNoise}
float ripple(vec2 at) {
  return soilNoise(at * 1.6 + vec2(uTime * 0.5, uTime * 0.2)) * 0.6 + soilNoise(at * 4.2 - vec2(uTime * 0.4, -uTime * 0.3)) * 0.4;
}
void main() {
  vec2 at = vAt.xz;
  float high = ripple(at);
  vec3 up = normalize(vec3((high - ripple(at + vec2(0.08, 0.0))) * 0.5, 0.32, (high - ripple(at + vec2(0.0, 0.08))) * 0.5));
  vec3 way = normalize(cameraPosition - vAt);
  vec3 deep = mix(vec3(0.045, 0.11, 0.1), vec3(0.09, 0.17, 0.13), high);
  vec3 sky = mix(vec3(0.75, 0.78, 0.72), vec3(0.3, 0.5, 0.72), clamp(reflect(-way, up).y * 1.3, 0.0, 1.0));
  vec3 water = mix(deep, sky, 0.14 + 0.7 * pow(1.0 - max(0.0, dot(up, way)), 3.0)) + vec3(1.0, 0.9, 0.7) * pow(max(0.0, high - 0.68) * 3.0, 3.0) * 0.35;
  vec3 ice = mix(vec3(0.55, 0.68, 0.76), vec3(0.86, 0.91, 0.94), smoothstep(0.35, 0.65, soilNoise(at * 0.6) * 0.6 + soilNoise(at * 2.7) * 0.4));
  ice *= 1.0 - 0.25 * smoothstep(0.03, 0.0, abs(soilNoise(at * 0.9 + 9.0) - 0.5));
  gl_FragColor = vec4(mix(water, ice, uSnow), 1.0);
  #include <colorspace_fragment>
}`
  });
}
