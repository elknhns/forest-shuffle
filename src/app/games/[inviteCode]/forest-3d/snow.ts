import type { Material, WebGLProgramParametersWithUniforms, WebGLRenderer } from "three";

import { smooth } from "./camera";

/** How deep the snow lies after so many winter cards. */
export const snowDepth = [0, 0.45, 1, 1] as const;
export type Snow = { value: number };

/** From the middle to the last island. */
const SPREAD_MS = 2500;
/** One place needs this long to turn white; the rest is the way from the middle to the outer islands. */
const COVER_MS = 1100;

/** Whatever faces the sky turns white; what hangs or stands steeply keeps its colour. */
export const snowUniforms = /* glsl */ `
uniform float uSnow;
`;
export const snowPaint = /* glsl */ `
#include <normal_fragment_maps>
if (uSnow > 0.0) {
  float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.96, 0.97), smoothstep(0.35, 0.85, upward) * uSnow * 0.93);
}
`;

/** Lets snow lie on a material. `kind` keeps materials apart whose shaders differ. */
export function snowOn<Kind extends Material>(material: Kind, snow: Snow, kind: string): Kind {
  const dress = material.onBeforeCompile;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
    dress.call(material, shader, renderer);
    shader.uniforms.uSnow = snow;
    shader.fragmentShader = snowUniforms + shader.fragmentShader.replace("#include <normal_fragment_maps>", snowPaint);
  };
  material.customProgramCacheKey = () => `snow-${kind}`;
  return material;
}

/** The snow on one place. It comes from the middle of the canyon, so whoever is further away waits longer. */
export function createCover() {
  const snow: Snow = { value: 0 };
  let change: { from: number; to: number; delay: number; since: number | null } | null = null;
  return {
    snow,
    /** `far` is 0 in the middle and 1 at the outermost island. */
    turn(depth: number, far: number, calm: boolean) {
      if (calm) {
        snow.value = depth;
        change = null;
      } else if (depth !== (change?.to ?? snow.value)) {
        change = { from: snow.value, to: depth, delay: far * (SPREAD_MS - COVER_MS), since: null };
      }
    },
    isTurning: () => change !== null,
    update(now: number) {
      if (change) {
        change.since ??= now;
        const progress = Math.min(1, Math.max(0, (now - change.since - change.delay) / COVER_MS));
        snow.value = change.from + (change.to - change.from) * smooth(progress);
        change = progress < 1 ? change : null;
      }
    }
  };
}
