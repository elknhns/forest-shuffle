import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from "three";

import { CAVE, type PlacedTree } from "../../../../game/engine/forest-layout";
import { hash } from "./hash";
import type { Outline } from "./outline";
import type { Snow } from "./snow";
import { noiseAt } from "./soil-noise";

type Ground = { trees: PlacedTree[]; radius: number };
export type Hill = { x: number; z: number; wide: number; high: number; turn: number };

/** Dwellers sit in a ring around their trunk, which hills between the trees stay out of. */
const DWELLERS = 1.75;
const HILL_CELL = 3.9;

/** After the last winter: a mound at the foot of every tree, and hills wherever nobody lives. */
export function hillsOn({ trees, radius }: Ground, outline: Outline): Hill[] {
  const feet = trees.map(({ position: [x, , z] }, index): Hill => ({ x, z: z - 0.18, wide: 1.02 + hash(index, 4) * 0.2, high: 0.3 + hash(index, 5) * 0.16, turn: hash(index, 6) * 6 }));
  const reach = Math.ceil((radius * 1.42) / HILL_CELL);
  const hills: Hill[] = [];
  for (let column = -reach; column <= reach; column += 1) {
    for (let row = -reach; row <= reach; row += 1) {
      const [x, z] = [(column + hash(column, row + 11)) * HILL_CELL, (row + hash(row, column + 12)) * HILL_CELL];
      const free = Math.min(
        radius * outline(Math.atan2(z, x)) - Math.hypot(x, z) - 0.2,
        Math.hypot(x - CAVE.position[0], z - CAVE.position[2]) - 2.2,
        ...trees.map(({ position }) => Math.hypot(x - position[0], z - position[2]) - DWELLERS)
      );
      const wide = Math.min(free, 1.5 + hash(column + 3, row) ** 1.5 * 3.2);
      if (wide > 0.45) {
        hills.push({ x, z, wide, high: wide ** 0.8 * (0.2 + hash(column, row + 13) * 0.26), turn: hash(column, row + 14) * 6 });
      }
    }
  }
  return [...feet, ...hills];
}

/** One white dome for all hills. Its foot runs out flat, so that no edge shows on the ground. */
function dome(): BufferGeometry {
  const geometry = new SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const position = geometry.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const [x, z] = [position.getX(vertex), position.getZ(vertex)];
    const away = Math.min(1, Math.hypot(x, z));
    position.setY(vertex, (1 - away * away) ** 1.6 * (0.9 + noiseAt(x * 2 + 9, z * 2 + 9) * 0.25) + 0.012 * (1 - away));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export type Flower = { x: number; z: number; size: number; turn: number; color: string };
const petals = ["#f08db5", "#ffd84a", "#fdfbf5", "#fdfbf5", "#c79bea", "#ff9d7a"];
const FLOWER_CELL = 0.52;

/** Flowers of spring, in patches of one colour with a few others between them. */
export function flowersOn({ trees, radius }: Ground, outline: Outline): Flower[] {
  const reach = Math.ceil((radius * 1.42) / FLOWER_CELL);
  const flowers: Flower[] = [];
  for (let column = -reach; column <= reach; column += 1) {
    for (let row = -reach; row <= reach; row += 1) {
      const [x, z] = [(column + hash(column, row + 21)) * FLOWER_CELL, (row + hash(row, column + 22)) * FLOWER_CELL];
      const patch = noiseAt(x * 0.55 + 40, z * 0.55 + 40);
      if (hash(column + 23, row) > (patch - 0.28) * 1.7) {
        continue;
      }
      if (Math.hypot(x, z) > radius * outline(Math.atan2(z, x)) - 0.4 || Math.hypot(x - CAVE.position[0], z - CAVE.position[2]) < 2.1 || trees.some(({ position }) => Math.hypot(x - position[0], z - position[2]) < 0.45)) {
        continue;
      }
      const main = Math.floor(noiseAt(x * 0.3 + 70, z * 0.3 + 70) * 2.4 * petals.length);
      const other = hash(column, row + 24) > 0.72 ? Math.floor(hash(column, row + 25) * petals.length) : 0;
      flowers.push({ x, z, size: 0.75 + hash(column, row + 26) * 0.6, turn: hash(column, row + 27) * 6, color: petals[(main + other) % petals.length] });
    }
  }
  return flowers;
}

/** Five petals around a yellow middle, on a stalk with one leaf. */
function blossom(): BufferGeometry {
  const [positions, colors, faces]: number[][] = [[], [], []];
  const corner = (x: number, y: number, z: number, [red, green, blue]: readonly [number, number, number]) => {
    positions.push(x, y, z);
    colors.push(red, green, blue);
    return positions.length / 3 - 1;
  };
  const [petal, middle, stalk] = [[1, 1, 1], [1, 0.72, 0.12], [0.16, 0.36, 0.08]] as const;
  const high = 0.2;
  const both = (a: number, b: number, c: number) => faces.push(a, b, c, a, c, b);
  for (let index = 0; index < 5; index += 1) {
    const at = (angle: number, out: number, y: number, color: readonly [number, number, number]) => corner(Math.cos(angle) * out, y, Math.sin(angle) * out, color);
    const angle = (index / 5) * Math.PI * 2;
    const [inner, left, tip, right] = [at(angle, 0.01, high, petal), at(angle - 0.42, 0.075, high + 0.02, petal), at(angle, 0.105, high + 0.012, petal), at(angle + 0.42, 0.075, high + 0.02, petal)];
    both(inner, left, tip);
    both(inner, tip, right);
    both(corner(0, high + 0.028, 0, middle), at(angle - 0.63, 0.034, high + 0.018, middle), at(angle + 0.63, 0.034, high + 0.018, middle));
  }
  both(corner(-0.008, 0, 0, stalk), corner(0.008, 0, 0, stalk), corner(0, high, 0, stalk));
  both(corner(0, 0.02, 0, stalk), corner(0.07, 0.1, 0.02, stalk), corner(0.02, 0.11, 0.05, stalk));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, index) => (index % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(faces);
  return geometry;
}

/** What the end of the game lays on an island: hills of snow, or the flowers of spring. Both rise out of the ground. */
export function createSeasonGround(parent: Object3D, outline: Outline, { drifts, spring }: { drifts: Snow; spring: Snow }) {
  const white = new MeshStandardMaterial({ color: "#f3f7fb", roughness: 0.95 });
  const colorful = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const [hill, flower] = [dome(), blossom()];
  let ground: Ground = { trees: [], radius: 0 };
  let meshes: { hills: InstancedMesh; flowers: InstancedMesh } | null = null;

  function clear() {
    if (meshes) {
      for (const mesh of [meshes.hills, meshes.flowers]) {
        parent.remove(mesh);
        mesh.dispose();
      }
      meshes = null;
    }
  }
  /** Only the end of a game needs them, so they are made then. */
  function build() {
    const [hills, flowers] = [hillsOn(ground, outline), flowersOn(ground, outline)];
    const place = new Object3D();
    const lay = <Thing extends { x: number; z: number; turn: number }>(shape: BufferGeometry, material: MeshStandardMaterial, things: Thing[], sizeOf: (thing: Thing) => [number, number, number]) => {
      const mesh = new InstancedMesh(shape, material, Math.max(1, things.length));
      mesh.count = things.length;
      things.forEach((thing, index) => {
        place.position.set(thing.x, 0, thing.z);
        place.rotation.y = thing.turn;
        place.scale.set(...sizeOf(thing));
        place.updateMatrix();
        mesh.setMatrixAt(index, place.matrix);
      });
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    meshes = {
      hills: lay(hill, white, hills, ({ wide, high }) => [wide, high, wide * 0.86]),
      flowers: lay(flower, colorful, flowers, ({ size }) => [size, size, size])
    };
    meshes.hills.name = "snow-hills";
    meshes.flowers.name = "flowers";
    const color = new Color();
    flowers.forEach((one, index) => meshes!.flowers.setColorAt(index, color.set(one.color)));
  }
  return {
    show(next: Ground) {
      ground = next;
      clear();
    },
    update() {
      if (drifts.value === 0 && spring.value === 0) {
        clear();
        return;
      }
      if (!meshes) {
        build();
      }
      const rise = (mesh: InstancedMesh, share: number) => {
        mesh.visible = share > 0;
        mesh.scale.y = Math.max(0.001, share);
      };
      rise(meshes!.hills, drifts.value);
      rise(meshes!.flowers, spring.value);
    },
    dispose() {
      clear();
      [hill, flower, white, colorful].forEach((thing) => thing.dispose());
    }
  };
}
