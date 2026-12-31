import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, type Object3D } from "three";

import type { TreeSpecies } from "../../../../game/engine/cards";
import type { PlacedTree } from "../../../../game/engine/forest-layout";
import { hash } from "./hash";
import { leafColors } from "./leaf-colors";
import { leafShader } from "./leaf-texture";
import { clock } from "./moving-material";
import { photosOf } from "./photos";
import { snowOn, type Snow } from "./snow";

/** What a tree lets fall in autumn: `from` is the height of its lowest leaves, `reach` how far its crown goes. */
type Fall = { colors: [string, string, string]; kind: "leaf" | "needle"; from: number; reach: number; cone?: string };

const leavesOf = (tree: keyof typeof leafColors): Fall["colors"] => [leafColors[tree].dark, leafColors[tree].light, leafColors[tree].accent];

const falls: Record<TreeSpecies, Fall> = {
  linden: { colors: leavesOf("linden"), kind: "leaf", from: 3.1, reach: 1.25 },
  oak: { colors: leavesOf("oak"), kind: "leaf", from: 3, reach: 1.7 },
  beech: { colors: leavesOf("beech"), kind: "leaf", from: 3.1, reach: 1.4 },
  sycamore: { colors: leavesOf("sycamore"), kind: "leaf", from: 3, reach: 1.4 },
  "horse-chestnut": { colors: leavesOf("horse-chestnut"), kind: "leaf", from: 2.9, reach: 1.6 },
  birch: { colors: leavesOf("birch"), kind: "leaf", from: 2.9, reach: 1.2 },
  "silver-fir": { colors: ["#8a7650", "#6fa39a", "#a08a5c"], kind: "needle", from: 2.7, reach: 1.4, cone: "#7c6a4e" },
  "douglas-fir": { colors: ["#8a6238", "#38705f", "#a87a48"], kind: "needle", from: 2.9, reach: 1.4, cone: "#a06a3c" }
};

/** What lies in the pile of one tree, and what is still falling now and then. */
const LEAVES = { lying: 170, falling: 9 };
const NEEDLES = { lying: 240, falling: 12 };
const CONES = { lying: 7, falling: 1 };
/** In winter small loads of snow slip off the crown instead, and come down as grains. How far they spread, the seconds between two of the same place, and how fast one sinks. */
const SNOW = { loads: 8, grains: 28, wide: 0.2, round: [7, 15], sinks: [1.5, 2.7] };
/** Seconds between two falls of the same leaf, and for the fall itself. */
const [ROUND, FALL] = [[17, 34], 5.2];
/** Seconds for which a leaf stays in the crown before it lets go. */
const HANG = 1.1;
/** The pile of a new tree falls from its crown leaf by leaf: when the first one comes, and how long it takes, in seconds. */
const PILE = { first: 1.6, grows: 24 };
/** Leaves that a new tree throws up as it shoots out of the ground. The air slows them down by `drag`; `rests` is how long they lie, in seconds. */
const THROW = { drag: 2.2, leaves: 110, needles: 150, sapling: 22, rests: [3, 12] };
/** A new tree is an old one after so many seconds. */
const SETTLED = 60;
/** For trees that were there before, and for one whose model is still on its way. */
const [LONG_AGO, NOT_YET] = [-1, -2];
/** A sapling keeps its species a secret. */
const SAPLING_GREENS = ["#6f9a3a", "#93bd50", "#b5d06a"];
/** Seconds after which the clock of the world starts again. */
const CLOCK = 10_000;

/** One thing that lies or falls. All of its movement happens on the graphics card. */
export type Piece = {
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  /** The height it falls from, and the seconds between two falls; 0 when it falls only once. */
  from: number;
  round: number;
  phase: number;
  sway: number;
  rank: number;
  turn: number;
  tilt: number;
  color: string;
  /** Thrown up from its place: how far it gets, and when it lands. */
  thrown?: { x: number; y: number; z: number; lands: number };
};

/** Where a thrown leaf is after `time` seconds, as the graphics card has it. */
export function thrownAt({ x, y, z, from, thrown }: Piece, time: number): [x: number, y: number, z: number] {
  const passed = Math.min(time, thrown?.lands ?? 0);
  const burst = 1 - Math.exp(-THROW.drag * passed);
  const { x: outX, y: up, z: outZ } = thrown ?? { x: 0, y: 0, z: 0 };
  return [x + outX * burst, y + up * burst - from * (passed - burst / THROW.drag), z + outZ * burst];
}

/** The leaves that fly up and to all sides when a tree appears. Here `from` is how fast one sinks, `round` how long it lies and `phase` when it leaves. */
export function throwOf({ id, face, position: [x, , z] }: PlacedTree): Piece[] {
  const fall = face && falls[face.species as TreeSpecies];
  const seed = [...id].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 997, 11) + z;
  const isNeedle = fall?.kind === "needle";
  const [middle, wide, strength] = fall ? [fall.from + 0.9, fall.reach * 0.6, 1] : [0.9, 0.2, 0.4];
  return Array.from({ length: !fall ? THROW.sapling : isNeedle ? THROW.needles : THROW.leaves }, (_, index) => {
    const [a, b, c, d, e] = [1, 2, 3, 4, 5].map((salt) => hash(seed + salt * 17, index * 1.3 + salt));
    const angle = a * Math.PI * 2;
    // Some go almost straight up and others far to the side.
    const out = (0.6 + b * 3) * strength;
    const piece: Piece = {
      x: x + Math.cos(angle) * wide * c,
      // A fir throws its sprigs from all along the stem.
      y: middle + (isNeedle ? d * 2.6 : (d - 0.5) * 1.2 * strength),
      z: z + Math.sin(angle) * wide * c,
      width: fall ? (isNeedle ? 0.07 : 0.17 + e * 0.07) : 0.09,
      length: fall ? (isNeedle ? 0.3 : 0.22 + e * 0.09) : 0.13,
      from: 0.95 + e * 0.6,
      round: THROW.rests[0] + c * (THROW.rests[1] - THROW.rests[0]),
      phase: 0.35 + d * 0.35,
      sway: isNeedle ? 0.08 : 0.22,
      rank: 0,
      turn: e * Math.PI * 2,
      tilt: (c - 0.5) * 0.6,
      color: (fall?.colors ?? SAPLING_GREENS)[Math.floor(d * 2.999)]
    };
    const thrown = { x: Math.cos(angle) * out, y: (1.2 + (1 - b) * 2 + c * 1.3) * (fall ? 1 : 0.75), z: Math.sin(angle) * out, lands: 30 };
    // The way down is steady, so halving the time finds where it ends.
    let [early, late] = [0.5, 30];
    for (let step = 0; step < 20; step += 1) {
      const half = (early + late) / 2;
      [early, late] = thrownAt({ ...piece, thrown }, half)[1] > 0.03 ? [half, late] : [early, half];
    }
    return { ...piece, thrown: { ...thrown, lands: late } };
  });
}

/** Everything that lies and falls below one tree; the same for every player. `kind` tells leaves from cones. */
export function piecesOf({ id, face, position: [x, , z] }: PlacedTree, kind: "leaves" | "cones"): Piece[] {
  const fall = face && falls[face.species as TreeSpecies];
  if (!fall || (kind === "cones" && !fall.cone)) {
    return [];
  }
  const seed = [...id].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 997, 7) + x;
  const amount = kind === "cones" ? CONES : fall.kind === "needle" ? NEEDLES : LEAVES;
  return Array.from({ length: amount.lying + amount.falling }, (_, index) => {
    const [a, b, c, d, e] = [1, 2, 3, 4, 5].map((salt) => hash(seed + salt * 13, index + salt));
    const falling = index >= amount.lying;
    const angle = a * Math.PI * 2;
    // Most of it lies near the trunk, where it forms a heap.
    const away = falling ? 0.5 + b * (fall.reach - 0.3) : 0.3 + b ** 1.7 * (fall.reach + 0.35);
    const heap = kind === "cones" ? 0.03 : 0.012 + 0.17 * Math.max(0, 1 - away / 1.15) * c;
    const [width, length] = kind === "cones" ? [0.045, 0.075] : fall.kind === "needle" ? [0.014, 0.15 + c * 0.05] : [0.14 + d * 0.06, 0.19 + d * 0.07];
    return {
      x: x + Math.cos(angle) * away,
      y: heap,
      z: z + Math.sin(angle) * away,
      width,
      length,
      from: fall.from + 0.3 + c * 0.9,
      round: falling ? ROUND[0] + d * (ROUND[1] - ROUND[0]) : 0,
      // At the first moment everything lies, and the falls begin one after the other.
      phase: 0.35 + e * 0.62,
      sway: kind === "cones" ? 0 : fall.kind === "needle" ? 0.12 : 0.42,
      rank: falling ? (index - amount.lying) / amount.falling : e,
      turn: d * Math.PI * 2,
      tilt: (c - 0.5) * 0.7,
      color: kind === "cones" ? fall.cone! : fall.colors[Math.floor(e * 2.999)]
    };
  });
}

/** The grains of snow that slip off one tree. Here `phase` belongs to the whole load, `sway` is how far a grain drifts, and `tilt` how fast it sinks. */
export function snowOf({ id, face, position: [x, , z] }: PlacedTree): Piece[] {
  const fall = face && falls[face.species as TreeSpecies];
  if (!fall) {
    return [];
  }
  const seed = [...id].reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) % 997, 3) + x;
  return Array.from({ length: SNOW.loads * SNOW.grains }, (_, index) => {
    const load = Math.floor(index / SNOW.grains);
    const [side, out, high, pace, first] = [1, 2, 3, 4, 5].map((salt) => hash(seed + salt * 19, load * 1.7 + salt));
    const [a, b, c, d] = [1, 2, 3, 4].map((salt) => hash(seed + salt * 23, index * 1.1 + salt));
    const [around, apart] = [((load + side * 0.7) / SNOW.loads) * Math.PI * 2, Math.sqrt(a) * SNOW.wide];
    // It slips off the outer twigs, where it can be seen.
    const away = fall.reach * (0.68 + out * 0.34);
    const size = 0.009 + c ** 2 * 0.024;
    return {
      x: x + Math.cos(around) * away + Math.cos(b * Math.PI * 2) * apart,
      y: 0.02,
      z: z + Math.sin(around) * away + Math.sin(b * Math.PI * 2) * apart,
      width: size,
      length: size,
      from: fall.from + 0.1 + high * 0.8 + (d - 0.5) * 0.14,
      round: SNOW.round[0] + pace * (SNOW.round[1] - SNOW.round[0]),
      phase: 0.45 + first * 0.5,
      sway: 0.1 + b * 0.22,
      // Light snow only loses a few loads.
      rank: load / SNOW.loads,
      turn: b * Math.PI * 2,
      tilt: SNOW.sinks[0] + (c * 0.65 + d * 0.35) * (SNOW.sinks[1] - SNOW.sinks[0]),
      color: "#ffffff"
    };
  });
}

/** Two halves that are folded a little along the middle. Both sides are lit from above. */
function leafShape(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, -0.5, 0.5, 0.1, -0.05, 0, 0, 0.5, -0.5, 0.1, -0.05], 3));
  geometry.setAttribute("normal", new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setIndex([0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]);
  return geometry;
}

const head = /* glsl */ `
uniform float uTime, uLitter, uShown;
attribute vec4 aPlace;  // where it lies, and how far its way down swings
attribute vec4 aFall;   // height it falls from, seconds per round, phase, how late it goes when winter comes
attribute vec4 aShape;  // width, length, turn, tilt
attribute vec4 aThrow;  // for a thrown leaf: how far it gets, and after how many seconds it lands
varying vec3 vLeaf;     // the place on the leaf, and 1 on everything but cones
attribute float aSince; // when its tree came up; -1 long ago, -2 not yet
`;
const falling = /* glsl */ `
#include <begin_vertex>
vLeaf = vec3(position.x, position.z + 0.5, step(0.01, aPlace.w));
{
  // A tree may be about to come up, so a little less than nothing is no full turn of the clock.
  float age = aSince < -1.5 ? -1.0 : aSince < 0.0 ? 1000.0 : mod(uTime - aSince + 5.0, ${CLOCK.toFixed(1)}) - 5.0;
  float shown = smoothstep(aFall.w * 0.8, aFall.w * 0.8 + 0.2, uShown);
  // How much of its way is left, and seconds in which it still tumbles.
  float left = 0.0;
  float tumble = 0.0;
  vec3 at = aPlace.xyz;
  if (aThrow.w > 0.0) {
    float since = age - aFall.z;
    float time = clamp(since, 0.0, aThrow.w);
    float burst = 1.0 - exp(-${THROW.drag.toFixed(1)} * time);
    left = 1.0 - time / aThrow.w;
    tumble = aThrow.w - time;
    at += aThrow.xyz * burst;
    at.y -= aFall.x * (time - burst / ${THROW.drag.toFixed(1)});
    at.xz += vec2(sin(tumble * 2.9 + aShape.z), cos(tumble * 2.3 + aShape.z)) * aPlace.w * min(1.0, time) * min(1.0, tumble);
    shown *= smoothstep(0.0, 0.12, since) * (1.0 - smoothstep(aThrow.w + aFall.y, aThrow.w + aFall.y + 3.0, since));
  } else {
    shown *= smoothstep(aFall.w, aFall.w + 0.12, uLitter * 1.13);
    float since;
    if (aFall.y > 0.0) {
      since = fract(uTime / aFall.y + aFall.z) * aFall.y;
      // Those of a new tree wait for their next round, and it sinks into the grass before each one.
      shown *= step(${PILE.first.toFixed(1)}, age - since) * (1.0 - smoothstep(aFall.y - 3.5, aFall.y - 0.2, since));
    } else {
      since = age - ${PILE.first.toFixed(1)} - pow(aFall.w, 1.5) * ${PILE.grows.toFixed(1)};
    }
    // It turns up among the leaves of the crown, hangs there for a moment and lets go slowly.
    shown *= smoothstep(0.0, ${HANG.toFixed(1)}, since);
    float way = clamp((since - ${HANG.toFixed(1)}) / ${FALL.toFixed(1)}, 0.0, 1.0);
    left = 1.0 - way;
    tumble = left * ${FALL.toFixed(1)};
    // Leaves swing down, cones simply drop.
    float down = aPlace.w > 0.0 ? way * way * (1.8 - 0.8 * way) : min(1.0, way * way * 9.0);
    at.xz += vec2(sin(left * 13.0 + aShape.z), cos(left * 11.0 + aShape.z)) * aPlace.w * sin(left * 3.14159);
    at.y += (aFall.x - at.y) * (1.0 - down);
  }
  float spin = aShape.z + tumble * 1.4 * step(0.01, aPlace.w);
  float tilt = aShape.w + sin(tumble * 3.7 + aShape.z) * 1.1 * min(1.0, tumble);
  transformed *= vec3(aShape.x, aShape.x, aShape.y) * shown;
  transformed.yz = vec2(transformed.y * cos(tilt) - transformed.z * sin(tilt), transformed.y * sin(tilt) + transformed.z * cos(tilt));
  transformed.xz = vec2(transformed.x * cos(spin) - transformed.z * sin(spin), transformed.x * sin(spin) + transformed.z * cos(spin));
  transformed += at;
}
`;

/** A grain is lit like a ball, so its corners do not show. */
function grainShape(): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0);
  geometry.setAttribute("normal", geometry.getAttribute("position").clone());
  return geometry;
}

const slipping = /* glsl */ `
#include <begin_vertex>
{
  float age = aSince < -1.5 ? -1.0 : aSince < 0.0 ? 1000.0 : mod(uTime - aSince + 5.0, ${CLOCK.toFixed(1)}) - 5.0;
  float since = fract(uTime / aFall.y + aFall.z) * aFall.y;
  // The fine ones trail behind the load, because the air holds them back.
  float time = max(0.0, since - (1.0 - smoothstep(0.009, 0.03, aShape.x)) * 0.25);
  float height = aFall.x - aShape.w * (time - (1.0 - exp(-3.0 * time)) / 3.0);
  float shown = smoothstep(0.0, 0.18, time) * smoothstep(-0.05, 0.05, height) * step(aFall.w, uSlips - 0.01);
  shown *= step(4.0, age - since) * smoothstep(aFall.w * 0.8, aFall.w * 0.8 + 0.2, uShown);
  transformed *= aShape.x * shown;
  float spread = 1.0 - exp(-1.2 * time);
  transformed += vec3(aPlace.x + cos(aShape.z) * aPlace.w * spread + 0.16 * spread, max(aPlace.y, height), aPlace.z + sin(aShape.z) * aPlace.w * spread + 0.07 * spread);
}
`;

const veined = /* glsl */ `
#include <normal_fragment_maps>
if (vLeaf.z > 0.5) {
  paintLeaf(diffuseColor.rgb, normal, vLeaf.xy, 1.0, -vViewPosition, uPhotos);
}
`;

/** The leaves, needles and cones on one island, and the snow that slips off its trees, in three draw calls. `amount` is 1 in autumn and 0 once snow lies on everything. */
export function createLitter(parent: Object3D, snow: Snow, amount: Snow, still: boolean) {
  const present = { value: 1 };
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, photosOf(), { uTime: clock, uLitter: amount, uShown: present });
    shader.vertexShader = head + shader.vertexShader.replace("#include <begin_vertex>", falling);
    shader.fragmentShader = `uniform float uPhotos;\nvarying vec3 vLeaf;\n${leafShader}\n${shader.fragmentShader.replace("#include <normal_fragment_maps>", veined)}`;
  };
  snowOn(material, snow, "litter");
  // A little light of its own, because snow is never quite dark in the shade of a tree.
  const powder = new MeshStandardMaterial({ roughness: 1, emissive: "#c3d0de", emissiveIntensity: 0.5 });
  powder.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock, uSlips: snow, uShown: present });
    shader.vertexShader = `uniform float uSlips;\n${head}${shader.vertexShader.replace("#include <begin_vertex>", slipping)}`;
  };
  powder.customProgramCacheKey = () => "powder";
  const kinds = [
    { kind: "leaves" as const, shape: leafShape(), material },
    { kind: "cones" as const, shape: new IcosahedronGeometry(1, 0), material },
    { kind: "snow" as const, shape: grainShape(), material: powder }
  ];
  /** When each tree came up, in seconds. */
  const since = new Map<string, number>();
  /** Which tree each piece of a mesh belongs to. */
  const owners = new Map<InstancedMesh, string[]>();
  let meshes: InstancedMesh[] = [];
  /** Null before the first `show`: an island without a tree has been shown, too. */
  let shownTrees: string | null = null;
  let isFirst = true;
  let tended = true;

  function clear() {
    meshes.forEach((mesh) => {
      parent.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    });
    meshes = [];
    owners.clear();
  }
  const isNew = (id: string) => since.get(id) !== LONG_AGO;

  function writeSince() {
    for (const [mesh, ids] of owners) {
      const attribute = mesh.geometry.getAttribute("aSince");
      ids.forEach((id, index) => attribute.setX(index, since.get(id)!));
      attribute.needsUpdate = true;
    }
  }
  return {
    /** The first piles are simply there, and with `calm` all are; a new tree waits for its `start`. */
    show(trees: PlacedTree[], calm: boolean) {
      const names = trees.map(({ id, face }) => `${id}:${face?.species}`).join();
      if (names === shownTrees) {
        return;
      }
      shownTrees = names;
      for (const { id } of trees) {
        if (!since.has(id)) {
          since.set(id, calm || still || isFirst ? LONG_AGO : NOT_YET);
        }
      }
      isFirst = false;
      clear();
      meshes = kinds.flatMap(({ kind, shape, material: dress }) => {
        const pieces = trees.flatMap((tree) => [...(kind === "snow" ? snowOf(tree) : piecesOf(tree, kind)), ...(kind === "leaves" && isNew(tree.id) ? throwOf(tree) : [])].map((piece) => ({ ...piece, tree: tree.id })));
        if (pieces.length === 0) {
          return [];
        }
        const geometry = shape.clone();
        const attribute = (name: string, size: number, valuesOf: (piece: (typeof pieces)[number]) => number[]) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(pieces.flatMap(valuesOf)), size));
        attribute("aPlace", 4, ({ x, y, z, sway }) => [x, y, z, sway]);
        attribute("aFall", 4, ({ from, round, phase, rank }) => [from, round, phase, rank]);
        attribute("aShape", 4, ({ width, length, turn, tilt }) => [width, length, turn, tilt]);
        attribute("aThrow", 4, ({ thrown }) => (thrown ? [thrown.x, thrown.y, thrown.z, thrown.lands] : [0, 0, 0, 0]));
        attribute("aSince", 1, ({ tree }) => [since.get(tree)!]);
        const mesh = new InstancedMesh(geometry, dress, pieces.length);
        mesh.instanceMatrix.array.fill(0);
        const color = new Color();
        pieces.forEach((piece, index) => {
          for (const diagonal of [0, 5, 10, 15]) {
            mesh.instanceMatrix.array[index * 16 + diagonal] = 1;
          }
          mesh.setColorAt(index, color.set(piece.color));
        });
        mesh.name = kind;
        mesh.receiveShadow = true;
        // The places are only known to the graphics card.
        mesh.frustumCulled = false;
        owners.set(mesh, pieces.map(({ tree }) => tree));
        parent.add(mesh);
        return [mesh];
      });
      this.tend(tended);
    },
    /** A new tree comes up in so many seconds; its leaves go along. */
    start(id: string, delay: number) {
      if (since.get(id) === NOT_YET) {
        since.set(id, (clock.value + delay + CLOCK) % CLOCK);
        writeSince();
      }
    },
    /** From afar nobody would see it. */
    tend(isTended: boolean) {
      tended = isTended;
      const grown = [...since].filter(([, at]) => at >= 0 && (clock.value - at + CLOCK) % CLOCK > SETTLED && (clock.value - at + CLOCK) % CLOCK < CLOCK - 5);
      if (grown.length > 0) {
        grown.forEach(([id]) => since.set(id, LONG_AGO));
        writeSince();
      }
      // A tree throws its leaves in winter, too.
      const isThrowing = [...since.values()].some((at) => at >= 0);
      meshes.forEach((mesh) => (mesh.visible = tended && (mesh.name === "snow" ? snow.value > 0 && !still : amount.value > 0 || isThrowing)));
    },
    /** Leaves go along with the tree that they belong to, from 1 to 0. */
    fade(share: number) {
      present.value = share;
    },
    dispose() {
      clear();
      kinds.forEach(({ shape }) => shape.dispose());
      material.dispose();
      powder.dispose();
    }
  };
}
