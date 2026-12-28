import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, type Object3D } from "three";

import type { TreeSpecies } from "../../../../game/engine/cards";
import type { PlacedTree } from "../../../../game/engine/forest-layout";
import { hash } from "./hash";
import { leafColors } from "./leaf-colors";
import { clock } from "./moving-material";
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
/** Seconds between two falls of the same leaf, and for the fall itself. */
const [ROUND, FALL] = [[17, 34], 5.2];
/** Seconds until the pile of a new tree is complete. */
const PILE_GROWS = 26;
/** Seconds after which the clock of the world starts again. */
const CLOCK = 10_000;

/** One thing that lies or falls. All of its movement happens on the graphics card. */
export type Piece = { x: number; y: number; z: number; width: number; length: number; from: number; round: number; phase: number; sway: number; rank: number; turn: number; tilt: number; color: string };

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
      from: falling ? fall.from + c * 1.1 : 0,
      round: ROUND[0] + d * (ROUND[1] - ROUND[0]),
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
attribute float aSince; // when its tree was planted
`;
const falling = /* glsl */ `
#include <begin_vertex>
{
  float share = 1.0;
  float shown = smoothstep(aFall.w, aFall.w + 0.12, uLitter * 1.13);
  shown *= smoothstep(0.0, 1.5, mod(uTime - aSince, ${CLOCK.toFixed(1)}) - 3.0 - aFall.w * ${PILE_GROWS.toFixed(1)});
  shown *= smoothstep(aFall.w * 0.8, aFall.w * 0.8 + 0.2, uShown);
  if (aFall.x > 0.0) {
    float at = fract(uTime / aFall.y + aFall.z);
    share = min(1.0, at * aFall.y / ${FALL.toFixed(1)});
    // It appears in the crown and is gone again before its next round.
    shown *= smoothstep(0.0, 0.02, at) * (1.0 - smoothstep(0.95, 1.0, at));
  }
  float left = 1.0 - share;
  float spin = aShape.z + left * 7.0 * step(0.01, aPlace.w);
  float tilt = aShape.w + sin(left * 19.0 + aShape.z) * 0.9 * left;
  transformed *= vec3(aShape.x, aShape.x, aShape.y) * shown;
  transformed.yz = vec2(transformed.y * cos(tilt) - transformed.z * sin(tilt), transformed.y * sin(tilt) + transformed.z * cos(tilt));
  transformed.xz = vec2(transformed.x * cos(spin) - transformed.z * sin(spin), transformed.x * sin(spin) + transformed.z * cos(spin));
  // Leaves swing down, cones simply drop.
  float down = aPlace.w > 0.0 ? left : 1.0 - share * share;
  transformed += aPlace.xyz + vec3(sin(left * 13.0 + aShape.z), 0.0, cos(left * 11.0 + aShape.z)) * aPlace.w * sin(left * 3.14159);
  transformed.y += aFall.x * down;
}
`;

/** The leaves, needles and cones on one island, in two draw calls. `amount` is 1 in autumn and 0 once snow lies on everything. */
export function createLitter(parent: Object3D, snow: Snow, amount: Snow, still: boolean) {
  const present = { value: 1 };
  const material = new MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock, uLitter: amount, uShown: present });
    shader.vertexShader = head + shader.vertexShader.replace("#include <begin_vertex>", falling);
  };
  snowOn(material, snow, "litter");
  const cone = new IcosahedronGeometry(1, 0);
  const kinds = [
    { kind: "leaves" as const, shape: leafShape() },
    { kind: "cones" as const, shape: cone }
  ];
  const since = new Map<string, number>();
  let meshes: InstancedMesh[] = [];
  let shownTrees = "";
  let isFirst = true;
  let tended = true;

  function clear() {
    meshes.forEach((mesh) => {
      parent.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    });
    meshes = [];
  }
  return {
    /** The first piles are simply there, and with `calm` all are; otherwise that of a new tree grows. */
    show(trees: PlacedTree[], calm: boolean) {
      const names = trees.map(({ id, face }) => `${id}:${face?.species}`).join();
      if (names === shownTrees) {
        return;
      }
      shownTrees = names;
      for (const { id } of trees) {
        if (!since.has(id)) {
          since.set(id, calm || still || isFirst ? clock.value - CLOCK / 2 : clock.value);
        }
      }
      isFirst = false;
      clear();
      meshes = kinds.flatMap(({ kind, shape }) => {
        const pieces = trees.flatMap((tree) => piecesOf(tree, kind).map((piece) => ({ ...piece, since: since.get(tree.id)! })));
        if (pieces.length === 0) {
          return [];
        }
        const geometry = shape.clone();
        const attribute = (name: string, size: number, valuesOf: (piece: (typeof pieces)[number]) => number[]) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(pieces.flatMap(valuesOf)), size));
        attribute("aPlace", 4, ({ x, y, z, sway }) => [x, y, z, sway]);
        attribute("aFall", 4, ({ from, round, phase, rank }) => [from, round, phase, rank]);
        attribute("aShape", 4, ({ width, length, turn, tilt }) => [width, length, turn, tilt]);
        attribute("aSince", 1, (piece) => [piece.since]);
        const mesh = new InstancedMesh(geometry, material, pieces.length);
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
        parent.add(mesh);
        return [mesh];
      });
      this.tend(tended);
    },
    /** From afar nobody would see it. */
    tend(isTended: boolean) {
      tended = isTended;
      meshes.forEach((mesh) => (mesh.visible = tended && amount.value > 0));
    },
    /** Leaves go along with the tree that they belong to, from 1 to 0. */
    fade(share: number) {
      present.value = share;
    },
    dispose() {
      clear();
      kinds.forEach(({ shape }) => shape.dispose());
      material.dispose();
    }
  };
}
