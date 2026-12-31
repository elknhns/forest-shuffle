import { DoubleSide, MeshDepthMaterial, Vector4, MeshStandardMaterial, type Material, type WebGLProgramParametersWithUniforms } from "three";

import type { SpeciesId } from "../../../../game/engine/cards";
import { birdBodies, GROUND, LEVELLING, SHOULDER, type BirdBody } from "./detailed/bird-bodies";
import { gazeOf, glanceShader } from "./gaze";
import { leafShader } from "./leaf-texture";
import { jointsOf, limbUniforms, throatOf, throatShader } from "./limbs";
import type { Motion, Pose } from "./motion";
import { photoShader, photosOf } from "./photos";
import { snowPaint, snowUniforms, type Snow } from "./snow";

/** Seconds, shared by everything that moves by itself. */
export const clock = { value: 0 };
/** What the camera is with, as the camera sees it, and how far around it the leaves in front make room. Nothing makes room for 0. */
export const parting = { value: new Vector4() };

/**
 * The models have no skeleton. Instead the graphics card bends them: plants by their height, legs below the hip
 * and wings outside the hinge. All measurements are the model's own, before it is scaled.
 */
const declarations = /* glsl */ `
uniform float uTime;
uniform vec4 uWind;   // how far the top bends, height of the plant, phase, trembling of the leaves
uniform vec2 uWindTo; // where the wind blows, seen from a model that may be turned
uniform vec4 uLegs;   // height of the hip, how far the legs swing, phase, more than four legs
uniform vec4 uSplay;  // for legs at the sides: from where to where, how the body leans in the model, and where the tail starts
uniform vec4 uWings;  // hinge, how far the wings swing, phase, how far up they are held
uniform vec3 uBody;   // liveliness, phase, how far it winds like a salamander
uniform float uFold;  // how far the spread wings of a bird are folded
uniform vec4 uChest;  // its middle, where the wings leave the body, and the slope of the body on its seat
uniform vec2 uNeck;   // from the chest to the head while it sits
uniform vec2 uShoulder;
uniform vec2 uPeck;   // how far a sitting bird bends down to the wood, and how near its beak is to it
uniform float uGrown;  // how far the sprouts of a plant have come out of the ground
attribute vec2 aGait;  // of one among many that walk at their own pace: how far its legs swing, and their phase
attribute vec3 aSprout; // where this one stands, and how late it comes
uniform float uDetail; // how far the leaves have left the shape that they have from afar
attribute vec4 aLight; // that shape, and when on the way this leaf changes
attribute float aGrain; // how rough the bark is here, 0 on everything else, and below 0 the kind of a leaf
attribute vec4 aLeaf;   // the place on its leaf, in its own shape and in the one from afar
varying vec2 vLeaf;
varying vec4 vBark;     // where on the plant, before anything moves, and the bark
varying vec3 vBarkSide;
varying float vLift;    // how high on a plant this is, from 0 to 1

vec2 turned(vec2 point, float angle) {
  return vec2(point.x * cos(angle) - point.y * sin(angle), point.x * sin(angle) + point.y * cos(angle));
}
/** From flight to the seat: the body rises around the chest, and the head keeps looking ahead. */
vec2 seated(vec2 point) {
  vec2 level = turned(uNeck, -uChest.w);
  vec2 from = point - uChest.xy;
  float head = smoothstep(0.35, 0.95, dot(from, level) / dot(uNeck, uNeck));
  vec2 neck = turned(uNeck, -uChest.w * (1.0 - uFold));
  return uChest.xy + mix(turned(from, uChest.w * uFold), from - level + neck, head);
}
/** Its feet stay where they are, the body sways back a little for each blow, and the head strikes the wood in front of them. */
void peck(inout vec2 point, inout vec2 facing) {
  float head = smoothstep(0.3, 0.9, dot(point - uChest.xy, uNeck) / dot(uNeck, uNeck));
  float strike = -head * uPeck.x * mix(0.6, 1.06, uPeck.y);
  point = uChest.xy + turned(point - uChest.xy, strike);
  float tip = uPeck.x * mix(0.08, 0.0, uPeck.y) * smoothstep(0.02, 0.16, point.y);
  point = turned(point, tip);
  facing = turned(facing, strike + tip);
}
${limbUniforms}${throatShader}${glanceShader}`;
/** Light falls on folded wings from another side. */
const turning = /* glsl */ `
#include <beginnormal_vertex>
if (uFold > 0.0) {
  if (abs(position.z) > uChest.z) {
    float angle = uFold * 1.5708;
    objectNormal = vec3(objectNormal.x, objectNormal.y * cos(angle), objectNormal.z + sign(position.z) * objectNormal.y * sin(angle));
  }
  objectNormal.xy = turned(objectNormal.xy, uChest.w * uFold);
}
if (uLimber > 0.0) {
  vec3 at = position;
  limber(at, objectNormal);
}
if (uGlance != vec2(0.0)) {
  vec3 at = position;
  glance(at, objectNormal, position);
}
if (uMuzzle.z > 0.0) {
  vec3 at = position;
  howl(at, objectNormal);
}
if (uPeck.x > 0.0) {
  vec2 at = position.xy;
  peck(at, objectNormal.xy);
}
`;
const bending = /* glsl */ `
#include <begin_vertex>
{
  vec3 here = position;
  vBark = vec4(position, aGrain);
  vBarkSide = normal;
  vLeaf = aLeaf.xy;
  if (uDetail < 1.0) {
    float own = smoothstep(0.0, 1.0, uDetail * 1.8 - aLight.w * 0.8);
    here = mix(aLight.xyz, position, own);
    vLeaf = mix(aLeaf.zw, aLeaf.xy, own);
    transformed = here;
  }
  vLift = uWind.y > 0.0 ? here.y / uWind.y : 0.0;
  if (uWind.y > 0.0) {
    float lift = max(0.0, here.y) / uWind.y;
    // Grass is light and follows every breath, in waves over the meadow; a tree is heavy and slow.
    float tall = smoothstep(0.4, 4.0, uWind.y);
    float pace = mix(2.1, 0.8, tall);
    float phase = uWind.z + (here.x * 0.55 + here.z * 0.35) * (1.0 - tall);
    // Wood stands still, and only the leaves around it are moved. Thin stems still bend.
    float free = 1.0 - tall * step(0.001, aGrain);
    float gust = 0.35 + sin(uTime * pace + phase) * 0.55 + sin(uTime * pace * 0.42 + phase * 1.7) * 0.4;
    transformed.xz += uWindTo * gust * uWind.x * pow(lift, 1.6) * mix(1.0, 0.4, tall) * free;
    // The leaves of a crown rise and sink one after the other, the more the further out.
    transformed.y += free * uWind.x * 0.35 * tall * smoothstep(0.42, 0.62, lift) * length(here.xz) * sin(uTime * 1.05 + uWind.z + here.x * 0.9 + here.z * 0.7);
    transformed += free * uWind.w * smoothstep(0.36, 0.55, lift) * sin(uTime * 3.6 + vec3(here.y + here.z, here.x * 1.3, here.y + here.x) * 5.0);
  }
  vec2 gait = uLegs.yz;
  #ifdef USE_INSTANCING
  gait += aGait;
  #endif
  if (gait.x > 0.0) {
    float other = here.z - here.x * uSplay.z > 0.0 ? 0.0 : 3.14159;
    if (uSplay.y > 0.0) {
      // Legs at the sides row over the ground, the front one together with the hind one across, and lift their feet on the way forward.
      float step = gait.y + other + (here.x > 0.0 ? 0.0 : 3.14159);
      float leg = smoothstep(uSplay.x, uSplay.y, abs(here.z - here.x * uSplay.z)) * smoothstep(uLegs.x, uLegs.x * 0.5, here.y) * (here.x > uSplay.w ? 1.0 : 0.0);
      transformed.x += sin(step) * leg * 0.12 * gait.x;
      transformed.y += max(0.0, cos(step)) * leg * 0.07 * gait.x;
      // The body bends a little from side to side, in a wave that runs from the head to the tip of the tail.
      transformed.z += sin(here.x * 3.0 + gait.y) * uBody.z * mix(0.45, 1.3, smoothstep(0.2, -1.0, here.x)) * gait.x;
    } else {
      float below = max(0.0, uLegs.x - here.y);
      // One foot after the other: the hind leg first, and then the front leg of the same side.
      float pair = uLegs.w > 0.5 ? here.x * 14.0 : (here.x > 0.0 ? 0.0 : 1.5708);
      float step = gait.y + pair + other;
      transformed.x += sin(step) * below * 0.45 * gait.x;
      transformed.y += max(0.0, cos(step)) * min(below * 2.0, uLegs.x) * 0.16 * gait.x;
      if (uLegs.w < 0.5) {
        // The head nods with every step.
        transformed.y += sin(gait.y * 2.0) * 0.035 * uLegs.x * smoothstep(0.2, 0.8, here.x) * smoothstep(uLegs.x * 0.8, uLegs.x * 1.4, here.y) * gait.x;
      }
    }
  }
  if (uWings.y > 0.0) {
    float reach = max(0.0, abs(here.z) - uWings.x);
    // The tip follows a little later than the shoulder.
    float beat = uWings.z;
    #ifdef USE_INSTANCING
    // No two of a swarm beat their wings together.
    beat += float(gl_InstanceID) * 2.4;
    #endif
    float angle = (sin(beat - reach * 1.1) * 0.75 + uWings.w) * uWings.y;
    transformed.z += sign(here.z) * reach * (cos(angle) - 1.0);
    transformed.y += reach * sin(angle);
  }
  if (uFold > 0.0) {
    float reach = abs(here.z) - uChest.z;
    if (reach > 0.0) {
      // The span swings backwards along the body while the feathers turn down over its side.
      float angle = uFold * 1.5708;
      float span = reach * mix(1.0, 0.66, uFold);
      float behind = (uShoulder.x - here.x) * mix(1.0, 0.55, uFold);
      vec3 folded = vec3(uShoulder.x - span * sin(angle) - behind * cos(angle), uShoulder.y - behind * sin(angle), uChest.z + span * cos(angle) + max(0.0, here.y - uShoulder.y) * 0.4 * uFold);
      float beat = transformed.y - here.y;
      transformed = vec3(folded.x, folded.y + (here.y - uShoulder.y) * cos(angle) + beat * cos(angle), sign(here.z) * folded.z);
    }
    transformed.xy = seated(transformed.xy);
  }
  if (uBody.x > 0.0) {
    float above = smoothstep(0.12, 0.4, here.y) * uBody.x;
    transformed.y += above * (0.012 * here.y * sin(uTime * 1.9 + uBody.y) + 0.028 * smoothstep(0.2, 0.7, here.x) * sin(uTime * 0.8 + uBody.y * 2.0));
    transformed.z += above * 0.05 * smoothstep(-0.3, -0.9, here.x) * sin(uTime * 2.3 + uBody.y);
  }
  if (uGrown < 1.0) {
    // Each comes up from its own root: first a thin shoot, which then opens.
    float own = clamp(uGrown * 1.8 - aSprout.z * 0.8, 0.0, 1.0);
    float left = own - 1.0;
    float open = smoothstep(0.0, 0.12, own) * mix(0.3, 1.0, smoothstep(0.25, 1.0, own));
    transformed.xz = aSprout.xy + (transformed.xz - aSprout.xy) * open;
    transformed.y *= max(0.0, 1.0 + 2.1 * left * left * left + 1.1 * left * left);
  }
  if (uLimber > 0.0) {
    vec3 unused = vec3(0.0);
    limber(transformed, unused);
  }
  if (uGlance != vec2(0.0)) {
    vec3 unused = vec3(0.0);
    glance(transformed, unused, here);
  }
  if (uMuzzle.z > 0.0) {
    vec3 unused = vec3(0.0);
    howl(transformed, unused);
  }
  if (uPeck.x > 0.0) {
    vec2 unused = vec2(0.0);
    peck(transformed.xy, unused);
  }
}
`;
/** Shadows are drawn less often than the picture, so an animal that sinks would dive into its own old shadow. Looking for shade just above it leaves only that of others. */
const shade = /* glsl */ `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
worldPosition.y += 0.5 * uLimber;
#endif
#include <shadowmap_vertex>
`;

/**
 * Light that goes into a thing and comes out somewhere else. A leaf is thin: with the light behind it, it glows in its own fresh colour,
 * and its far side is never quite dark. Fur and skin only let the light through at their edges.
 */
const throughShader = /* glsl */ `
vec3 lightThrough(vec3 color, vec3 toLight, vec3 toEye, vec3 facing, float leaves) {
  // The light is bent on its way out, so the glow follows the shape and is widest where the leaf looks away from it.
  float through = pow(max(0.0, dot(toEye, -normalize(toLight + facing * 0.45))), 2.5);
  float around = max(0.0, 0.35 - dot(facing, toLight)) * 0.3;
  float rim = pow(1.0 - abs(dot(toEye, facing)), 2.0);
  // What is lit from behind loses its blue first, and thin leaves turn golden green.
  vec3 leaf = color * mix(vec3(1.25, 1.12, 0.42), vec3(1.6, 1.25, 0.3), through) * (through * (0.75 + rim) + around) * 0.52;
  vec3 fur = color * vec3(1.35, 0.8, 0.5) * rim * max(0.0, dot(toEye, -toLight)) * 0.16;
  return mix(fur, leaf, leaves);
}
`;
const springUniforms = /* glsl */ `
uniform float uSpring;
uniform float uAwake;   // how much of an animal that has just come is still light
uniform vec2 uLeafy;    // between these heights the leaves of a plant begin
uniform vec4 uParting;  // the leaves between the camera and this place make room
varying float vLift;
varying vec4 vBark;
varying vec3 vBarkSide;
varying vec2 vLeaf;
uniform mat3 normalMatrix;
${photoShader("bark")}
${leafShader}
${throughShader}
`;
/** In spring whatever was yellow, red or brown is fresh green; bark and needles stay as they are. */
const springPaint = /* glsl */ `
if (uSpring > 0.0) {
  float warm = smoothstep(-0.02, 0.05, diffuseColor.r - diffuseColor.g * 0.72);
  float light = dot(diffuseColor.rgb, vec3(0.32, 0.5, 0.18));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 1.2, 0.2) * light, uSpring * 0.85 * warm * smoothstep(uLeafy.x, uLeafy.y, vLift));
}
`;
/** Only a little snow sticks to a trunk; on its spreading roots it would lie in stripes. */
const treeSnow = snowPaint.replace("* uSnow", "* uSnow * (uLeafy.x > 0.0 && uLeafy.x < 1.0 ? mix(0.15, 1.0, smoothstep(uLeafy.x - 0.12, uLeafy.x, vLift)) : 1.0)");
const glowing = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  float leaves = smoothstep(uLeafy.x, uLeafy.y, vLift);
  // Wood is too thick for any light.
  if (leaves > 0.0 || uLeafy.x > 1.0) {
    vec3 toEye = normalize(vViewPosition);
    outgoingLight += directionalLights[0].color * lightThrough(diffuseColor.rgb, directionalLights[0].direction, toEye, normal, leaves);
    #if NUM_SPOT_LIGHTS > 0
    vec3 toBeam = normalize(spotLights[0].position + vViewPosition);
    outgoingLight += spotLights[0].color * smoothstep(spotLights[0].coneCos, spotLights[0].penumbraCos, dot(toBeam, spotLights[0].direction)) * lightThrough(diffuseColor.rgb, toBeam, toEye, normal, leaves);
    #endif
  }
}
#endif
if (uAwake > 0.0) {
  // Its shape stays readable: the edges are the brightest, and the colours come back from the middle.
  float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6);
  float lit = smoothstep(0.0, 1.0, uAwake * 1.5 - 0.5 + edge * 0.5 * uAwake);
  outgoingLight = mix(outgoingLight, vec3(4.4, 2.35, 0.62) * (0.55 + 0.3 * normal.y + edge * 1.5), lit) + vec3(2.4, 1.3, 0.4) * edge * uAwake * 0.8;
}
gl_FragColor = vec4(outgoingLight, diffuseColor.a);
`;
/** Real bark, wherever the model says that it is wood, and the veins of its leaves. */
const barkPaint = /* glsl */ `
#include <normal_fragment_maps>
if (uParting.w > 0.0 && vBark.w <= 0.0 && vLift > uLeafy.x) {
  vec3 seen = -vViewPosition;
  float share = dot(seen, uParting.xyz) / dot(uParting.xyz, uParting.xyz);
  float room = uParting.w * mix(0.55, 1.0, share);
  // Its edge is loose, so it does not look like a hole that was cut.
  float loose = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (share < 0.96 && length(seen - uParting.xyz * share) < room * mix(0.75, 1.0, loose)) discard;
}
{
  vec3 at = vBark.xyz * 0.55;
  vec3 right = dFdx(at);
  vec3 up = dFdy(at);
  float wooden = vBark.w * uPhotos;
  if (wooden > 0.0) {
    Wrapped bark = wrapped(u_bark, u_barkRelief, at, right, up, normalize(vBarkSide));
    diffuseColor.rgb *= mix(vec3(1.0), bark.tint * mix(0.35, 1.15, bark.shade), wooden);
    normal = normalize(normal + normalMatrix * bark.slope * wooden * 1.1);
  } else if (wooden < 0.0) {
    paintLeaf(diffuseColor.rgb, normal, vLeaf, floor(0.5 - vBark.w), -vViewPosition, uPhotos);
    // Leaves have a thin layer of wax.
    roughnessFactor = mix(roughnessFactor, 0.62, uPhotos);
  }
}
`;
/** Trees have a trunk below their leaves, grass has none, and nothing else changes. */
const leafy = { tree: [0.36, 0.5], grass: [-2, -1], none: [8, 9] };

/** The measurements of a bird as they are in its finished model. */
function seatOf({ scale, rump, chest, head }: BirdBody) {
  return {
    chest: [chest[0] * scale, (chest[1] - GROUND) * scale, Math.max(chest[2] * 0.9, head[2] * 1.15) * scale, Math.atan2(chest[1] - rump[1], chest[0] - rump[0]) * LEVELLING],
    neck: [(head[0] - chest[0]) * scale, (head[1] - chest[1]) * scale],
    shoulder: [(chest[0] + SHOULDER.forward) * scale, (chest[1] + chest[2] * SHOULDER.up - GROUND) * scale]
  };
}

/** The materials of one thing in the forest, for the picture and for its shadow. */
export type MovingMaterial = {
  picture: MeshStandardMaterial;
  shadow: MeshDepthMaterial;
  /** `smooth` is false for the simple shapes, which show their facets. */
  dress(smooth: boolean): void;
  /** `spread` is true for a bird whose model has open wings. */
  pose(pose: Pose, spread?: boolean): void;
  /** From 0, where the leaves of a detailed tree look like those of the light one, to 1. */
  detail(share: number): void;
  /** From 0, where nothing has come out of the ground yet, to 1. */
  grow(share: number): void;
  /** How much of it is light, from 1 for an animal that is called to life to 0. */
  awake(share: number): void;
  /** The model is turned by this much, and the wind is not. */
  turn(angle: number): void;
  dispose(): void;
};

const WIND = [1, 0.45];
const bare = { snow: { value: 0 }, spring: { value: 0 } };

/** `height` is that of the plant; `phase` makes neighbours move one after the other. Snow lies on plants, never on animals. */
export function createMovingMaterial(motion: Motion, height: number, phase: number, { snow, spring }: { snow: Snow; spring: Snow } = bare, species?: SpeciesId, leaves: keyof typeof leafy = "none"): MovingMaterial {
  const body = species && species in birdBodies ? seatOf(birdBodies[species as keyof typeof birdBodies]) : null;
  const sway = motion.kind === "sway" ? motion.amount : 0;
  const winged = motion.kind === "perch" || motion.kind === "hover" ? motion : null;
  const walking = motion.kind === "walk" ? motion : null;
  const joints = species && jointsOf[species];
  const throat = species && throatOf[species];
  const splay = walking?.legs.splay;
  const gaze = species && gazeOf[species];
  /** Whoever has joints turns its head with them. */
  const nape = joints ? null : gaze?.neck && gaze.head ? [...gaze.neck, ...gaze.head] : gaze && body ? [body.chest[0], body.chest[1], body.chest[0] + body.neck[0], body.chest[1] + body.neck[1]] : null;
  const uniforms = {
    uLimber: { value: joints ? 1 : 0 },
    uGait: { value: [0, 0, 0, 0] },
    uMien: { value: [0, 0, 0, 0] },
    uSpine: { value: joints ? [...joints.back, ...joints.shoulder] : [0, 0, 0, 0] },
    uSkull: { value: joints ? [...joints.head, ...joints.hip] : [0, 0, 0, 0] },
    uEars: { value: joints ? joints.ears.flat() : [0, 0, 0, 0] },
    uFeet: { value: joints ? [...joints.hindFoot, ...joints.frontFoot] : [0, 0, 0, 0] },
    uSplit: { value: joints?.split ?? 0 },
    uSac: { value: joints?.sac ? [...joints.sac, 0] : [0, 0, 0, 0] },
    uThroat: { value: throat ? [...throat.neck, ...throat.head] : [0, 0, 0, 0] },
    uNape: { value: nape ?? [0, 0, 0, 1] },
    uGlance: { value: [0, 0] },
    uMuzzle: { value: throat ? [...throat.muzzle, 0] : [0, 0, 0] },
    uSplay: { value: splay ? [splay.from, splay.to, splay.lean, splay.tail] : [0, 0, 0, 0] },
    uTime: clock,
    uParting: parting,
    uWind: { value: [sway, sway > 0 ? height : 0, phase, Math.min(0.016, sway * 0.15)] },
    uWindTo: { value: [...WIND] },
    uLegs: { value: [walking?.legs.hip ?? 0, 0, 0, walking?.legs.many ? 1 : 0] },
    uWings: { value: [winged?.hinge ?? 0, 0, 0, winged?.flutter ? 0.4 : 0.12] },
    uSnow: motion.kind === "sway" ? snow : { value: 0 },
    uSpring: spring,
    uLeafy: { value: leafy[leaves] },
    uBody: { value: [motion.kind === "sway" || motion.kind === "hover" ? 0 : joints ? 0.4 : 1, phase, walking?.wriggle ?? 0] },
    uFold: { value: 0 },
    uPeck: { value: [0, 0] },
    uGrown: { value: 1 },
    uAwake: { value: 0 },
    uDetail: { value: 1 },
    uChest: { value: body?.chest ?? [0, 0, 1, 0] },
    uNeck: { value: body?.neck ?? [0, 1] },
    uShoulder: { value: body?.shoulder ?? [0, 0] }
  };
  const bend = <T extends Material>(material: T): T => {
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms, photosOf("bark"));
      shader.vertexShader = declarations + shader.vertexShader.replace("#include <beginnormal_vertex>", turning).replace("#include <begin_vertex>", bending).replace("#include <shadowmap_vertex>", shade);
      // The shadow has no colour, so there is nothing to replace.
      // Without its opacity being fixed to 1, a model can fade at any time without another shader.
      shader.fragmentShader = snowUniforms + springUniforms + shader.fragmentShader.replace("#include <normal_fragment_maps>", treeSnow.replace("#include <normal_fragment_maps>", barkPaint) + springPaint).replace("#include <opaque_fragment>", glowing);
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
    pose({ stride, strideAt, flap, flapAt, fold, limbs }, spread = false) {
      uniforms.uGait.value = [limbs.press, limbs.stretch, limbs.hind, limbs.front];
      uniforms.uMien.value = [limbs.nod, limbs.look, limbs.ears, limbs.rear];
      uniforms.uGlance.value = nape && !spread ? [limbs.look, limbs.nod] : [0, 0];
      uniforms.uSac.value[3] = limbs.croak;
      uniforms.uMuzzle.value[2] = throat ? limbs.howl : 0;
      uniforms.uFold.value = body && spread ? fold : 0;
      uniforms.uPeck.value = body && !spread ? [limbs.lean, limbs.knock] : [0, 0];
      // Large numbers lose their precision on phones, so only the angle within one turn is passed on.
      uniforms.uLegs.value[1] = stride;
      uniforms.uLegs.value[2] = strideAt % (Math.PI * 2);
      uniforms.uWings.value[1] = flap;
      uniforms.uWings.value[2] = flapAt % (Math.PI * 2);
    },
    detail(share) {
      uniforms.uDetail.value = share;
    },
    grow(share) {
      uniforms.uGrown.value = share;
    },
    awake(share) {
      uniforms.uAwake.value = share;
    },
    turn(angle) {
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      uniforms.uWindTo.value[0] = WIND[0] * cos - WIND[1] * sin;
      uniforms.uWindTo.value[1] = WIND[0] * sin + WIND[1] * cos;
    },
    dispose() {
      picture.dispose();
      shadow.dispose();
    }
  };
}
