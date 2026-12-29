import { IcosahedronGeometry, InstancedMesh, Color, MeshStandardMaterial, Object3D, Vector3 } from "three";

import { CAVE, type PlacedTree } from "../../../../game/engine/forest-layout";
import { MAX_SPOTS, placeOf } from "../../../../game/engine/forest-spots";
import type { Biome } from "./biomes";
import { hash } from "./hash";
import type { Outline } from "./outline";
import { snowOn, type Snow } from "./snow";

/** `size` is half of its width. */
export type Rock = { x: number; z: number; size: number; high: number; turn: number };

/** One try for every square of this width. */
const CELL = 1.55;
/** Who lives below a tree, and the tree itself, need this much. */
const TREE_ROOM = 1.75;
/** Boulders lie between the places for trees; a stone that is smaller makes way once a tree comes. */
const [BOULDER, SPOT_ROOM] = [0.26, 0.95];
const CAVE_ROOM = 3.3;
/** The sign with the player's name stands here. */
const [SIGN, SIGN_ROOM] = [[-0.4, 5.4], 1.6];
const EDGE_ROOM = 0.5;

const spots = Array.from({ length: MAX_SPOTS }, (_, spot) => placeOf(spot));

/** Rocks of all sizes, some with small ones beside them. A larger island only gets more of them, and a new tree only takes some away. */
export function rocksOn(radius: number, outline: Outline, trees: ReadonlyArray<Pick<PlacedTree, "position">>): Rock[] {
  const reach = Math.ceil((radius * 1.42) / CELL);
  const isFree = (x: number, z: number, size: number) =>
    Math.hypot(x, z) + size < radius * outline(Math.atan2(z, x)) - EDGE_ROOM &&
    Math.hypot(x - CAVE.position[0], z - CAVE.position[2]) > CAVE_ROOM + size &&
    Math.hypot(x - SIGN[0], z - SIGN[1]) > SIGN_ROOM + size &&
    trees.every(({ position }) => Math.hypot(x - position[0], z - position[2]) > TREE_ROOM + size) &&
    (size < BOULDER || spots.every(([atX, atZ]) => Math.hypot(x - atX, z - atZ) > SPOT_ROOM + size));
  const rocks: Rock[] = [];
  for (let column = -reach; column <= reach; column += 1) {
    for (let row = -reach; row <= reach; row += 1) {
      const [x, z] = [(column + hash(column, row + 0.3)) * CELL, (row + hash(row, column + 0.7)) * CELL];
      // Most are small, a few are boulders.
      const size = 0.1 + hash(column + 5, row - 3) ** 2.4 * 0.62;
      if (hash(column - 8, row + 2) > 0.5 || !isFree(x, z, size)) {
        continue;
      }
      rocks.push({ x, z, size, high: 0.55 + hash(column, row + 40) * 0.4, turn: hash(column, row + 50) * 6 });
      const beside = size > 0.24 ? Math.floor(hash(column + 1, row + 60) * 4) : 0;
      for (let index = 0; index < beside; index += 1) {
        const [angle, small] = [hash(column + index, row + 70) * 6.28, size * (0.2 + hash(column + index, row + 80) * 0.3)];
        const [nextX, nextZ] = [x + Math.cos(angle) * (size + small * 0.9), z + Math.sin(angle) * (size + small * 0.9)];
        if (isFree(nextX, nextZ, small)) {
          rocks.push({ x: nextX, z: nextZ, size: small, high: 0.7, turn: angle * 3 });
        }
      }
    }
  }
  return rocks;
}

/** A weathered boulder with a radius of about 1. */
export function boulder(seed = 1): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");
  const corner = new Vector3();
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    corner.fromBufferAttribute(position, vertex);
    // Every face has corners of its own; the same corner has to go the same way in all of them.
    corner.multiplyScalar(0.82 + hash(Math.round(corner.x * 50) + seed, Math.round(corner.y * 50) + Math.round(corner.z * 50) * 1.7) * 0.36);
    position.setXYZ(vertex, corner.x, corner.y, corner.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createRocks(parent: Object3D, biome: Biome, outline: Outline, snow: Snow) {
  const shape = boulder();
  const stone = new MeshStandardMaterial({ roughness: 1, flatShading: true });
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying float vAbove;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAbove = (instanceMatrix * vec4(position, 1.0)).y;")}`;
    // Darker where it sinks into the ground, so it lies there and does not float.
    shader.fragmentShader = `varying float vAbove;\n${shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(0.5, 1.0, smoothstep(-0.02, 0.2, vAbove));")}`;
  };
  const material = snowOn(stone, snow, "rocks");
  const [light, dark] = biome.pebbles.map((shade) => new Color(shade));
  let mesh: InstancedMesh | null = null;
  let shown = "";
  const clear = () => {
    if (mesh) {
      parent.remove(mesh);
      mesh.dispose();
    }
  };
  return {
    show(trees: PlacedTree[], radius: number) {
      const next = [radius, ...trees.map(({ position }) => position.join(" "))].join();
      if (next === shown) {
        return;
      }
      shown = next;
      clear();
      const rocks = rocksOn(radius, outline, trees);
      const [place, color] = [new Object3D(), new Color()];
      const laid = new InstancedMesh(shape, material, Math.max(1, rocks.length));
      laid.name = "rocks";
      laid.count = rocks.length;
      laid.castShadow = true;
      laid.receiveShadow = true;
      rocks.forEach(({ x, z, size, high, turn }, index) => {
        place.position.set(x, size * high * 0.32, z);
        place.rotation.set(0, turn, 0);
        place.scale.set(size, size * high, size * 0.85);
        place.updateMatrix();
        laid.setMatrixAt(index, place.matrix);
        laid.setColorAt(index, color.copy(light).lerp(dark, 0.15 + hash(index, 3) * 0.7));
      });
      parent.add(laid);
      mesh = laid;
    },
    dispose() {
      clear();
      shape.dispose();
      material.dispose();
    }
  };
}
