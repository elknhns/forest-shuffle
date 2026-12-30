import type { SpeciesId } from "../../../../game/engine/cards";

type Spot = [x: number, y: number];
/**
 * Where a hopping animal bends, in the measurements of its finished model, which faces +x.
 * Hind and front feet are told apart by `split`; `hindFoot` and `frontFoot` are the heights between which a leg turns into the body.
 */
export type Joints = { hip: Spot; back: Spot; shoulder: Spot; head: Spot; ears: [base: Spot, tip: Spot]; split: number; hindFoot: Spot; frontFoot: Spot; /** Where the skin below the mouth of a frog is, and how far it swells. */ sac?: [x: number, y: number, size: number] };

/** No ears to move, or front paws that are not on the ground. */
const NONE: Spot = [-2, -1];
const EARLESS: Joints["ears"] = [[0, 9], [0, 10]];

export const jointsOf: Partial<Record<SpeciesId, Joints>> = {
  "european-hare": { hip: [-0.22, 0.28], back: [-0.08, 0.38], shoulder: [0.195, 0.35], head: [0.39, 0.585], ears: [[0.355, 0.64], [0.08, 1.03]], split: 0.13, hindFoot: [0.09, 0.22], frontFoot: [0.14, 0.3] },
  "red-squirrel": { hip: [-0.07, 0.2], back: [-0.03, 0.3], shoulder: [0.05, 0.46], head: [0.19, 0.65], ears: EARLESS, split: 0.4, hindFoot: [0.06, 0.16], frontFoot: NONE },
  "common-toad": { hip: [-0.22, 0.17], back: [-0.08, 0.26], shoulder: [0.14, 0.26], head: [0.34, 0.33], ears: EARLESS, split: 0.13, hindFoot: [0.08, 0.2], frontFoot: [0.08, 0.2], sac: [0.33, 0.18, 0.1] },
  "tree-frog": { hip: [-0.2, 0.15], back: [-0.08, 0.23], shoulder: [0.12, 0.23], head: [0.3, 0.3], ears: EARLESS, split: 0.12, hindFoot: [0.07, 0.18], frontFoot: [0.07, 0.18], sac: [0.3, 0.166, 0.13] }
};

/** Where the neck and the head of an animal bend when it raises its muzzle to call, in the measurements of its finished model. */
export const throatOf: Partial<Record<SpeciesId, { neck: Spot; head: Spot; muzzle: Spot }>> = {
  wolf: { neck: [0.45, 0.97], head: [0.8, 1.22], muzzle: [1.11, 1.17] }
};

export const throatShader = /* glsl */ `
uniform vec4 uThroat; // where neck and head bend
uniform vec3 uMuzzle; // its tip, and how far it is raised
/** The neck rises, and the head lies back on it until the muzzle points to the sky. */
void howl(inout vec3 point, inout vec3 normal) {
  vec2 neck = uThroat.zw - uThroat.xy;
  vec2 muzzle = uMuzzle.xy - uThroat.zw;
  float along = dot(point.xy - uThroat.xy, neck) / dot(neck, neck);
  // The ears belong to the head, although they stand behind its joint.
  float head = max(smoothstep(-0.35, 0.2, dot(point.xy - uThroat.zw, muzzle) / dot(muzzle, muzzle)) * step(0.35, along), smoothstep(1.1, 1.3, along));
  float up = smoothstep(-0.15, 0.75, along);
  float back = head * 1.05 * uMuzzle.z;
  point.xy = uThroat.zw + turned(point.xy - uThroat.zw, back);
  normal.xy = turned(normal.xy, back);
  float raised = up * 0.42 * uMuzzle.z;
  point.xy = uThroat.xy + turned(point.xy - uThroat.xy, raised);
  normal.xy = turned(normal.xy, raised);
}
`;

export const limbUniforms = /* glsl */ `
uniform float uLimber; // 1 for animals with joints
uniform vec4 uGait;    // pressed down, stretched, angle of the hind legs and of the front legs
uniform vec4 uMien;    // nod, look to the side, ears laid back, how far it stands up
uniform vec4 uSpine;   // back and shoulder
uniform vec4 uSkull;   // head, and the hip
uniform vec4 uEars;    // from their base to their tip
uniform vec4 uFeet;    // heights between which hind and front legs turn into the body
uniform vec4 uSac;     // where the skin below the mouth is, how far it swells, and how full it is
uniform float uSplit;  // between the front and the hind feet

void hinge(inout vec3 point, inout vec3 normal, vec2 joint, float angle) {
  point.xy = joint + turned(point.xy - joint, angle);
  normal.xy = turned(normal.xy, angle);
}
/** Bends an animal at its joints. Every joint takes along what is beyond it, and lets go of the body little by little. */
void limber(inout vec3 point, inout vec3 normal) {
  vec3 here = point;
  vec2 neck = uSkull.xy - uSpine.zw;
  float head = smoothstep(0.3, 0.85, dot(here.xy - uSpine.zw, neck) / dot(neck, neck));
  vec2 ear = normalize(uEars.zw - uEars.xy);
  vec2 fromEar = here.xy - uEars.xy;
  float ears = smoothstep(0.0, 0.16, dot(fromEar, ear)) * smoothstep(-0.085, -0.05, ear.x * -fromEar.y + ear.y * fromEar.x);
  head = max(head, ears);
  float aside = smoothstep(0.04, 0.1, abs(here.z));
  float front = smoothstep(uSplit - 0.05, uSplit + 0.05, here.x);
  float hindLeg = (1.0 - smoothstep(uFeet.x, uFeet.y, here.y)) * (1.0 - front) * aside;
  float frontLeg = (1.0 - smoothstep(uFeet.z, uFeet.w, here.y)) * front;
  float chest = max(head, smoothstep(uSpine.x - 0.12, uSpine.x + 0.24, here.x));

  if (uSac.w > 0.0) {
    // The skin of the throat swells downwards, most of all in the middle, so it never tears. The mouth above it and the legs beside it stay as they are.
    vec2 off = vec2((here.x - uSac.x) / 0.105, here.z / 0.095);
    float ahead = max(0.0, here.x - uSac.x) * 0.4;
    float skin = exp(-dot(off, off)) * (1.0 - smoothstep(uSac.y + 0.025, uSac.y + 0.09, here.y - ahead)) * smoothstep(uSac.y - 0.1, uSac.y - 0.04, here.y);
    point += vec3(0.4, -0.85, 0.0) * uSac.z * uSac.w * skin;
    point.z += here.z * 0.55 * uSac.w * skin;
    normal = normalize(normal + vec3(off.x, -0.3, off.y) * uSac.w * skin * 1.3);
  }

  // The two ears never move quite together.
  hinge(point, normal, uEars.xy, uMien.z * ears * (here.z > 0.0 ? 1.0 : 0.8));
  hinge(point, normal, uSpine.zw, uMien.x * head);
  float look = uMien.y * head;
  point.xz = vec2(uSpine.z, 0.0) + turned(point.xz - vec2(uSpine.z, 0.0), look);
  normal.xz = turned(normal.xz, look);
  hinge(point, normal, uSpine.zw, uGait.w * frontLeg);
  hinge(point, normal, uSpine.xy, uMien.w * chest);
  hinge(point, normal, uSkull.zw, uGait.z * hindLeg);
  // A body that is pressed down gets wider, and one that is stretched gets slimmer.
  point.y *= 1.0 - uGait.x * 0.2;
  point.z *= 1.0 + uGait.x * 0.07 - uGait.y * 0.06;
  point.x += (point.x - uSkull.z) * uGait.y * 0.16 * (1.0 - hindLeg);
  // Its flanks breathe and its nose twitches.
  float flank = smoothstep(0.35, 0.0, distance(here.xy, uSpine.xy));
  point.z *= 1.0 + flank * 0.035 * sin(uTime * 4.6 + uBody.y);
  float nose = smoothstep(0.1, 0.2, here.x - uSkull.x) * head * (1.0 - ears);
  point.y += nose * 0.007 * sin(uTime * 23.0) * smoothstep(0.1, 0.6, sin(uTime * 0.9 + uBody.y));
}
`;
