import { BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, type Material, Mesh, Object3D, PlaneGeometry, Sphere, Vector2, Vector3, type Scene } from "three";

import { placeOf } from "../../../../game/engine/forest-spots";
import type { Biome } from "./biomes";
import { hash } from "./hash";
import { landAround, WATER, type Flat } from "./meadow-land";
import { bushMaterial, grassMaterial, hillMaterial, MOST_SPOTS, waterMaterial, type OwnGrass } from "./meadow-materials";
import { awayFromTrees, FAR, grassOn, shrubsOn, type OwnPlant, type Plant } from "./meadow-plants";
import { REACH, reliefOf, type Relief } from "./meadow-relief";
import { bush, distantTree, tuft, wildFlower } from "./meadow-shapes";
import { fieldOf } from "./meadow-tones";
import type { Snow } from "./snow";

/** A player's land; `name` is that of their colours, and `grass` what grows around their trees. The trees stand on their own map. */
export type MeadowPlayer = Flat & Pick<Biome, "name" | "grass"> & { id: string; snow: Snow; spring: Snow; trees: ReadonlyArray<readonly [x: number, z: number]> };

/** What a phone and a computer can carry: squares of the hills, the distance between tufts, leaves of a bush, and distant trees. */
const sizes = {
  coarse: { squares: 280, spacing: 0.4, leaves: 220, trees: 160 },
  fine: { squares: 420, spacing: 0.27, leaves: 500, trees: 330 }
};
/** Grass is drawn in squares of this width, and only those in the picture. */
const PATCH = 23;
/** Nearer than this, blades bend. */
const CLOSE = 22;
/** The grass around a new tree begins to change after a moment, together with the ground below it. */
const GROWTH = { afterMs: 700, ms: 3200 };

type Lawn = { mesh: InstancedMesh; near: BufferGeometry; far: BufferGeometry; count: number; ball: Sphere };
type Land = { trees: string; own: OwnGrass; since: number | null; growing: boolean; plants: Array<{ plants: OwnPlant[]; near: InstancedBufferAttribute }> };

/** Plants in an order without a pattern, so that any number of the first ones covers the whole patch evenly. */
const mixed = <Kind extends Plant>(plants: Kind[]): Kind[] =>
  plants.map((plant) => ({ plant, order: hash(plant.x * 13.7, plant.z * 9.1) })).sort((a, b) => a.order - b.order).map(({ plant }) => plant);

function patchesOf<Kind extends Plant>(plants: Kind[]): Kind[][] {
  const patches = new Map<string, Kind[]>();
  for (const plant of plants) {
    const key = `${Math.floor(plant.x / PATCH)} ${Math.floor(plant.z / PATCH)}`;
    const patch = patches.get(key);
    if (patch) {
      patch.push(plant);
    } else {
      patches.set(key, [plant]);
    }
  }
  return [...patches.values()].map(mixed);
}

/**
 * The meadow with its hills, streams and grass. The land is laid out once for the players at the table. A new tree
 * only changes numbers of the grass around it, so planting never holds up the picture.
 */
export function createMeadow(scene: Scene, { snow, coarse, still }: { snow: Snow; coarse: boolean; still: boolean }) {
  const size = coarse ? sizes.coarse : sizes.fine;
  const presence = { value: 1 };
  const lasting = { hills: hillMaterial(snow), water: waterMaterial(snow), grass: grassMaterial(snow, presence, null), bushes: bushMaterial(snow) };
  let laid = "";
  let relief: Relief | null = null;
  let meshes: Mesh[] = [];
  let lawns: Lawn[] = [];
  let materials: Material[] = [];
  const lands = new Map<string, Land>();

  function clear() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (mesh instanceof InstancedMesh) {
        mesh.dispose();
      }
    }
    lawns.forEach(({ near, far }) => [near, far].forEach((geometry) => geometry.dispose()));
    materials.forEach((material) => material.dispose());
    [meshes, lawns, materials] = [[], [], []];
    lands.clear();
  }

  function put(mesh: Mesh, name: string) {
    mesh.name = name;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.push(mesh);
  }

  function plant(geometry: BufferGeometry, material: Material, plants: Plant[], name: string): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, Math.max(1, plants.length));
    mesh.count = plants.length;
    const place = new Object3D();
    const ball = new Sphere();
    ball.setFromPoints(plants.map(({ x, y, z }) => new Vector3(x, y, z)));
    ball.radius += 2;
    plants.forEach(({ x, y, z, size: wide, high, turn, color }, index) => {
      place.position.set(x, y, z);
      place.rotation.y = turn;
      place.scale.set(wide, high, wide);
      place.updateMatrix();
      mesh.setMatrixAt(index, place.matrix);
      mesh.setColorAt(index, color);
    });
    // Known beforehand, so three.js does not have to look at every single blade.
    mesh.boundingSphere = ball;
    put(mesh, name);
    return mesh;
  }

  function lawn(plants: Plant[], material: Material, name: string, extras: Record<string, InstancedBufferAttribute> = {}) {
    const [near, far] = [tuft(true), tuft(false)];
    for (const [key, attribute] of Object.entries(extras)) {
      near.setAttribute(key, attribute);
      far.setAttribute(key, attribute.clone());
    }
    const mesh = plant(near, material, plants, name);
    lawns.push({ mesh, near, far, count: plants.length, ball: mesh.boundingSphere! });
    return far;
  }

  /** Lays out the land for these players around the `clearing`. */
  function layOut(players: MeadowPlayer[], clearing: Flat) {
    clear();
    const flats: Flat[] = [...players, clearing];
    const tones = [...players.map(({ name }) => fieldOf(name)), fieldOf()];
    relief = reliefOf(landAround(flats), size.squares);
    put(new Mesh(relief.geometry(tones), lasting.hills), "meadow-hills");
    const water = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2).rotateX(-Math.PI / 2), lasting.water);
    water.position.y = WATER;
    put(water, "meadow-water");

    const { wild, own } = grassOn(relief, flats, players.length, tones, size.spacing);
    patchesOf(wild).forEach((patch) => lawn(patch, lasting.grass, "meadow-grass"));
    players.forEach((player, seat) => {
      const grass: OwnGrass = { tones: [player.grass.lush, player.grass.bright, player.grass.straw].map((tone) => new Color(tone)), spring: player.spring, grown: { value: 1 }, spots: { value: Array.from({ length: MOST_SPOTS }, () => new Vector2()) }, spotCount: { value: 0 } };
      const [blade, flower] = [grassMaterial(player.snow, presence, grass), grassMaterial(player.snow, presence, grass, true)];
      materials.push(blade, flower);
      const land: Land = { trees: "", own: grass, since: null, growing: false, plants: [] };
      const known = (plants: OwnPlant[]) => {
        const near = new InstancedBufferAttribute(new Float32Array(plants.flatMap(({ kind }) => [FAR, FAR, kind])), 3);
        const map = new InstancedBufferAttribute(new Float32Array(plants.flatMap(({ mapX, mapZ }) => [mapX, mapZ])), 2);
        return { aNear: near, aMap: map };
      };
      for (const patch of patchesOf(own[seat].grass)) {
        const extras = known(patch);
        const far = lawn(patch, blade, "meadow-own-grass", extras);
        land.plants.push({ plants: patch, near: extras.aNear }, { plants: patch, near: far.getAttribute("aNear") as InstancedBufferAttribute });
      }
      const extras = known(own[seat].flowers);
      const shape = wildFlower();
      Object.entries(extras).forEach(([key, attribute]) => shape.setAttribute(key, attribute));
      plant(shape, flower, own[seat].flowers, "meadow-flowers");
      land.plants.push({ plants: own[seat].flowers, near: extras.aNear });
      lands.set(player.id, land);
    });

    const { bushes, trees } = shrubsOn(relief, size.trees);
    plant(bush(size.leaves), lasting.bushes, bushes, "meadow-bushes").castShadow = true;
    // Firs and other trees take turns.
    [true, false].forEach((pointed) => plant(distantTree(pointed), lasting.bushes, trees.filter((_, index) => (index % 3 === 0) === pointed), "meadow-woods"));
  }

  return {
    /** Shows the land of these players, in the order of their seats, and lets the grass around new trees come to life. */
    show(players: MeadowPlayer[], clearing: Flat) {
      const next = players.map(({ id, name, x, z }) => [id, name, x.toFixed(2), z.toFixed(2)].join(" ")).join();
      const isNew = next !== laid;
      if (isNew) {
        laid = next;
        layOut(players, clearing);
      }
      for (const { id, trees } of players) {
        const land = lands.get(id)!;
        const key = trees.join(" ");
        if (key === land.trees) {
          continue;
        }
        land.trees = key;
        for (const { plants, near } of land.plants) {
          plants.forEach((one, index) => {
            near.setX(index, near.getY(index));
            near.setY(index, awayFromTrees(one, trees));
          });
          near.needsUpdate = true;
        }
        Object.assign(land, { since: null, growing: !isNew && !still });
        land.own.grown.value = land.growing ? 0 : 1;
      }
    },
    /** Makes room for the marks on these spots of a player's land. */
    mark(id: string, spots: number[]) {
      lands.forEach(({ own }, land) => {
        const shown = land === id ? spots.slice(0, MOST_SPOTS) : [];
        shown.forEach((spot, index) => own.spots.value[index].set(...placeOf(spot)));
        own.spotCount.value = shown.length;
      });
    },
    /** `share` is how much of the grass this device can carry, and `shown` how much of it can be seen at all. */
    update(now: number, eye: Vector3, share: number, shown: number) {
      presence.value = shown;
      for (const { mesh, near, far, count, ball } of lawns) {
        const away = Math.max(0, eye.distanceTo(ball.center) - ball.radius);
        mesh.visible = shown > 0;
        mesh.geometry = away < CLOSE ? near : far;
        mesh.count = Math.ceil(count * share * (1 - 0.5 * Math.min(1, Math.max(0, (away - CLOSE) / 40))));
      }
      for (const land of lands.values()) {
        if (land.growing) {
          land.since ??= now;
          const progress = Math.min(1, Math.max(0, (now - land.since - GROWTH.afterMs) / GROWTH.ms));
          land.own.grown.value = 1 - (1 - progress) ** 3;
          land.growing = progress < 1;
        }
      }
    },
    /** How high the ground is, so that no camera ends up below it. */
    heightAt: (x: number, z: number) => relief?.at(x, z).y ?? 0,
    dispose() {
      laid = "";
      clear();
      Object.values(lasting).forEach((material) => material.dispose());
    }
  };
}
