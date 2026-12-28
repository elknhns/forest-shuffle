import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, type Material, type WebGLProgramParametersWithUniforms } from "three";

import type { Motion, Pose } from "./motion";
import { snowPaint, snowUniforms, type Snow } from "./snow";

/** Seconds, shared by everything that moves by itself. */
export const clock = { value: 0 };

/**
 * The models have no skeleton. Instead the graphics card bends them: plants by their height, legs below the hip
 * and wings outside the hinge. All measurements are the model's own, before it is scaled.
 */
const declarations = /* glsl */ `
uniform float uTime;
uniform vec4 uWind;   // how far the top bends, height of the plant, phase, trembling of the leaves
uniform vec4 uLegs;   // height of the hip, how far the legs swing, phase, more than four legs
uniform vec4 uWings;  // hinge, how far the wings swing, phase, how far up they are held
uniform vec3 uBody;   // liveliness, phase, how far it winds like a salamander
`;
const bending = /* glsl */ `
#include <begin_vertex>
{
  vec3 here = position;
  if (uWind.y > 0.0) {
    float lift = max(0.0, here.y) / uWind.y;
    float gust = 0.35 + sin(uTime * 1.25 + uWind.z) * 0.55 + sin(uTime * 0.53 + uWind.z * 1.7) * 0.4;
    transformed.xz += vec2(1.0, 0.45) * gust * uWind.x * pow(lift, 1.6);
    transformed += uWind.w * smoothstep(0.36, 0.55, lift) * sin(uTime * 3.6 + vec3(here.y + here.z, here.x * 1.3, here.y + here.x) * 5.0);
  }
  if (uLegs.y > 0.0) {
    float below = max(0.0, uLegs.x - here.y);
    float pair = uLegs.w > 0.5 ? here.x * 14.0 : (here.x > 0.0 ? 0.0 : 3.14159);
    float step = uLegs.z + pair + (here.z > 0.0 ? 0.0 : 3.14159);
    transformed.x += sin(step) * below * 0.45 * uLegs.y;
    transformed.y += max(0.0, cos(step)) * min(below * 2.0, uLegs.x) * 0.16 * uLegs.y;
    transformed.z += sin(here.x * 5.0 - uLegs.z) * uBody.z * uLegs.y;
  }
  if (uWings.y > 0.0) {
    float reach = max(0.0, abs(here.z) - uWings.x);
    // The tip follows a little later than the shoulder.
    float angle = (sin(uWings.z - reach * 1.1) * 0.75 + uWings.w) * uWings.y;
    transformed.z += sign(here.z) * reach * (cos(angle) - 1.0);
    transformed.y += reach * sin(angle);
  }
  if (uBody.x > 0.0) {
    float above = smoothstep(0.12, 0.4, here.y) * uBody.x;
    transformed.y += above * (0.012 * here.y * sin(uTime * 1.9 + uBody.y) + 0.028 * smoothstep(0.2, 0.7, here.x) * sin(uTime * 0.8 + uBody.y * 2.0));
    transformed.z += above * 0.05 * smoothstep(-0.3, -0.9, here.x) * sin(uTime * 2.3 + uBody.y);
  }
}
`;

/** The materials of one thing in the forest, for the picture and for its shadow. */
export type MovingMaterial = {
  picture: MeshStandardMaterial;
  shadow: MeshDepthMaterial;
  /** `smooth` is false for the simple shapes, which show their facets. */
  dress(smooth: boolean): void;
  pose(pose: Pose): void;
  dispose(): void;
};

/** `height` is that of the plant; `phase` makes neighbours move one after the other. Snow lies on plants, never on animals. */
export function createMovingMaterial(motion: Motion, height: number, phase: number, snow: Snow = { value: 0 }): MovingMaterial {
  const sway = motion.kind === "sway" ? motion.amount : 0;
  const winged = motion.kind === "perch" || motion.kind === "hover" ? motion : null;
  const walking = motion.kind === "walk" ? motion : null;
  const uniforms = {
    uTime: clock,
    uWind: { value: [sway, sway > 0 ? height : 0, phase, Math.min(0.016, sway * 0.15)] },
    uLegs: { value: [walking?.legs.hip ?? 0, 0, 0, walking?.legs.many ? 1 : 0] },
    uWings: { value: [winged?.hinge ?? 0, 0, 0, winged?.flutter ? 0.4 : 0.12] },
    uSnow: motion.kind === "sway" ? snow : { value: 0 },
    uBody: { value: [motion.kind === "sway" || motion.kind === "hover" ? 0 : 1, phase, walking?.wriggle ?? 0] }
  };
  const bend = <T extends Material>(material: T): T => {
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = declarations + shader.vertexShader.replace("#include <begin_vertex>", bending);
      // The shadow has no colour, so there is nothing to replace.
      // Without its opacity being fixed to 1, a model can fade at any time without another shader.
      shader.fragmentShader = snowUniforms + shader.fragmentShader.replace("#include <normal_fragment_maps>", snowPaint).replace("#include <opaque_fragment>", "gl_FragColor = vec4(outgoingLight, diffuseColor.a);");
    };
    return material;
  };
  const picture = bend(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide }));
  const shadow = bend(new MeshDepthMaterial({ side: DoubleSide }));
  return {
    picture,
    shadow,
    dress(smooth) {
      if (picture.flatShading === smooth) {
        picture.flatShading = !smooth;
        picture.needsUpdate = true;
      }
    },
    pose({ stride, strideAt, flap, flapAt }) {
      // Large numbers lose their precision on phones, so only the angle within one turn is passed on.
      uniforms.uLegs.value[1] = stride;
      uniforms.uLegs.value[2] = strideAt % (Math.PI * 2);
      uniforms.uWings.value[1] = flap;
      uniforms.uWings.value[2] = flapAt % (Math.PI * 2);
    },
    dispose() {
      picture.dispose();
      shadow.dispose();
    }
  };
}
