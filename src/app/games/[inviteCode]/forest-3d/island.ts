import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, Sphere, Vector3, type Camera, type Frustum, type MeshStandardMaterial } from "three";

import type { CardFace, SpeciesId } from "../../../../game/engine/cards";
import type { Environment } from "../../../../game/engine/environment";
import { CAVE, type PlacedDweller, type PlacedTree, type Position } from "../../../../game/engine/forest-layout";
import { groupOfSide, type ScoreGroup } from "../../../../game/engine/scoring";
import { placeOf } from "../../../../game/engine/forest-spots";
import { AWAKENING, createAwakening, lightAt, type Awakening } from "./awakening";
import type { Biome } from "./biomes";
import { createCrowd, type Crowd } from "./crowd";
import { caveSize, createDen, createEyes } from "./den";
import { fadeMaterial, fadeTo } from "./fade";
import { gazeOf, GLANCE_SECONDS, glanceAt, sharedTurn, turnTowards, wrapped } from "./gaze";
import { createGround } from "./ground";
import { createLeafDetail, detailAt, type LeafDetail } from "./leaf-detail";
import { throatOf } from "./limbs";
import { createLitter } from "./litter";
import { bladesOf, patchesFor, type Patch } from "./meadow";
import { caveLook, lookOf, memberLook } from "./model-library";
import { arrivalAt, arrivalTime, fluttering, HOWL, howlAt, huntAt, motions, peckAt, poseAt, saplingMotion, type Arrival, type Limbs, type Motion, type Place, type Pose } from "./motion";
import { createMovingMaterial, type MovingMaterial } from "./moving-material";
import { createBanner, createNameTag } from "./name-sign";
import { nestShape } from "./nest";
import { zoneOutline, ZONE_MIDDLE, ZONE_RADIUS } from "./meadow-zone";
import { outlineOf } from "./outline";
import { encircles } from "./plant-ring";
import { caveStone, createRocks, nestStone } from "./rocks";
import { createSeasonGround } from "./season-ground";
import { createSteam } from "./steam";
import { isInTheWay, saplingShape, treeShape, type Sight } from "./sight";
import type { Season } from "./snow";
import { perchOf, turnOf } from "./tree-turn";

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
/** In the meadow no rocks lie further away than this, or they would show where the land of a player ends. */
const ROCKY = 19;
/** At the front, between the first trees and clear of their dwellers, where no crown hides it. */
const BANNER: Position = [-0.4, 0, 5.4];
const TAG_HEIGHT = 9.5;
/** An island nobody looks at closely moves this seldom, in milliseconds. */
const IDLE_PACE = 100;
/** What stands before a scene becomes this faint, within so many milliseconds. */
const [FAINT, VEIL_MS] = [0.1, 420];
/** Blades of grass rise out of the ground and sink back into it when somebody comes near or leaves. */
const BLADES_MS = 600;
/** Around every tree and animal, with room for where it goes and for its shadow. */
const AROUND = { tree: { up: 3, radius: 5 }, dweller: { up: 0.8, radius: 3.5 } };
/** Whoever has wings goes further, and up above the crown. */
const AROUND_WINGED = { up: 3.4, radius: 6.5 };
/** No crown is higher than this. */
const [CROWN_TOP, SAPLING_TOP] = [6.6, 1.8];
/** The banner and the cave as they may stand in the way. */
const bannerShape = { stem: 1.3, crown: 1.3, from: 0, height: 2.7 };
const caveShape = { stem: 1.8, crown: 1.8, from: 0, height: 2.6 };
/** What is being counted glows and jumps a few times; everything else steps back. */
const [GLOW, SHADE] = ["#ffb52e", 0.5];
const [HOPS, HOP_MS, HOP_HEIGHT] = [3, 520, 0.42];

/** Whoever is heard because it knocks on wood. */
const drums = (species: SpeciesId) => species === "great-spotted-woodpecker";

/** `bornAt` is "waiting" until the model has arrived. */
export type Item = {
  mesh: Mesh;
  moving: MovingMaterial;
  key: string;
  /** The tree itself, or the one it lives in. */
  tree: string;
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
  /** The other ants, gnats or butterflies of the same card. */
  crowd: Crowd | null;
  /** What a tree adds to the meadow; `from` is when it starts to spread. */
  grass: { mesh: Mesh; patch: Patch; countAt(grown: number): number; from: number | null } | null;
  /** After its place changed, it moves there from where it was. */
  shift: { from: Vector3; turn: number; since: number } | "due" | null;
  /** How much of it can be seen while it stands before a scene. */
  shown: number;
  /** Whether it was in the picture. */
  inPicture: boolean;
  leaves: LeafDetail;
  /** When it is heard, in milliseconds; "soon" until the next picture tells the time. */
  calling: { startsIn: number; lasts: number; from: number | null } | null;
  /** It looks at the camera for a moment; `from` is null until it has the time for it, and `turn` how far it turned last. */
  glancing: { from: number | null; turn: number | null } | null;
  /** When it was drawn last. */
  drawnAt: number;
  /** The light that calls a newcomer to life, and since when. */
  awakening: { light: Awakening; since: number | null } | null;
};

/** Where a camera on its way will be, and how much of the way is done, from 0 to 1. */
export type Ahead = { at: Vector3; done: number };
/** `isNear` lets grass and small animals come out, and `isSeen` tells whether the island is in the picture. */
export type Attention = { isNear: boolean; isSeen: boolean; ahead: Ahead | null };

/** A place for the camera and the point it looks at. */
export type View = { position: Vector3; target: Vector3 };

type IslandOptions = {
  name: string;
  biome: Biome;
  /** Decides the shape of the island. */
  seat: number;
  season: Season;
  environment: Environment;
  still: boolean;
  /** Models nearer than this show all their detail; it changes with the graphics settings. */
  closeUp: () => number;
  onLoaded: () => void;
};
export type Island = ReturnType<typeof createIsland>;

/** One player's forest with its ground, cave and banner. Everything in it uses the island's own map. */
export function createIsland({ name, biome, seat, season, environment, still, closeUp, onLoaded }: IslandOptions) {
  const group = new Group();
  // Nothing yet, but with all that a model has, or it would need shaders of its own.
  const waiting = new BufferGeometry();
  ["position", "normal", "color"].forEach((name) => waiting.setAttribute(name, new Float32BufferAttribute([], 3)));
  const isMeadow = environment === "meadow";
  const outline = isMeadow ? zoneOutline : outlineOf(seat);
  const { snow } = season;
  const ground = createGround(group, biome, outline, season, CAVE.position, !isMeadow);
  const rocks = createRocks(group, biome, outline, snow, isMeadow ? ROCKY : undefined);
  const litter = createLitter(group, snow, season.litter, still);
  const seasonGround = createSeasonGround(group, outline, season);
  const steam = createSteam(group, outline, season.steam);
  const blades = createMovingMaterial({ kind: "sway", amount: 0.05 }, 0.25, 0, season, undefined, "grass");
  blades.picture.side = FrontSide;
  const { banner, dispose: disposeBanner } = createBanner(name, biome);
  banner.position.set(...BANNER);
  const { tag, write: writePoints, dispose: disposeTag } = createNameTag(name, biome);
  tag.position.y = TAG_HEIGHT;
  // Not drawn; a click anywhere on the island hits it.
  const bounds = new Mesh(new CylinderGeometry(1, 1, 7, 24), new MeshBasicMaterial());
  bounds.position.y = 3.1;
  bounds.visible = false;
  group.add(banner, tag, bounds);

  const rock = caveStone(snow);
  const cave = new Mesh(waiting, rock);
  cave.castShadow = true;
  cave.receiveShadow = true;
  cave.position.set(...CAVE.position);
  cave.rotation.y = CAVE.rotation;
  group.add(cave);
  const eyes = createEyes(cave);
  const { den, dispose: disposeDen } = createDen(biome.soil);
  den.position.copy(cave.position);
  den.rotation.copy(cave.rotation);
  group.add(den);
  const cobble = nestStone(snow);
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
  /** Whether the forest was shown before, so that whoever comes now is new to it. */
  let [known, shownBefore] = [false, false];
  /** The hole of the card that brings the next animal. */
  let hole: Vector3 | null = null;
  /** Where the next tree may stand, while the player is choosing. */
  let marked: Position[] = [];
  let tended = true;
  /** How far the blades of grass have come out of the ground, and since when. */
  let blade: { height: number; at: number } | null = null;
  /** Where the camera will be when it arrives; null while nobody flies. */
  let ahead: Ahead | null = null;
  let caveIsClose = false;
  let updatedAt = -Infinity;
  /** How much of the models can be seen; the ground and its grass always stay. */
  let presence = 1;
  /** What everybody looks at, and which trees stand before it. */
  let sight: Sight | null = null;
  let inTheWay: ReadonlySet<string> = new Set();
  let veiledAt: number | null = null;
  const signs = { banner: 1, cave: 1 };
  const around = new Sphere();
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

  function fadeItem({ mesh, moving, crowd, shown }: Pick<Item, "mesh" | "moving" | "crowd" | "shown">) {
    mesh.visible = presence > 0;
    fadeMaterial(moving.picture, presence * shown, true);
    if (crowd) {
      fadeMaterial(crowd.moving.picture, presence * shown, true);
    }
  }

  function findObstacles() {
    const seen = sight;
    const hides = (x: number, z: number, shape: typeof treeShape) => seen !== null && isInTheWay({ x, z, ...shape }, seen);
    inTheWay = new Set([
      ...trees.filter(({ id, position: [x, , z], face }) => id !== seen?.own && hides(x, z, face ? treeShape : saplingShape)).map(({ id }) => id),
      ...(hides(BANNER[0], BANNER[2], bannerShape) ? ["banner"] : []),
      ...(hides(CAVE.position[0], CAVE.position[2], caveShape) ? ["cave"] : [])
    ]);
  }

  /** Lets whatever stands before a scene become faint, together with who lives there, and brings it back afterwards. */
  function veil(now: number) {
    const step = still ? 1 : (now - (veiledAt ?? now)) / VEIL_MS;
    const next = (shown: number, name: string) => (inTheWay.has(name) ? Math.max(FAINT, shown - step) : Math.min(1, shown + step));
    let isChanging = false;
    for (const item of items.values()) {
      const shown = next(item.shown, item.tree);
      if (shown !== item.shown) {
        item.shown = shown;
        fadeItem(item);
      }
      isChanging ||= shown !== (inTheWay.has(item.tree) ? FAINT : 1);
    }
    for (const [name, sign] of [["banner", banner], ["cave", cave]] as const) {
      const shown = next(signs[name], name);
      if (shown !== signs[name]) {
        signs[name] = shown;
        fadeTo(sign, presence * shown);
      }
      isChanging ||= shown !== (inTheWay.has(name) ? FAINT : 1);
    }
    veiledAt = isChanging ? now : null;
  }

  /** Whether any of it, or of its shadow, may be in the picture. */
  function isSeen({ home, counted, motion }: Item, picture: Frustum): boolean {
    const { up, radius } = counted === "trees" ? AROUND.tree : motion.kind === "perch" || motion.kind === "hover" ? AROUND_WINGED : AROUND.dweller;
    around.center.set(home[0], home[1] + up, home[2]);
    around.radius = radius;
    return picture.intersectsSphere(around);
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

  /** How it bends for its call, and how much its own life stands still meanwhile, from 0 to 1. */
  function callOf(item: Item, now: number): { limbs: Partial<Limbs>; held: number } | null {
    if (!item.calling || still || !item.arrived) {
      return null;
    }
    item.calling.from ??= now + item.calling.startsIn * 1000;
    const since = (now - item.calling.from) / 1000;
    const { lasts } = item.calling;
    if (since > lasts + HOWL.sinks) {
      item.calling = null;
      return null;
    }
    if (item.face && drums(item.face.species)) {
      // It does not fly away before it is done, and never begins on its way.
      return item.airborne ? null : { limbs: peckAt(since), held: 1 };
    }
    const howl = howlAt(since, lasts);
    return { limbs: { howl }, held: howl };
  }

  /** How far it looks at the camera now, from 0 to 1. Nobody does it in the air or in the middle of a hop. */
  function glanceOf(item: Item, now: number, own: Pose): number {
    const { glancing, motion } = item;
    if (!glancing || still || !item.arrived) {
      return 0;
    }
    if (glancing.from === null) {
      if (item.calling || own.airborne || (motion.kind === "hop" && (own.limbs.stretch !== 0 || own.limbs.hind !== 0))) {
        return 0;
      }
      glancing.from = now;
    }
    const since = (now - glancing.from) / 1000;
    if (since >= GLANCE_SECONDS) {
      item.glancing = null;
      return 0;
    }
    return glanceAt(since);
  }

  /** Turns it so that one of its eyes faces the camera, with its head as far as that goes. */
  function lookBack({ glancing, face, mesh, place }: Item, current: Pose, heading: number, share: number, eye: Vector3): { pose: Pose; heading: number } {
    const gaze = face && gazeOf[face.species];
    if (!glancing || !gaze || share === 0) {
      return { pose: current, heading };
    }
    const to = eye.clone().sub(mesh.position);
    const angle = Math.atan2(-to.z, to.x) - heading;
    // Once it has chosen a side it stays with it, also when the camera is moved.
    const turn = turnTowards(angle, gaze.aside);
    glancing.turn = glancing.turn === null ? turn : glancing.turn + wrapped(turn - glancing.turn);
    // Up on a branch there is not much room to turn around.
    const { neck, body } = sharedTurn(glancing.turn, gaze.most, place.height > 0.5 ? 0.5 : Math.PI);
    const up = Math.max(-0.35, Math.min(0.5, Math.atan2(to.y - (gaze.head?.[1] ?? 0.4), Math.hypot(to.x, to.z)))) * Math.cos(gaze.aside);
    const { limbs, stride, strideAt } = current;
    const rest = 1 - share;
    const stepping = body === 0 ? 0 : Math.min(1, Math.abs(body)) * Math.sin(share * Math.PI) * 0.5;
    return {
      heading: heading + body * share,
      pose: {
        ...current,
        stride: Math.max(stride, stepping),
        strideAt: strideAt + share * Math.PI * 2 * Math.ceil(Math.abs(body)),
        // The head turns the other way around than the whole animal does, because the model is measured from its front to its side.
        limbs: { ...limbs, look: limbs.look * rest - neck * share, nod: limbs.nod * rest + up * share, lean: limbs.lean * rest, knock: limbs.knock * rest, croak: limbs.croak * rest }
      }
    };
  }

  /** Puts an item where it is at this moment and returns whether its model is here. */
  function animate(item: Item, now: number, started: number, eye: Vector3): boolean {
    const { mesh, moving, motion, place, home, rotation } = item;
    const { position } = mesh;
    const close = item.leaves.aim({ isWatched: item.inPicture && item.shown > FAINT, distance: eye.distanceTo(position), closeUp: closeUp(), flight: ahead && { distance: ahead.at.distanceTo(position), done: ahead.done } });
    const look = lookOf(item.face?.species ?? null, item.key, close, onLoaded, item.airborne);
    if (!look) {
      return false;
    }
    moving.detail(item.leaves.show(now, look.geometry.hasAttribute("aLight")));
    mesh.geometry = look.geometry;
    moving.dress(look.smooth);
    if (item.bornAt === "waiting") {
      item.bornAt = now + item.delay + Math.min(started * ARRIVE_STAGGER_MS, 1800);
      if (item.counted === "trees") {
        litter.start(item.key, (item.bornAt - now) / 1000);
      }
    }
    // Whatever was there before the player looked does not arrive again.
    const age = Math.max(0, (now - item.bornAt) / 1000);
    const settled: Arrival = { pose: poseAt(motion, place, 0), across: 1, high: 1, grown: 1, done: true };
    const { pose, across, high, grown, done } = still || item.arrived ? settled : arrivalAt(motion, place, age);
    if (done && !item.arrived) {
      item.arrived = true;
      // From here on its own time counts from the moment it settled.
      item.bornAt = now;
    }
    const call = callOf(item, now);
    if (call) {
      // Whoever calls stands still, and goes on afterwards where it stopped.
      item.bornAt += Math.min(100, now - item.drawnAt) * call.held;
    }
    const ownNow = () => (done && !still ? poseAt(motion, place, Math.max(0, now - (item.bornAt as number)) / 1000) : pose);
    const glance = item.glancing ? glanceOf(item, now, ownNow()) : 0;
    if (item.glancing?.from != null) {
      // Walking comes to rest little by little; whoever sits just stays as it is.
      item.bornAt += Math.min(100, now - item.drawnAt) * (motion.kind === "walk" ? glance : 1);
    }
    item.drawnAt = now;
    const own = ownNow();
    const posed: Pose = call ? { ...own, stride: own.stride * (1 - call.held), limbs: { ...own.limbs, ...call.limbs } } : glance > 0 ? { ...own, stride: own.stride * (1 - glance) } : own;
    const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
    const target = new Vector3(home[0] + posed.out * cos + posed.aside * sin, home[1] + posed.up + hopOf(item.counted, now, place.seed), home[2] - posed.out * sin + posed.aside * cos);
    let heading = hunt(item, target, rotation + posed.turn, now);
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
    const { pose: current, heading: turned } = lookBack(item, posed, heading, glance, eye);
    heading = turned;
    mesh.rotation.set(0, heading, current.tilt);
    moving.turn(heading);
    mesh.scale.set(look.scale * across, look.scale * high, look.scale * across);
    moving.pose(current, look.spread);
    moving.grow(grown);
    item.airborne = current.airborne;
    if (item.crowd) {
      const member = item.face?.species === "wood-ant" ? memberLook("ant", onLoaded) : item.face?.species === "mole" ? memberLook("molehill", onLoaded) : look.geometry;
      item.crowd.update(member ?? waiting, look.scale, still ? 0 : now / 1000, member !== null && presence > 0 && tended && item.inPicture, {
        out: current.out,
        up: current.up,
        aside: current.aside,
        turn: heading - rotation,
        tilt: current.tilt,
        since: !item.arrived ? null : still ? 0 : Math.max(0, now - item.bornAt) / 1000,
        coming: Math.min(1, age / arrivalTime(motion)),
        place
      });
    }
    awaken(item, now);
    return true;
  }

  /** Lets a newcomer begin as light, which then leaves it. */
  function awaken(item: Item, now: number) {
    const { awakening, moving, crowd, mesh, bornAt, shown } = item;
    if (!awakening || bornAt === "waiting") {
      return;
    }
    awakening.since ??= bornAt;
    const age = Math.max(0, now - awakening.since);
    const { geometry, scale } = mesh;
    if (!geometry.boundingBox) {
      geometry.computeBoundingBox();
    }
    const { min, max } = geometry.boundingBox!;
    const reach = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * scale.x * 0.5;
    // Whoever digs is awaited above the ground.
    const at = mesh.position.clone().setY(Math.max(0.15, mesh.position.y + ((min.y + max.y) / 2) * scale.y));
    awakening.light.update(age, at, Math.min(1.3, Math.max(crowd ? 0.75 : 0.45, reach)), presence * shown);
    const share = lightAt(age);
    moving.awake(share);
    crowd?.moving.awake(share);
    if (age >= AWAKENING.ends) {
      awakening.light.dispose();
      item.awakening = null;
    }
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

  /** The ground closes while the cards lie on it, because there is no rock around the hole then. */
  function openDen() {
    const size = cave.geometry === waiting ? 0 : caveIs * presence;
    den.visible = size > 0;
    ground.dig(CAVE.position[0], CAVE.position[2], CAVE.rotation, size);
  }

  function showCave(now: number, eye: Vector3) {
    caveIsClose = (ahead?.at ?? eye).distanceTo(cave.position) < closeUp() || (caveIsClose && ahead !== null && closeUp() > 0);
    const model = caveLook(caveIsClose, onLoaded);
    if (model) {
      cave.geometry = model;
    }
    cave.position.y = CAVE.position[1] + hopOf("cave", now, 0);
    const passed = Math.max(0, now - (shownAt ?? now));
    shownAt = now;
    const goal = caveSize(caveCards);
    caveIs = settled || still || Math.abs(goal - caveIs) < 0.001 ? goal : caveIs + (goal - caveIs) * (1 - Math.exp((-3 * passed) / CAVE_GROWS));
    cave.scale.setScalar(caveIs);
    den.scale.setScalar(caveIs);
    openDen();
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

  function add(key: string, tree: string, face: CardFace | null, counted: ScoreGroup, motion: Motion, place: Place, home: Position, plantHeight: number, delay: number): Item {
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
    const crowd = face && createCrowd(face.species, mesh, place.seed);
    lightItem({ moving, crowd, counted });
    fadeItem({ mesh, moving, crowd, shown: 1 });
    // Trees grow, everything else is called to life.
    const light = known && !settled && !still && counted !== "trees" ? createAwakening(hole ?? new Vector3(home[0], 0, home[2])) : null;
    if (light) {
      group.add(light.group);
    }
    return { mesh, moving, crowd, key, tree, face, counted, motion, place, home, rotation: 0, delay, bornAt: "waiting", arrived: settled, airborne: false, grass: null, shift: null, shown: 1, inPicture: true, leaves: createLeafDetail(still), calling: null, glancing: null, drawnAt: 0, awakening: light && { light, since: null } };
  }

  function remove(item: Item) {
    group.remove(item.mesh);
    item.moving.dispose();
    item.crowd?.dispose();
    item.awakening?.light.dispose();
    if (item.grass) {
      group.remove(item.grass.mesh);
      item.grass.mesh.geometry.dispose();
    }
  }

  /** `patches` are those of this tree and of all trees before it. */
  function placeTree(tree: PlacedTree, patches: Patch[]): Item {
    const motion = tree.face ? motions[tree.face.species] : saplingMotion;
    const item = items.get(tree.id) ?? add(tree.id, tree.id, tree.face, "trees", motion, { room: { out: 0, aside: 0 }, height: 0, seed: seedOf(tree.id) }, tree.position, tree.face ? 6 : 1.7, 0);
    if (!item.grass) {
      const { geometry, countAt } = bladesOf(patches, biome.grass);
      const mesh = new Mesh(geometry, blades.picture);
      mesh.name = `grass-${tree.id}`;
      mesh.receiveShadow = true;
      mesh.visible = tended;
      mesh.scale.y = Math.max(0.001, blade?.height ?? 1);
      geometry.setDrawRange(0, 0);
      item.grass = { mesh, patch: { ...patches[patches.length - 1], grown: 0 }, countAt, from: settled ? -Infinity : null };
      group.add(mesh);
    }
    item.rotation = turnOf(tree.id, tree.position, tree.face === null);
    return item;
  }

  function placeDweller(tree: PlacedTree, { key, side, face, position: placed, rotation: placedTurn, room, aloft }: PlacedDweller, isNewTree: boolean): Item {
    // Whoever sits in the tree goes where its branch is; all others stay on the side that their card is on.
    const turn = side === "top" ? perchOf(turnOf(tree.id, tree.position, tree.face === null), tree.face === null) : 0;
    const position = new Vector3(...placed).applyAxisAngle(UP, turn).toArray();
    const rotation = placedTurn + turn;
    const place = { room, height: position[1], seed: seedOf(key), tree: { away: Math.hypot(placed[0], placed[2]), top: tree.face ? CROWN_TOP : SAPLING_TOP } };
    // What grows all around the trunk stands where the tree does.
    const [x, z] = encircles(face.species) ? [0, 0] : [position[0], position[2]];
    const home: Position = [tree.position[0] + x, position[1], tree.position[2] + z];
    const item = items.get(key) ?? add(key, tree.id, face, groupOfSide[side], aloft ? fluttering : motions[face.species], place, home, 0.9, isNewTree ? DWELLER_DELAY_MS : 0);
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
    // The first picture of a forest is not full of newcomers.
    known = shownBefore;
    shownBefore = true;
    const wanted = new Map<string, Item>();
    const patches = patchesFor(forest.map(({ position: [x, , z] }) => ({ x, z })));
    const hasNewcomer = forest.some(({ dwellers }) => dwellers.some(({ key }) => !items.has(key)));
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
    if (hasNewcomer) {
      hole = null;
    }
    caveCards = caveCount;
    findObstacles();
    paintMeadow();
    layNests();
    litter.show(trees, calm);
    radius = isMeadow ? ZONE_RADIUS : Math.max(reach, Math.max(Math.hypot(CAVE.position[0], CAVE.position[2]), ...forest.map(({ position: [x, , z] }) => Math.hypot(x, z))) + MARGIN);
    ground.resize(radius);
    rocks.show(trees, radius);
    seasonGround.show({ trees, radius });
    steam.show({ trees, radius });
    const { x, z, radius: wide } = heart();
    bounds.position.set(x, 3.1, z);
    bounds.scale.set(wide, 1, wide);
    bounds.updateMatrixWorld();
  }

  /** The largest circle of bare ground: a whole island, or the middle of a player's land in the meadow. */
  const heart = () => (isMeadow ? ZONE_MIDDLE : { x: 0, z: 0, radius });

  /** The circle that needs shadows. In the meadow a forest covers only a part of its land. */
  function shaded(): { x: number; z: number; radius: number } {
    if (!isMeadow) {
      return heart();
    }
    const places = [[0, 0, 0], CAVE.position, ...trees.map(({ position }) => position), ...marked];
    const [xs, zs] = [places.map(([x]) => x), places.map(([, , z]) => z)];
    const [x, z] = [xs, zs].map((all) => (Math.min(...all) + Math.max(...all)) / 2);
    return { x, z, radius: Math.max(...places.map((place) => Math.hypot(place[0] - x, place[2] - z))) + MARGIN };
  }

  /** Out of the picture the blades change at once, because nobody can see them grow. */
  function raiseBlades(now: number, isNear: boolean, isSeen: boolean) {
    const [goal, before] = [isNear ? 1 : 0, blade?.height];
    const step = blade && isSeen && !still ? (now - blade.at) / BLADES_MS : 1;
    const height = before === undefined ? goal : before + Math.max(-step, Math.min(step, goal - before));
    blade = { height, at: now };
    const isOut = isSeen && height > 0;
    if (height !== before || isOut !== tended) {
      items.forEach(({ grass }) => {
        if (grass) {
          grass.mesh.visible = isOut;
          grass.mesh.scale.y = Math.max(0.001, height);
        }
      });
    }
    if (isOut !== tended) {
      tended = isOut;
      updatedAt = -Infinity;
    }
  }

  /** `eye`, `ahead` and `picture` are where the camera is and will be, and what it sees, on the island's own map. An island that nobody is near is only seen from afar. */
  function update(now: number, eye: Vector3, attention: Attention, picture: Frustum) {
    ahead = attention.ahead;
    raiseBlades(now, attention.isNear, attention.isSeen);
    // The season reaches an island whether or not anybody is near it.
    litter.tend(tended);
    seasonGround.update();
    steam.update(presence);
    veil(now);
    if (!tended && !lit && now - updatedAt < IDLE_PACE && [...items.values()].every(({ arrived }) => arrived)) {
      return;
    }
    updatedAt = now;
    let started = 0;
    let spreading = false;
    for (const item of items.values()) {
      const isNew = item.bornAt === "waiting";
      const wasInPicture = item.inPicture;
      item.inPicture = isSeen(item, picture);
      // Who is out of the picture and has nothing to do rests, in a simple shape that is quick to draw a shadow for.
      if (!item.inPicture && !wasInPicture && item.arrived && !item.shift && !item.awakening && !lit && (!item.grass || item.grass.patch.grown === 1)) {
        continue;
      }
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
    soil: biome.soil,
    items,
    bounds,
    tag,
    show,
    showTag,
    writePoints,
    update,
    view,
    /** An animal is heard from now on, or in a moment. Only a wolf shows it so far. */
    call(key: string, startsIn: number, lasts: number) {
      const item = items.get(key);
      if (item?.face && (throatOf[item.face.species] || drums(item.face.species))) {
        item.calling = { startsIn, lasts, from: null };
      }
    },
    /** An animal that uses its eyes looks at the camera for a moment, as soon as it can. */
    glance(key: string) {
      const item = items.get(key);
      if (item?.face && gazeOf[item.face.species] && !still) {
        item.glancing = { from: null, turn: null };
      }
    },
    /** Whether it is on its wings, or still on its way here. */
    flies(key: string): boolean {
      const item = items.get(key);
      return item !== undefined && (item.airborne || !item.arrived);
    },
    /** Of the ground the forest needs; capes reach further. */
    radius: () => radius,
    heart,
    shaded,
    /** Within which all trees and the cave stand. */
    forestRadius: () => Math.max(Math.hypot(CAVE.position[0], CAVE.position[2]), ...trees.map(({ position: [x, , z] }) => Math.hypot(x, z))) + 2,
    /** Makes sure that these spots are in every view of the island. */
    mark(spots: number[]) {
      marked = spots.map((spot) => {
        const [x, z] = placeOf(spot);
        return [x, 0, z];
      });
    },
    /** Clears the view of what everybody looks at, on the island's own map; null brings everything back. */
    clearView(next: Sight | null) {
      sight = next;
      findObstacles();
    },
    /** Points out what is being counted; null for nothing. */
    highlight(group: ScoreGroup | null) {
      lit = group && { group, since: null };
      items.forEach(lightItem);
      light(cobble, "below");
      light(rock, "cave");
      updatedAt = -Infinity;
    },
    /** Asks for the detailed models that a camera at this place on the island's own map will need, so that none arrives after it. */
    prepare(from: Vector3) {
      items.forEach(({ face, key, home }) => {
        if (detailAt(from.distanceTo(around.center.set(...home)), closeUp()) > 0) {
          lookOf(face?.species ?? null, key, true, onLoaded);
        }
      });
    },
    /** The next animal comes from the card that is planted here, on the island's own map; null for a tree. */
    expect(from: Vector3 | null) {
      hole = from;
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
      fadeTo(banner, share * signs.banner);
      fadeTo(cave, share * signs.cave);
      openDen();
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
      disposeDen();
      rocks.dispose();
      litter.dispose();
      seasonGround.dispose();
      steam.dispose();
      nestStones?.dispose();
      cobble.dispose();
    }
  };
}

/** A number from 0 to 1 that belongs to a card, so it always moves in the same way. */
function seedOf(key: string): number {
  return [...key].reduce((sum, character) => (sum * 33 + character.charCodeAt(0)) % 9973, 17) / 9973;
}
