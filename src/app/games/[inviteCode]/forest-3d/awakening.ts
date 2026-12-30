import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector2, Vector3, type WebGLRenderer } from "three";

import { ease } from "./easing";
import { hash } from "./hash";

/**
 * How an animal is called to life, in milliseconds from when it appears: sparks fly from the hole of its card to it
 * until `gathered`, it is made of light until `whole`, and then its own colours come back until `ends`.
 */
export const AWAKENING = { gathered: 620, whole: 900, ends: 2700 };
const SPARKS = 90;
/** Sparks come out of the ground this far apart, and rise this high on their way. */
const [HOLE, ARCH] = [0.3, 0.9];

/** How much of an animal is light instead of fur, from 1 to 0. */
export const lightAt = (age: number): number => 1 - ease((age - AWAKENING.whole) / (AWAKENING.ends - AWAKENING.whole));

/** How bright the air around it is: most of all when the sparks arrive. */
export const haloAt = (age: number): number => ease(age / AWAKENING.gathered) * (1 - ease((age - AWAKENING.gathered) / (AWAKENING.ends - AWAKENING.gathered)));

const sparkVertex = /* glsl */ `
uniform float uAge, uScale, uReach;
uniform vec3 uFrom, uTo;
attribute vec4 aSeed;
attribute vec3 color;
varying vec3 vColor;
varying float vShown;
void main() {
  // First to the animal, one after the other, then up around it.
  float way = clamp((uAge - aSeed.x * 260.0) / (${AWAKENING.gathered - 200}.0 + aSeed.y * 160.0), 0.0, 1.0);
  float gone = way * way * (3.0 - 2.0 * way);
  float after = max(0.0, uAge - ${AWAKENING.gathered}.0 - aSeed.x * 500.0) / 1000.0;
  float angle = aSeed.z * 6.2832 + gone * 2.0 + after * (1.2 + aSeed.y);
  vec3 around = vec3(cos(angle), (aSeed.w - 0.5) * 1.2, sin(angle)) * uReach * (0.55 + aSeed.y * 0.6);
  vec3 start = uFrom + vec3(cos(angle), 0.0, sin(angle)) * aSeed.y * ${HOLE};
  vec3 at = mix(start, uTo + around, gone);
  at.y += sin(gone * 3.1416) * ${ARCH} * (0.5 + aSeed.w) + after * (0.35 + aSeed.w * 0.7);
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  float life = clamp(after / (0.7 + aSeed.y * 0.9), 0.0, 1.0);
  vShown = step(0.0001, way) * (1.0 - life) * (0.7 + 0.3 * sin(uAge * 0.02 + aSeed.z * 40.0));
  gl_PointSize = vShown > 0.0 ? (0.05 + aSeed.w * 0.07) * uScale / -seen.z : 0.0;
  vColor = color;
}
`;
const sparkFragment = /* glsl */ `
uniform float uShown;
varying vec3 vColor;
varying float vShown;
void main() {
  float away = length(gl_PointCoord - 0.5) * 2.0;
  float soft = exp(-away * away * 5.0) + 0.8 * smoothstep(0.28, 0.0, away);
  gl_FragColor = vec4(vColor, soft * vShown * uShown * smoothstep(1.0, 0.8, away));
  #include <colorspace_fragment>
}
`;
/** A soft light in the air that always faces the viewer, or one that lies on the ground. */
const glowVertex = /* glsl */ `
uniform vec3 uTo;
uniform float uReach, uFlat;
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  vec4 lying = modelViewMatrix * vec4(uTo.x + position.x * uReach * 2.0, 0.07, uTo.z + position.y * uReach * 2.0, 1.0);
  vec4 facing = modelViewMatrix * vec4(uTo, 1.0);
  facing.xy += position.xy * uReach * 2.0;
  gl_Position = projectionMatrix * mix(facing, lying, uFlat);
}
`;
const glowFragment = /* glsl */ `
uniform float uShown;
varying vec2 vAt;
void main() {
  float away = length(vAt);
  gl_FragColor = vec4(1.0, 0.66, 0.26, uShown * (exp(-away * away * 4.0) - 0.018) * step(away, 1.0));
  #include <colorspace_fragment>
}
`;

/** The light that gathers around one animal. All places are on the map of its island. */
export function createAwakening(from: Vector3) {
  const group = new Group();
  group.name = "awakening";
  const [uFrom, uTo, uReach, uAge, uScale] = [{ value: from.clone() }, { value: from.clone() }, { value: 1 }, { value: 0 }, { value: 800 }];
  const uShown = { value: 1 };
  const look = { transparent: true, depthWrite: false, blending: AdditiveBlending };
  const shades = ["#ffd98a", "#fff1c4", "#ffc65c"].map((shade) => new Color(shade));
  const indices = Array.from({ length: SPARKS }, (_, index) => index);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
  geometry.setAttribute("aSeed", new Float32BufferAttribute(indices.flatMap((index) => [1, 2, 3, 4].map((salt) => hash(index + salt * 13, salt + 61))), 4));
  geometry.setAttribute("color", new Float32BufferAttribute(indices.flatMap((index) => shades[index % shades.length].toArray()), 3));
  const sparks = new Points(geometry, new ShaderMaterial({ vertexShader: sparkVertex, fragmentShader: sparkFragment, uniforms: { uAge, uScale, uReach, uFrom, uTo, uShown }, ...look }));
  const size = new Vector2();
  sparks.onBeforeRender = (renderer: Pick<WebGLRenderer, "getDrawingBufferSize">) => {
    uScale.value = renderer.getDrawingBufferSize(size).y;
  };
  const glows = [
    { flat: 0, wide: 2.6, strength: 0.3 },
    { flat: 1, wide: 3, strength: 0.34 }
  ].map(({ flat, wide, strength }) => {
    const uniforms = { uTo, uReach: { value: 1 }, uFlat: { value: flat }, uShown: { value: 0 } };
    return { wide, strength, uniforms, mesh: new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment, uniforms, side: 2, ...look })) };
  });
  group.add(...glows.map(({ mesh }) => mesh), sparks);
  group.children.forEach((child) => (child.frustumCulled = false));
  return {
    group,
    /** `at` is the middle of the animal by now, `reach` how large it is, and `presence` how much of the forest can be seen. */
    update(age: number, at: Vector3, reach: number, presence: number) {
      uAge.value = age;
      uTo.value.copy(at);
      uReach.value = reach;
      uShown.value = presence;
      glows.forEach(({ wide, strength, uniforms }) => {
        uniforms.uReach.value = reach * wide;
        // Whoever comes through the air does not light the ground below.
        uniforms.uShown.value = strength * haloAt(age) * presence * (uniforms.uFlat.value === 1 ? 1 - ease((at.y - 0.5) / 1.2) : 1);
      });
    },
    dispose() {
      group.removeFromParent();
      for (const { geometry: shape, material } of [sparks, ...glows.map(({ mesh }) => mesh)]) {
        shape.dispose();
        material.dispose();
      }
    }
  };
}
export type Awakening = ReturnType<typeof createAwakening>;
