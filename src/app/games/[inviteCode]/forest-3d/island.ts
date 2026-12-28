import { BufferGeometry, CylinderGeometry, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Camera } from "three";

import type { CardFace, SpeciesId } from "../../../../game/engine/cards";
import { CAVE, type PlacedDweller, type PlacedTree, type Position } from "../../../../game/engine/forest-layout";
import { groupOfSide, type ScoreGroup } from "../../../../game/engine/scoring";
import { placeOf } from "../../../../game/engine/forest-spots";
import { biomeOf } from "./biomes";
import { createCrowd, type Crowd } from "./crowd";
import { caveSize, createEyes } from "./den";
import { fadeMaterial, fadeTo } from "./fade";
import { createGround } from "./ground";
import { createLitter } from "./litter";
import { bladesOf, patchesFor, type Patch } from "./meadow";
import { caveLook, lookOf, memberLook } from "./model-library";
import { arrivalAt, huntAt, motions, poseAt, saplingMotion, type Arrival, type Motion, type Place } from "./motion";
import { createMovingMaterial, type MovingMaterial } from "./moving-material";
import { createBanner, createNameTag } from "./name-sign";
import { nestShape } from "./nest";
import { outlineOf } from "./outline";
import { encircles } from "./plant-ring";
import { createRocks } from "./rocks";
import { createSeasonGround } from "./season-ground";
import { snowOn, type Season } from "./snow";

const bats: ReadonlySet<SpeciesId> = new Set(["greater-horseshoe-bat", "brown-long-eared-bat", "barbastelle-bat", "bechsteins-bat"]);
const UP = new Vector3(0, 1, 0);
const ARRIVE_STAGGER_MS = 70;
/** Who lives in a new tree waits until there is something to live in. */
const DWELLER_DELAY_MS = 800;
const SHIFT_MS = 900;
const GRASS_DELAY_MS = 500;
const GRASS_MS = 3200;
/** The cave takes about this long to grow, in milliseconds. */
const CAVE_GROWS = 900;
const NEST_MS = 700;
/** Bare soil between the last tree and the edge, where the edge is nearest. */
const MARGIN = 5;
/** At the front, between the first trees and clear of their dwellers, where no crown hides it. */
const BANNER: Position = [-0.4, 0, 5.4];
const TAG_HEIGHT = 9.5;
/** An island nobody looks at closely moves this seldom, in milliseconds. */
const IDLE_PACE = 100;
/** What is being counted glows and jumps a few times; everything else steps back. */
const [GLOW, SHADE] = ["#ffb52e", 0.5];
const [HOPS, HOP_MS, HOP_HEIGHT] = [3, 520, 0.42];

/** `bornAt` is "waiting" until the model has arrived. */
export type Item = {
  mesh: Mesh;
  moving: MovingMaterial;
  key: string;
  face: CardFace | null;
  /** With which group it is counted at the end. */
  counted: ScoreGroup;
  motion: Motion;
  place: Place;
  home: Position;
  rotation: number;
  delay: number;
  bornAt: number | "waiting";
  arrived: boolean;
  airborne: boolean;
  /** The other ants or gnats of the same card. */
  crowd: Crowd | null;
  /** What a tree adds to the meadow; `from` is when it starts to spread. */
  grass: { mesh: Mesh; patch: Patch; countAt(grown: number): number; from: number | null } | null;
  /** After its place changed, it moves there from where it was. */
  shift: { from: Vector3; turn: number; since: number } | "due" | null;
};

/** A place for the camera and the point it looks at. */
export type View = { position: Vector3; target: Vector3 };

type IslandOptions = {
  name: string;
  /** Decides the colours and the shape of the island. */
  seat: number;
  season: Season;
  still: boolean;
  /** Models nearer than this show all their detail; it changes with the graphics settings. */
  closeUp: () => number;
  onLoaded: () => void;
};
export type Island = ReturnType<typeof createIsland>;

/** One player's forest with its ground, cave and banner. Everything in it uses the island's own map. */
export function createIsland({ name, seat, season, still, closeUp, onLoaded }: IslandOptions) {
  const group = new Group();
  const waiting = new BufferGeometry();
  const biome = biomeOf(seat);
  const outline = outlineOf(seat);
  const { snow } = season;
  const ground = createGround(group, biome, outline, season);
  const rocks = createRocks(group, biome, outline, snow);
  const litter = createLitter(group, snow, season.litter, still);
  const seasonGround = createSeasonGround(group, outline, season);
  const blades = createMovingMaterial({ kind: "sway", amount: 0.05 }, 0.25, 0, season, undefined, "grass");
  blades.picture.side = FrontSide;
  const { banner, dispose: disposeBanner } = createBanner(name, biome.color);
  banner.position.set(...BANNER);
  const { tag, write: writePoints, dispose: disposeTag } = createNameTag(name, biome.color);
  tag.position.y = TAG_HEIGHT;
  // Not drawn; a click anywhere on the island hits it.
  const bounds = new Mesh(new CylinderGeometry(1, 1, 7, 24), new MeshBasicMaterial());
  bounds.position.y = 3.1;
  bounds.visible = false;
  group.add(banner, tag, bounds);

  const rock = snowOn(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide }), snow, "cave");
  const cave = new Mesh(waiting, rock);
  cave.castShadow = true;
  cave.receiveShadow = true;
  cave.position.set(...CAVE.position);
  cave.rotation.y = CAVE.rotation;
  group.add(cave);
  const eyes = createEyes(cave);
  const cobble = snowOn(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), snow, "nest");
  let nestStones: BufferGeometry | null = null;
  /** The stones of the toads, by tree. */
  const nests = new Map<string, { mesh: Mesh; since: number | null }>();

  const items = new Map<string, Item>();
  let trees: PlacedTree[] = [];
  let radius = 0;
  let caveCards = 0;
  let caveIs = caveSize(0);
  let shownAt: number | null = null;
  let settled = false;
  /** Where the next tree may stand, while the player is choosing. */
  let marked: Position[] = [];
  let tended = true;
  let updatedAt = -Infinity;
  /** How much of the models can be seen; the ground and its grass always stay. */
  let presence = 1;
  let lit: { group: ScoreGroup; since: number | null } | null = null;

  /** How far up something jumps that is being counted. */
  function hopOf(counted: ScoreGroup, now: number, seed: number): number {
    if (!lit || lit.group !== counted || still) {
      return 0;
    }
    lit.since ??= now;
    const at = (now - lit.since) / HOP_MS - seed * 0.8;
    return at <= 0 || at >= HOPS ? 0 : Math.abs(Math.sin(at * Math.PI)) * HOP_HEIGHT * (1 - at / HOPS / 2);
  }

  function light(material: MeshStandardMaterial, counted: ScoreGroup) {
    material.color.setScalar(lit && lit.group !== counted ? SHADE : 1);
    material.emissive.set(lit?.group === counted ? GLOW : "#000000");
    material.emissiveIntensity = 0.38;
  }

  function fadeItem({ mesh, moving, crowd }: Pick<Item, "mesh" | "moving" | "crowd">) {
    mesh.visible = presence > 0;
    fadeMaterial(moving.picture, presence, true);
    if (crowd) {
      fadeMaterial(crowd.moving.picture, presence, true);
    }
  }

  function lightItem({ moving, crowd, counted }: Pick<Item, "moving" | "crowd" | "counted">) {
    light(moving.picture, counted);
    if (crowd) {
      light(crowd.moving.picture, counted);
    }
  }

  /** A bat now and then hunts in the nearest swarm of gnats, and turns to where it flies. */
  function hunt({ face, home, place, arrived, bornAt }: Item, target: Vector3, heading: number, now: number): number {
    if (still || !arrived || bornAt === "waiting" || !face || !bats.has(face.species)) {
      return heading;
    }
    const swarms = [...items.values()].filter((item) => item.face?.species === "gnat" && item.arrived).map(({ mesh }) => mesh.position);
    const away = (swarm: Vector3) => Math.hypot(swarm.x - home[0], swarm.z - home[2]);
    const swarm = swarms.reduce<Vector3 | null>((best, one) => (best && away(best) <= away(one) ? best : one), null);
    if (!swarm) {
      return heading;
    }
    const from = target.clone();
    const placeAt = (time: number) => {
      const { share, angle } = huntAt(place.seed, away(swarm), time);
      const goal = new Vector3(swarm.x + Math.cos(angle) * 0.62, swarm.y + Math.sin(angle * 0.7) * 0.2, swarm.z + Math.sin(angle) * 0.62);
      return { share, at: from.clone().lerp(goal, share).setY(from.y + (goal.y - from.y) * share + Math.sin(share * Math.PI) * 0.35) };
    };
    const time = (now - bornAt) / 1000;
    const [here, next] = [placeAt(time), placeAt(time + 0.05)];
    target.copy(here.at);
    if (here.share === 0) {
      return heading;
    }
    const turn = Math.atan2(here.at.z - next.at.z, next.at.x - here.at.x) - heading;
    return heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, here.share * 5);
  }

  /** Puts an item where it is at this moment and returns whether its model is here. */
  function animate(item: Item, now: number, started: number, eye: Vector3): boolean {
    const { mesh, moving, motion, place, home, rotation } = item;
    const look = lookOf(item.face?.species ?? null, item.key, eye.distanceTo(mesh.position) < closeUp(), onLoaded, item.airborne);
    if (!look) {
      return false;
    }
    mesh.geometry = look.geometry;
    moving.dress(look.smooth);
    if (item.bornAt === "waiting") {
      item.bornAt = now + item.delay + Math.min(started * ARRIVE_STAGGER_MS, 1800);
    }
    // Whatever was there before the player looked does not arrive again.
    const age = Math.max(0, (now - item.bornAt) / 1000);
    const settled: Arrival = { pose: poseAt(motion, place, 0), across: 1, high: 1, done: true };
    const { pose, across, high, done } = still || item.arrived ? settled : arrivalAt(motion, place, age);
    if (done && !item.arrived) {
      item.arrived = true;
      // From here on its own time counts from the moment it settled.
      item.bornAt = now;
    }
    const current = done && !still ? poseAt(motion, place, (now - item.bornAt) / 1000) : pose;
    const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
    const target = new Vector3(home[0] + current.out * cos + current.aside * sin, home[1] + current.up + hopOf(item.counted, now, place.seed), home[2] - current.out * sin + current.aside * cos);
    let heading = hunt(item, target, rotation + current.turn, now);
    if (item.shift === "due") {
      const turn = mesh.rotation.y - heading;
      item.shift = { from: mesh.position.clone().sub(target), turn: Math.atan2(Math.sin(turn), Math.cos(turn)), since: now };
    }
    if (item.shift) {
      const left = Math.max(0, 1 - (now - item.shift.since) / SHIFT_MS);
      const share = left * left * (3 - 2 * left);
      target.addScaledVector(item.shift.from, share);
      heading += item.shift.turn * share;
      item.shift = left > 0 ? item.shift : null;
    }
    mesh.position.copy(target);
    mesh.rotation.set(0, heading, current.tilt);
    mesh.scale.set(look.scale * across, look.scale * high, look.scale * across);
    moving.pose(current, look.spread);
    item.airborne = current.airborne;
    if (item.crowd) {
      const member = item.face?.species === "wood-ant" ? memberLook("ant", onLoaded) : look.geometry;
      item.crowd.update(member ?? waiting, look.scale, still ? 0 : now / 1000, member !== null && presence > 0 && tended);
    }
    return true;
  }

  /** Returns whether the meadow changed. */
  function spreadGrass({ grass, bornAt }: Item, now: number): boolean {
    if (!grass || bornAt === "waiting" || grass.patch.grown === 1) {
      return false;
    }
    grass.from ??= bornAt + GRASS_DELAY_MS;
    const progress = still ? 1 : Math.min(1, Math.max(0, (now - grass.from) / GRASS_MS));
    grass.patch.grown = 1 - (1 - progress) ** 3;
    grass.mesh.geometry.setDrawRange(0, grass.countAt(grass.patch.grown));
    return true;
  }

  function paintMeadow() {
    ground.paint([...items.values()].flatMap(({ grass }) => grass?.patch ?? []));
  }

  function showCave(now: number, eye: Vector3) {
    const model = caveLook(eye.distanceTo(cave.position) < closeUp(), onLoaded);
    if (model) {
      cave.geometry = model;
    }
    cave.position.y = CAVE.position[1] + hopOf("cave", now, 0);
    const passed = Math.max(0, now - (shownAt ?? now));
    shownAt = now;
    const goal = caveSize(caveCards);
    caveIs = settled || still || Math.abs(goal - caveIs) < 0.001 ? goal : caveIs + (goal - caveIs) * (1 - Math.exp((-3 * passed) / CAVE_GROWS));
    cave.scale.setScalar(caveIs);
    eyes.look(model ? caveCards : 0, caveIs, now, still);
  }

  /** Both stones come before the first toad does. */
  function layNests() {
    const homes = trees.filter(({ dwellers }) => dwellers.some(({ face }) => face.species === "common-toad"));
    for (const [id, { mesh }] of nests) {
      if (!homes.some((tree) => tree.id === id)) {
        group.remove(mesh);
        nests.delete(id);
      }
    }
    for (const { id, position } of homes) {
      if (!nests.has(id)) {
        nestStones ??= nestShape();
        const mesh = new Mesh(nestStones, cobble);
        mesh.name = `nest-${id}`;
        mesh.position.set(...position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.visible = presence > 0;
        group.add(mesh);
        nests.set(id, { mesh, since: settled || still ? -Infinity : null });
      }
    }
  }
  function raiseNests(now: number) {
    for (const nest of nests.values()) {
      nest.since ??= now;
      const left = 1 - Math.min(1, (now - nest.since) / NEST_MS);
      nest.mesh.scale.setScalar(Math.max(0.001, 1 - left ** 3));
    }
  }

  function add(key: string, face: CardFace | null, counted: ScoreGroup, motion: Motion, place: Place, home: Position, plantHeight: number, delay: number): Item {
    // A gust passes over the forest, so what stands further along bends a little later.
    const moving = createMovingMaterial(motion, plantHeight, -home[0] * 0.3 - home[2] * 0.15 + place.seed * 0.6, season, face?.species, counted === "trees" && face ? "tree" : "none");
    const mesh = new Mesh(waiting, moving.picture);
    mesh.name = key;
    mesh.customDepthMaterial = moving.shadow;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.order = "YZX";
    mesh.scale.setScalar(0.001);
    group.add(mesh);
    const crowd = face && createCrowd(face.species, mesh);
    lightItem({ moving, crowd, counted });
    fadeItem({ mesh, moving, crowd });
    return { mesh, moving, crowd, key, face, counted, motion, place, home, rotation: 0, delay, bornAt: "waiting", arrived: settled, airborne: false, grass: null, shift: null };
  }

  function remove(item: Item) {
    group.remove(item.mesh);
    item.moving.dispose();
    item.crowd?.dispose();
    if (item.grass) {
      group.remove(item.grass.mesh);
      item.grass.mesh.geometry.dispose();
    }
  }

  /** `patches` are those of this tree and of all trees before it. */
  function placeTree(tree: PlacedTree, patches: Patch[]): Item {
    const motion = tree.face ? motions[tree.face.species] : saplingMotion;
    const item = items.get(tree.id) ?? add(tree.id, tree.face, "trees", motion, { room: { out: 0, aside: 0 }, height: 0, seed: seedOf(tree.id) }, tree.position, tree.face ? 6 : 1.7, 0);
    if (!item.grass) {
      const { geometry, countAt } = bladesOf(patches, biome.grass);
      const mesh = new Mesh(geometry, blades.picture);
      mesh.name = `grass-${tree.id}`;
      mesh.receiveShadow = true;
      mesh.visible = tended;
      geometry.setDrawRange(0, 0);
      item.grass = { mesh, patch: { ...patches[patches.length - 1], grown: 0 }, countAt, from: settled ? -Infinity : null };
      group.add(mesh);
    }
    return item;
  }

  function placeDweller(tree: PlacedTree, { key, side, face, position, rotation, room }: PlacedDweller, isNewTree: boolean): Item {
    const place = { room, height: position[1], seed: seedOf(key) };
    // What grows all around the trunk stands where the tree does.
    const [x, z] = encircles(face.species) ? [0, 0] : [position[0], position[2]];
    const home: Position = [tree.position[0] + x, position[1], tree.position[2] + z];
    const item = items.get(key) ?? add(key, face, groupOfSide[side], motions[face.species], place, home, 0.9, isNewTree ? DWELLER_DELAY_MS : 0);
    // A newcomer on the same side makes the others move up.
    const moved = item.home.some((value, axis) => value !== home[axis]) || item.place.room.out !== room.out || item.place.room.aside !== room.aside;
    if (moved && item.bornAt !== "waiting" && !still) {
      item.shift = "due";
    }
    return Object.assign(item, { home, rotation, place });
  }

  /** Only what is new arrives; with `calm` it is simply there. The ground goes on for at least `reach`. */
  function show(forest: PlacedTree[], caveCount: number, calm: boolean, reach = 0) {
    trees = forest;
    settled = calm;
    updatedAt = -Infinity;
    const wanted = new Map<string, Item>();
    const patches = patchesFor(forest.map(({ position: [x, , z] }) => ({ x, z })));
    for (const [index, tree] of forest.entries()) {
      const isNewTree = !items.has(tree.id);
      wanted.set(tree.id, placeTree(tree, patches.slice(0, index + 1)));
      for (const dweller of tree.dwellers) {
        wanted.set(dweller.key, placeDweller(tree, dweller, isNewTree));
      }
    }
    for (const [key, item] of items) {
      if (wanted.get(key) !== item) {
        remove(item);
      }
    }
    items.clear();
    wanted.forEach((item, key) => items.set(key, item));
    caveCards = caveCount;
    paintMeadow();
    layNests();
    litter.show(trees, calm);
    radius = Math.max(reach, Math.max(Math.hypot(CAVE.position[0], CAVE.position[2]), ...forest.map(({ position: [x, , z] }) => Math.hypot(x, z))) + MARGIN);
    ground.resize(radius);
    rocks.show(trees, radius);
    seasonGround.show({ trees, radius });
    bounds.scale.set(radius, 1, radius);
    bounds.updateMatrixWorld();
  }

  /** `eye` is where the camera is on the island's own map; an island that is not `tended` is only seen from afar. */
  function update(now: number, eye: Vector3, isTended: boolean) {
    if (isTended !== tended) {
      tended = isTended;
      updatedAt = -Infinity;
      items.forEach(({ grass }) => {
        if (grass) {
          grass.mesh.visible = tended;
        }
      });
    }
    // The season reaches an island whether or not anybody is near it.
    litter.tend(tended);
    seasonGround.update();
    if (!tended && !lit && now - updatedAt < IDLE_PACE && [...items.values()].every(({ arrived }) => arrived)) {
      return;
    }
    updatedAt = now;
    let started = 0;
    let spreading = false;
    for (const item of items.values()) {
      const isNew = item.bornAt === "waiting";
      if (animate(item, now, started, eye) && isNew) {
        started += 1;
      }
      spreading = spreadGrass(item, now) || spreading;
    }
    if (spreading) {
      paintMeadow();
    }
    showCave(now, eye);
    raiseNests(now);
  }

  /** Where a camera with this opening angle and shape sees the whole island, on the island's own map turned by `turn`. */
  function view(fov: number, aspect: number, turn = 0): View {
    const places = ([[0, 0, 0], CAVE.position, ...trees.map(({ position }) => position), ...marked] as Position[]).map((position) => new Vector3(...position).applyAxisAngle(UP, turn));
    const xs = places.map(({ x }) => x);
    const zs = places.map(({ z }) => z);
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
    const center = new Vector3(middle(xs), 2.1, middle(zs));
    const extent = Math.max(0, ...places.map(({ x, z }) => Math.hypot(x - center.x, z - center.z))) + 3;
    const slopeUp = Math.tan(((fov / 2) * Math.PI) / 180);
    // Seen from this angle the ground looks less than half as deep as it is wide.
    const distance = extent * 0.4 + Math.max(extent / (slopeUp * aspect), (extent * 0.45 + 2.6) / slopeUp);
    // The near half looks larger, so aim a little in front of the middle.
    center.z += extent * 0.18;
    return { target: center, position: center.clone().add(new Vector3(0, 0.5, 1).normalize().multiplyScalar(distance)) };
  }

  /** Shows the name above the island, lower when something at the top would cover it, and not at all where the whole island is covered. */
  function showTag(camera: Camera, shown: boolean, ceiling = 0.9) {
    tag.position.y = TAG_HEIGHT;
    const height = () => group.localToWorld(tag.position.clone()).project(camera).y;
    while (shown && tag.position.y > 1 && height() > ceiling) {
      tag.position.y -= 0.5;
    }
    tag.visible = shown && height() <= ceiling;
  }

  return {
    group,
    items,
    bounds,
    tag,
    show,
    showTag,
    writePoints,
    update,
    view,
    /** Of the ground the forest needs; capes reach further. */
    radius: () => radius,
    /** Within which all trees and the cave stand. */
    forestRadius: () => Math.max(Math.hypot(CAVE.position[0], CAVE.position[2]), ...trees.map(({ position: [x, , z] }) => Math.hypot(x, z))) + 2,
    /** Makes sure that these spots are in every view of the island. */
    mark(spots: number[]) {
      marked = spots.map((spot) => {
        const [x, z] = placeOf(spot);
        return [x, 0, z];
      });
    },
    /** Points out what is being counted; null for nothing. */
    highlight(group: ScoreGroup | null) {
      lit = group && { group, since: null };
      items.forEach(lightItem);
      light(cobble, "below");
      light(rock, "cave");
      updatedAt = -Infinity;
    },
    /** Whether there is ground at this place on the island's own map. */
    contains: (x: number, z: number) => Math.hypot(x, z) <= radius * outline(Math.atan2(z, x)),
    /** Whether every model has been loaded. */
    isLoaded: () => [...items.values()].every(({ bornAt }) => bornAt !== "waiting"),
    /** Whether nothing is on its way any more: no newcomer, no spreading grass. */
    isSettled: () => [...items.values()].every(({ arrived, shift, grass }) => arrived && !shift && (!grass || grass.patch.grown === 1)),
    /** Lets all models fade, from 1 to 0, and leaves the bare meadow. */
    fade(share: number) {
      presence = share;
      items.forEach(fadeItem);
      fadeTo(banner, share);
      fadeTo(cave, share);
      nests.forEach(({ mesh }) => (mesh.visible = share > 0));
      fadeMaterial(cobble, share);
      litter.fade(share);
    },
    hideBanner() {
      banner.visible = false;
    },
    dispose() {
      items.forEach(remove);
      ground.dispose();
      blades.dispose();
      disposeBanner();
      disposeTag();
      bounds.geometry.dispose();
      bounds.material.dispose();
      rock.dispose();
      eyes.dispose();
      rocks.dispose();
      litter.dispose();
      seasonGround.dispose();
      nestStones?.dispose();
      cobble.dispose();
    }
  };
}

/** A number from 0 to 1 that belongs to a card, so it always moves in the same way. */
function seedOf(key: string): number {
  return [...key].reduce((sum, character) => (sum * 33 + character.charCodeAt(0)) % 9973, 17) / 9973;
}
