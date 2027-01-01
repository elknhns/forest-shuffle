import type { Material, WebGLProgramParametersWithUniforms, WebGLRenderer } from "three";

import { smooth } from "./camera";

/** How deep the snow lies after so many winter cards. */
export const snowDepth = [0, 0.45, 1, 1] as const;
export type Snow = { value: number };

/** From the middle to the last island. */
const SPREAD_MS = 2500;
/** One place needs this long to turn white; the rest is the way from the middle to the outer islands. */
const COVER_MS = 1100;

/** Snow stays on whatever faces the sky at least this much, and is whole a bit above. */
const CLINGS = 0.35;
const clinging = (from: number) => `smoothstep(${from.toFixed(2)}, ${Math.min(1, from + 0.5).toFixed(2)}, upward)`;

export const snowUniforms = /* glsl */ `
uniform float uSnow;
`;
/** Whatever faces the sky turns white; what hangs or stands steeply keeps its colour. */
export const snowPaint = /* glsl */ `
#include <normal_fragment_maps>
if (uSnow > 0.0) {
  float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.96, 0.97), ${clinging(CLINGS)} * uSnow * 0.93);
}
`;

/** Lets snow lie on a material. `kind` keeps materials apart whose shaders differ; a higher `clings` leaves slopes bare. */
export function snowOn<Kind extends Material>(material: Kind, snow: Snow, kind: string, clings = CLINGS): Kind {
  const dress = material.onBeforeCompile;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
    dress.call(material, shader, renderer);
    shader.uniforms.uSnow = snow;
    shader.fragmentShader = snowUniforms + shader.fragmentShader.replace("#include <normal_fragment_maps>", snowPaint.replace(clinging(CLINGS), clinging(clings)));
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
    /** How deep it will lie in the end. */
    goal: () => change?.to ?? snow.value,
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

/** How much of the leaves on the ground is left after so many winter cards, and how high the hills of snow are. */
const litterLeft = [1, 0.4, 0, 0] as const;
const driftsAt = [0, 0, 0, 1] as const;

/** For so long steam rises from a place whose snow melts, in milliseconds. */
export const STEAM_MS = 5200;

/** Everything a season does to one island; all of it spreads like the snow. */
export function createSeason() {
  const covers = { snow: createCover(), litter: createCover(), drifts: createCover(), spring: createCover() };
  const all = Object.values(covers);
  /** How far the steam has come, from 0 to 1; 0 is also when there is none. */
  const steam: Snow = { value: 0 };
  let melting: { delay: number; since: number | null } | null = null;
  return {
    snow: covers.snow.snow,
    litter: covers.litter.snow,
    drifts: covers.drifts.snow,
    /** 1 when the forest of a winner is in bloom. */
    spring: covers.spring.snow,
    steam,
    /** `stage` is the number of winter cards; `blooms` ends every winter. */
    turn(stage: number, blooms: boolean, far: number, calm: boolean) {
      const depth = blooms ? 0 : snowDepth[stage];
      if (calm || depth > 0) {
        melting = null;
        steam.value = 0;
      } else if (covers.snow.goal() > 0) {
        melting = { delay: far * (SPREAD_MS - COVER_MS), since: null };
      }
      covers.snow.turn(depth, far, calm);
      covers.litter.turn(blooms ? 0 : litterLeft[stage], far, calm);
      covers.drifts.turn(blooms ? 0 : driftsAt[stage], far, calm);
      covers.spring.turn(blooms ? 1 : 0, far, calm);
    },
    isTurning: () => melting !== null || all.some((cover) => cover.isTurning()),
    update(now: number) {
      all.forEach((cover) => cover.update(now));
      if (melting) {
        melting.since ??= now;
        steam.value = Math.max(0, (now - melting.since - melting.delay) / STEAM_MS);
        if (steam.value >= 1) {
          melting = null;
          steam.value = 0;
        }
      }
    }
  };
}
export type Season = ReturnType<typeof createSeason>;
