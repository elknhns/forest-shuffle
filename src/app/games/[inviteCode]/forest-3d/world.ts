import {
  ACESFilmicToneMapping,
  Frustum,
  HemisphereLight,
  Matrix4,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Camera
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { CardFace } from "../../../../game/engine/cards";
import type { ScoreGroup } from "../../../../game/engine/scoring";
import type { EventView } from "../../../../game/engine/events";
import { FIRST_ENVIRONMENT, ZONE, type Environment } from "../../../../game/engine/environment";
import { placeOf } from "../../../../game/engine/forest-spots";
import { CAVE, type PlacedTree } from "../../../../game/engine/forest-layout";
import { DEAL, dealtAt, endsGame, landingMs, leavesAt, MOST_CARDS, NEXT_CARD_MS, openingsOf, PLANTED, REDRAW, redrawnAt, ROW_CARDS, rowsOf, SHOW_AFTER_MS, SHOWN, slotsOf, STORM, TURN, WIND, WINTER, type Opening } from "../../../../game/scene-time";
import { createAir, gloomAfter, moodAt } from "./air";
import { berthsFor, type Berth } from "./archipelago";
import { biomeOf } from "./biomes";
import { crownOf, frameOf } from "./framing";
import { GLIDE_MS, createCameraRig, smooth } from "./camera";
import { turnAround } from "./sight";
import { createStacks } from "./cliffs";
import { createMeadow } from "./meadow-world";
import { zoneOutline, ZONE_RADIUS } from "./meadow-zone";
import { createFlakes } from "./flakes";
import { createFlyingCards, type Place, type Pose, type Step } from "./flying-cards";
import { createPlanting, pressed } from "./planting";
import { CARD } from "./card-picture";
import { levels, readGraphics, type Graphics, type Level } from "./graphics";
import { pullTowards, strainAt } from "./lens";
import { createIsland, type Island, type Item, type View } from "./island";
import { islandOf, MIDDLE } from "./middle";
import { createMiddleIsland, MIDDLE_RADIUS } from "./middle-island";
import { createPhotos } from "./photos";
import { createMist } from "./mist";
import { clock, parting } from "./moving-material";
import { WIDEST } from "./outline";
import { createAutoLevel, createPacer } from "./pacer";
import { createCover, createSeason, snowDepth, type Season } from "./snow";
import { createSpotMarks } from "./spot-marks";
import { createSunbeams } from "./sunbeams";
import { createSunlight } from "./sunlight";
import { warmUp } from "./warm-up";
import { blownAway } from "./wind";

/** Ground around the place of a next tree. */
const SPOT_MARGIN = 1.8;
/** From which side the camera looks at what is planted, and how near it comes. */
const VIEW_FROM = new Vector3(0.3, 0.42, 1);
const CLOSE = { tree: 17, dweller: 11 };
/**
 * With one animal or tree that the player pressed: how far from an animal, compared with its length, and never nearer or further than this;
 * from which height on a tree is in the picture, with some air around it; how long the camera takes to catch up, and how often it looks for what stands in the way.
 */
const VISIT = { away: 2.7, around: 1.35, room: 1.5, least: 1.9, group: 2.8, most: 7.5, filled: 0.95, lagMs: 200, haste: 6, clearMs: 200 };
/** How much around it has to be in plain sight. */
const PLAIN = { tree: 2.1, dweller: 1.5 };
/**
 * Where a card stands before it goes into the ground: this far from the trunk, on the side of the viewer.
 * Beside a tree it is small enough to fit below the leaves.
 */
/** How far a card that is planted leans back, so its picture can be seen from above. */
const LEANS = -0.22;
const STANDS = { tree: { away: 0.4, scale: 1 }, dweller: { away: 1.3, scale: 0.76 } };
/** Cards that go to the cave set off once the camera is on its way there. */
const [CAVE_AFTER_MS, CAVE_MS] = [500, 1150];
/** A card in a hand that nobody sees, or in the dark of the cave. */
const GONE = 0.02;
/** How much of the free height a shown card takes, and the room each one gets beside the others. */
const SHOWN_SIZE = { height: 0.42, width: 1.7, row: 2.55, twoRows: 0.7 };
/** One's own first cards, held at the bottom of the picture. */
const FAN = { width: 1.1, turn: 0.045, low: 0.3, across: 0.9 };
const FAN_LEAVES_MS = 260;
const LAST_WINTER = 3;
const UPRIGHT = new Vector3(0, 0, 1);
/** Where the low sun stands, seen from the middle of an island with a radius of 1. */
const LOW_SUN = new Vector3(-1, 0.68, 0.35);
/** Compared with the width of the shadow map. */
const SHADOW_BLUR = 3.5 / 2048;
/** Beyond this the mist would swallow the islands. */
const FURTHEST = 330;
/** The models take this long to fade, and the camera to rise above the ground behind the cards. */
const [FADE_MS, RISE_MS] = [600, 1000];
/** How much of the way to the nearest shore the picture shows from above. */
const FILLED = 0.92;
const SIGN_HEIGHT = 10;
// An island that makes room arrives together with the camera, which would otherwise be pushed on by the rest of the way.
const DRIFT_MS = GLIDE_MS;
const APPROACH_MS = 5200;
/** How far away a showcase begins and ends, compared with the view of the whole island. */
const APPROACH = { from: 3.4, to: 0.78 };
/** A showcase looks from lower down and above the trees, which leaves room for a title in the sky. */
const SHOWCASE = { height: 0.62, lift: 2.2 };
/** Whatever stands this near to the middle of a spot belongs to its tree; half the way to the next one. */
const TREE_REACH = 3;
const CLICK_TOLERANCE_PX = 6;
/** After a longer silence than this, nobody was looking and there is nothing to judge. */
const SILENCE_MS = 3000;
/** Tiny animals react to clicks this many pixels around them. */
const TINY_REACH_PX = { fine: 16, coarse: 26 };
const TINY = 0.75;
/** An island this near to the camera is fully alive, also when it is not the one being visited. */
const NEARBY = 22;
/** No tree or sign is higher above the ground. */
const ISLAND_HEIGHT = 12;
/** Between the camera and the hills of the meadow. */
const HEADROOM = 1.1;

/** One player's forest. The order of the islands is that of the seats. */
export type ShownForest = { id: string; name: string; trees: PlacedTree[]; caveCount: number; /** Null while points are hidden. */ points?: number | null; /** Where the next tree may stand. */ spots?: number[] };
/** How much of the picture is covered at each side, in pixels. */
export type Insets = { top: number; right: number; bottom: number; left: number };
/** Pictures a second, the level in use, and whether even the lowest one is slow. */
export type Pace = { rate: number; level: Level; struggling: boolean };
/** Something everybody watches: on whose island, and at which spot of it. */
export type Watched = { event: EventView; islandId: string; spot: number | null };
/** Where something is in the window. */
export type OnScreen = { left: number; top: number; width: number; height: number };
/** Whether everybody looks at the deck and the clearing for this. */
const isInMiddle = (event: EventView) => event.type === "draw" || event.type === "reveal" || event.type === "clear" || event.type === "winter" || event.type === "deal" || event.type === "redraw" || (event.type === "cave" && event.from === "clearing");
const isTreeEvent = (event: EventView) => event.type === "plant" && (event.as === "tree" || event.as === "sapling");
/** An island and where it lies; it drifts when a growing neighbour needs room. */
type Moored = { name: string; points: number | null; island: Island; season: Season; berth: Berth; /** Close enough for its grass and small animals. */ near: boolean; drift: { x: number; z: number; since: number | null } | null };

export type ForestWorld = {
  /**
   * Shows every player's island and visits one of them, or `MIDDLE`. The cards in the middle face `homeId`; only what is new arrives. Visiting another one flies there.
   * The camera backs away as the visited forest grows, unless the player moved the camera. The code of the `game` decides who has which colours.
   */
  show(forests: ShownForest[], visitedId: string, homeId?: string, game?: string): void;
  /** What lies in the middle. `deckCount` is null before the game; with `open`, golden rims show what may be taken. */
  table(clearing: string[], deckCount: number | null, open: boolean | string): void;
  /** Marks what the player picked so far, "deck" for every card from there. */
  pick(cards: string[]): void;
  /** Centres every view in the part of the picture that nothing covers. */
  frame(insets: Insets): void;
  /** Shows where the player may plant a tree on their own island; null for nowhere. `full` are trees without room, which can still be pointed at. */
  markSpots(spots: number[] | null, chosen: number | null, full?: number[]): void;
  /** Tells from where in the window one of the player's cards leaves their hand, so that it goes on from there. */
  leave(cardId: string, from: OnScreen): void;
  /** The marked spot nearest to this point of the window, a full tree right there, or null beyond the ground of the own island. */
  spotAt(clientX: number, clientY: number): number | null;
  /** Where an animal is, as somebody hears it who stands at the camera: from -1 at the left to 1 at the right, and from 0 far away to 1 close by. */
  hear(islandId: string, dwellerId: string): { pan: number; near: number; flies: boolean } | null;
  /** An animal is about to be heard: it starts in `startsIn` seconds and calls for `lasts`. Whoever can, raises its head or drums for it. */
  call(islandId: string, dwellerId: string, startsIn: number, lasts: number): void;
  /** Takes the camera to what happens and holds it there. Resolves after `ms`, also while nothing is drawn. */
  watch(watched: Watched, ms: number): Promise<void>;
  /** Stays where the last scene was, because the same player goes on; the viewer may look around meanwhile. */
  linger(): void;
  /** After the last scene the player gets the camera back, where it was. */
  endWatch(): void;
  /** Holds the camera above every island, or on one of them, while points are counted. Null gives it back. */
  overview(at: "all" | { islandId: string } | null): void;
  /** Points out what is being counted, with what each island gets for it. */
  highlight(group: ScoreGroup | null, gains?: Record<string, string>): void;
  /** Lets winter come, from the middle outwards; with `calm` it is simply there. */
  winter(stage: number, options?: { calm?: boolean }): void;
  /** Brings spring to the forests of the winners and the deepest snow to all others. Null takes both back. */
  bloom(islandIds: string[] | null): void;
  /** Changes how the world is drawn, without building anything again. */
  graphics(settings: Omit<Graphics, "movesIn3d">): void;
  /** Lets the sun break through the clouds above one island; null for none. Winners have it for themselves. */
  shine(islandId: string | null): void;
  /** Leaves the animal or tree that the player pressed, and takes the camera back to where it was. */
  letGo(): void;
  /** Rises above the ground, where only the models fade, and rests there for as long as the cards lie on it. The player cannot move the camera meanwhile. */
  lookDown(on: boolean): void;
  dispose(): void;
};
/** A forest to look at only: the camera comes out of the mist and then sways in front of it. */
export type Showcase = { onReady: () => void };
type Handlers = {
  /** The camera goes to an animal or a tree and stays with it; null once it has left. */
  onPick: (face: CardFace | null) => void;
  onVisit: (playerId: string) => void;
  /** After the first picture that has every model of the visited island. */
  onReady?: () => void;
  /** The deck or a card of the clearing. */
  onTake?: (card: "deck" | string) => void;
  /** A place on the ground, while spots are marked. */
  onSpot?: (spot: number) => void;
  /** About once a second, while the world is moving. */
  onPace?: (pace: Pace) => void;
  /** The device took the 3D picture away. */
  onLost?: () => void;
};

/** Owns everything three.js. Throws when the browser cannot create a WebGL context. */
export function createForestWorld(container: HTMLElement, { onPick, onVisit, onReady, onTake, onSpot, onPace, onLost }: Handlers, showcase?: Showcase, environment: Environment = FIRST_ENVIRONMENT): ForestWorld {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.7;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Shadows are redrawn at their own, slower pace.
  renderer.shadowMap.autoUpdate = false;
  container.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 4;
  controls.maxDistance = 110;
  controls.enabled = !showcase;
  controls.screenSpacePanning = false;

  const sunlight = createSunlight(scene, litAt);
  const { sun } = sunlight;
  const sky = new HemisphereLight();
  scene.add(sky);
  const air = createAir(scene, environment);

  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const device = coarse ? "coarse" : "fine";
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMeadow = environment === "meadow";
  const mist = isMeadow ? null : createMist(scene);
  const beams = createSunbeams(scene, litAt);
  let playing: string | null = null;
  /** Snow on the rocks in the canyon, on the island in the middle, and how much of the dusk is gone. */
  const [rocks, centreSnow, gloom] = [createCover(), createCover(), createCover()];
  let paintedGloom: number | null = null;
  const flakes = createFlakes(scene);
  const stacks = isMeadow ? null : createStacks(scene, rocks.snow);
  const meadow = isMeadow ? createMeadow(scene, { snow: rocks.snow, coarse, still }) : null;
  const berths = new Map<string, Moored>();
  const rig = createCameraRig(camera, controls, { still, onMove: requestRender });
  const middle = showcase ? null : createMiddleIsland(scene, centreSnow.snow, requestRender, environment);
  let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** How far the middle of what can be seen is from the middle of the picture, in pixels, and where that is going. */
  const middleAt = new Vector2();
  let recentring: { from: Vector2; to: Vector2; startedAt: number | null } | null = null;
  let focusId: string | null = null;
  let above = false;
  /** How much of the models can be seen: 1 in the 3D view, 0 behind the cards. */
  let presence = 1;
  let fadedAt: number | null = null;
  let ownId = "";
  let marked: number[] | null = null;
  let fullTrees: number[] = [];
  /** Where the cards were that the player has just let go of. */
  const leaving = new Map<string, OnScreen>();
  const marks = createSpotMarks();
  const flying = createFlyingCards(scene, requestRender);
  const planting = createPlanting();
  let staged: Watched | null = null;
  let stagedAt: number | null = null;
  /** The last storm hides everything, and the camera is already where the points are counted. */
  let covered = false;
  /** The scene of `staged` is over, and the next one is awaited. */
  let lingering = false;
  /** The card that everybody holds their breath for, and how much. */
  let strain: { at: Place; share: number } | null = null;
  /** While points are counted; no sign tells the total before its time. */
  let survey: { islandId: string | null; gains: Record<string, string> | null } | null = null;
  /** The animal or tree that the camera stays with, and the point that it looks at. */
  let visited: { islandId: string; key: string; at: Vector3; now: number | null; clearedAt: number; isMet: boolean } | null = null;
  let stage = 0;
  let blooming: string[] | null = null;
  let frame = 0;
  let disposed = false;
  let ready = false;
  /** Shaders for what is still to come, from the first picture on. */
  let warm: ReturnType<typeof warmUp> | null = null;
  let visible = true;
  const pacer = createPacer();
  const auto = createAutoLevel(coarse ? "medium" : "high");
  const lowest = createAutoLevel("low");
  let settings = readGraphics(coarse);
  let level: Level = "high";
  let pacedAt: number | null = null;
  /** A canvas that changed its size is empty, so the next picture cannot wait for its turn. */
  let owed = true;
  /** The camera is on its way to something else. */
  let travelling = false;
  let tour: { view: View; since: number | null; at: number } | null = null;

  const photos = createPhotos(renderer, () => requestRender());

  function requestRender() {
    if (!disposed) {
      frame ||= requestAnimationFrame(render);
    }
  }

  function setLevel(next: Level) {
    level = next;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, levels[level].pixels));
    // Clouds blur the edge of a shadow, equally wide at every level.
    sunlight.refine(levels[level].shadowMap, SHADOW_BLUR * levels[level].shadowMap);
    mist?.layer(levels[level].veils);
    photos.want(levels[level].photos);
    owed = true;
    fall();
  }

  /** Once a second: tells how it goes, and lets Auto find another level. */
  function judge(now: number) {
    pacedAt ??= now;
    const silence = now - pacedAt;
    if (silence < 1000) {
      return;
    }
    pacedAt = now;
    const calm = ready && !still && !above && !travelling && !rig.isLocked() && silence < SILENCE_MS && [...berths.values()].every(({ island }) => island.isLoaded());
    const judged = settings.quality === "auto" ? auto : lowest;
    const best = judged.measure(pacer.rate(), settings.frameRate ?? 60, now, calm);
    if (settings.quality === "auto" && best !== level) {
      setLevel(best);
    }
    onPace?.({ rate: Math.round(pacer.rate()), level, struggling: level === "low" && judged.isStruggling() });
  }

  /** Once it is known who won, all other forests lie under the snow of the last winter. */
  const stageNow = () => (blooming ? snowDepth.length - 1 : stage);

  function letItSnow(calm: boolean) {
    const everywhere = snowDepth[stageNow()];
    const furthest = Math.max(1, ...[...berths.values()].map(({ berth }) => Math.hypot(berth.x, berth.z)));
    const now = calm || still || above;
    centreSnow.turn(everywhere, 0, now);
    rocks.turn(everywhere, 0.5, now);
    // The dusk is back as soon as somebody has won.
    gloom.turn(blooming ? 0 : gloomAfter[stageNow()], 0, now);
    berths.forEach(({ berth, season }, id) => season.turn(stageNow(), blooming?.includes(id) ?? false, Math.hypot(berth.x, berth.z) / furthest, now));
    container.dataset.winter = String(stageNow());
    fall();
    requestRender();
  }

  function fall() {
    const heavy = stage > 1 ? 1 : 0;
    flakes.fall(still || above || blooming || stage === 0 ? 0 : levels[level].flakes[heavy], stage, renderer.domElement.height);
  }

  function weather(now: number) {
    [rocks, centreSnow, gloom, ...[...berths.values()].map(({ season }) => season)].forEach((cover) => cover.update(now));
    if (paintedGloom !== gloom.snow.value) {
      paintedGloom = gloom.snow.value;
      const mood = moodAt(paintedGloom, environment);
      sun.color.copy(mood.colors.sun);
      sun.intensity = mood.sunStrength;
      sky.color.copy(mood.colors.sky);
      sky.groundColor.copy(mood.colors.soil);
      sky.intensity = mood.skyStrength;
      air.paint(mood);
    }
  }

  /** Lets the models come or go; returns whether that still takes a while. */
  function fade(now: number): boolean {
    const goal = above ? 0 : 1;
    if (presence === goal) {
      fadedAt = null;
      return false;
    }
    const step = still ? 1 : (now - (fadedAt ?? now)) / FADE_MS;
    fadedAt = now;
    presence = above ? Math.max(goal, presence - step) : Math.min(goal, presence + step);
    berths.forEach(({ island }) => island.fade(presence));
    middle?.fade(presence);
    marks.group.visible = presence === 1;
    return presence !== goal;
  }

  /** The part of the picture that nothing covers, as the opening of a smaller camera. */
  function opening(): { fov: number; aspect: number } {
    const { clientWidth: width, clientHeight: height } = container;
    const [free, high] = [Math.max(80, width - insets.left - insets.right), Math.max(80, height - insets.top - insets.bottom)];
    if (width <= 0 || height <= 0) {
      return { fov: camera.fov, aspect: camera.aspect };
    }
    const slope = Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, high / height);
    return { fov: (Math.atan(slope) * 360) / Math.PI, aspect: Math.min(free, width) / Math.min(high, height) };
  }

  /** While the camera flies, the middle of the picture moves along with it instead of jumping. */
  function recentre(now: number) {
    if (recentring) {
      recentring.startedAt ??= now;
      const progress = Math.min(1, (now - recentring.startedAt) / GLIDE_MS);
      middleAt.lerpVectors(recentring.from, recentring.to, smooth(progress));
      recentring = progress < 1 ? recentring : null;
      centre();
      requestRender();
    }
  }

  /** Moves the middle of the picture to the middle of what can be seen of it. */
  function centre() {
    const { clientWidth: width, clientHeight: height } = container;
    if (width > 0 && height > 0) {
      camera.setViewOffset(width, height, middleAt.x, middleAt.y, width, height);
    }
    camera.updateProjectionMatrix();
  }

  /** After the picture changed its shape, the whole island should still fit. */
  function settle() {
    if (focusId && !showcase) {
      rig.follow(viewOf(focusId));
    }
  }

  /** The showcase's camera: it follows the growing forest without ever jumping. */
  function sway(now: number) {
    const visited = berths.get(focusId ?? "");
    if (!showcase || !visited) {
      return;
    }
    const goal = viewOf(focusId!);
    goal.position.y = goal.target.y + (goal.position.y - goal.target.y) * SHOWCASE.height + SHOWCASE.lift;
    goal.target.y += SHOWCASE.lift;
    tour ??= { view: goal, since: null, at: now };
    const share = 1 - Math.exp((tour.at - now) / 1500);
    tour.view.position.lerp(goal.position, share);
    tour.view.target.lerp(goal.target, share);
    tour.at = now;
    if (tour.since === null && visited.island.isLoaded()) {
      tour.since = now;
      showcase.onReady();
    }
    const age = tour.since === null ? 0 : now - tour.since;
    const left = still ? 0 : (1 - Math.min(1, age / APPROACH_MS)) ** 3;
    const offset = tour.view.position.clone().sub(tour.view.target);
    offset.applyAxisAngle(new Vector3(0, 1, 0), still ? 0 : Math.sin(age / 14_000) * 0.55 - left * 0.5);
    offset.multiplyScalar(APPROACH.to + (APPROACH.from - APPROACH.to) * left);
    rig.jump({ position: tour.view.target.clone().add(offset), target: tour.view.target });
  }

  /** Moves islands towards their berths; the camera stays with the one it visits. */
  function drift(now: number) {
    let moved = false;
    for (const [id, moored] of berths) {
      if (!moored.drift) {
        continue;
      }
      const { island: { group }, berth, drift: { x, z } } = moored;
      moored.drift.since ??= now;
      const progress = still ? 1 : Math.min(1, (now - moored.drift.since) / DRIFT_MS);
      const before = group.position.clone();
      group.position.set(x + (berth.x - x) * smooth(progress), 0, z + (berth.z - z) * smooth(progress));
      group.updateMatrixWorld();
      moored.drift = progress < 1 ? moored.drift : null;
      moved = true;
      const step = group.position.clone().sub(before);
      if (id === focusId) {
        rig.shift(step);
      }
      // What everybody watches stays where it is in the picture.
      if (staged && !lingering && staged.islandId === id && isOnGround(staged)) {
        rig.accompany(step);
      }
    }
    if (moved) {
      lightUp();
    }
  }

  /** The island that is visited or watched, or the clearing. */
  function watchedId(): string {
    const id = staged ? (isInMiddle(staged.event) ? MIDDLE : staged.islandId) : survey?.islandId ?? focusId;
    return id !== null && berths.has(id) ? id : MIDDLE;
  }

  function litAt(id: string): { position: Vector3; radius: number } | null {
    const island = berths.get(id)?.island;
    if (island) {
      const { x, z, radius } = island.shaded();
      return { position: x === 0 && z === 0 ? island.group.position : island.group.localToWorld(new Vector3(x, 0, z)), radius };
    }
    return id === MIDDLE && middle ? { position: middle.group.position, radius: MIDDLE_RADIUS } : null;
  }

  const sunWay = () => LOW_SUN.clone().applyAxisAngle(new Vector3(0, 1, 0), heading());

  /** Lets the sun follow what is visited or watched. */
  function lightUp() {
    const towards = sunWay();
    air.aim(towards);
    sunlight.follow(watchedId(), towards);
  }

  const visitedItem = () => (visited ? berths.get(visited.islandId)?.island.items.get(visited.key) : undefined);

  /** The middle of an animal, or of what is to be seen of a tree, and how far away the camera sees all of it. */
  /** The direction to the camera from whatever it visits. */
  const viewFrom = () => VIEW_FROM.clone().applyAxisAngle(new Vector3(0, 1, 0), heading());

  function aimAt({ mesh, crowd, counted }: Item): { at: Vector3; away: number; reach: number } {
    const { geometry, scale } = mesh;
    if (!geometry.boundingBox) {
      geometry.computeBoundingBox();
    }
    const { min, max } = geometry.boundingBox!;
    const at = mesh.getWorldPosition(new Vector3());
    const { fov, aspect } = opening();
    const slope = Math.tan((fov * Math.PI) / 360);
    if (counted === "trees") {
      const wide = Math.max(max.x, -min.x, max.z, -min.z) * scale.x;
      // Its leaves almost touch the edges of what is free, whatever shape that has. The roots may lie below it.
      mesh.updateWorldMatrix(true, false);
      const crown = crownOf(geometry).map((leaf) => mesh.localToWorld(leaf.clone()));
      return { ...frameOf(crown, viewFrom(), { across: slope * aspect * VISIT.filled, up: slope * VISIT.filled }), reach: wide * 0.8 };
    }
    // Whoever digs is awaited above the ground.
    at.y = Math.max(0.12, at.y + ((min.y + max.y) / 2) * scale.y);
    const long = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * scale.x;
    // Without the wings, a bird is as near in flight as on its branch.
    const body = Math.max(max.x - min.x, max.y - min.y) * scale.x;
    const near = Math.min(VISIT.most, Math.max(crowd ? VISIT.group : VISIT.least, body * VISIT.away)) * Math.max(1, 0.62 / aspect);
    // In a low part of the picture it would otherwise be cut off.
    return { at, away: Math.max(near, (body * VISIT.around) / (2 * slope * Math.min(1, aspect))), reach: Math.max(0.5, long * 0.6) };
  }

  function approach(item: Item) {
    const { at, away } = aimAt(item);
    const from = viewFrom().setLength(away);
    // Whoever lives in or below a tree is seen from its own side of the trunk.
    const tree = [...(berths.get(visited?.islandId ?? "")?.island.items.values() ?? [])].find(({ counted, tree }) => counted === "trees" && tree === item.tree);
    if (tree && tree !== item) {
      const outwards = at.clone().sub(tree.mesh.getWorldPosition(new Vector3()));
      from.applyAxisAngle(new Vector3(0, 1, 0), turnAround(from, outwards));
    }
    if (visited) {
      // From here on the camera only follows what moves, and not the change of the picture as well.
      visited.at = at.clone();
    }
    rig.visit({ position: from.add(at), target: at });
  }

  function visitItem(islandId: string, item: Item) {
    const { at } = aimAt(item);
    visited = { islandId, key: item.key, at, now: null, clearedAt: -Infinity, isMet: false };
    approach(item);
    onPick(item.face);
    requestRender();
  }

  function letGo() {
    if (visited) {
      visited = null;
      clearView();
      rig.leave();
      onPick(null);
      requestRender();
    }
  }

  /** Goes along with what the player pressed, without every little hop of it. */
  function accompany(now: number) {
    if (!visited) {
      return;
    }
    const item = visitedItem();
    if (!item) {
      letGo();
      return;
    }
    const step = aimAt(item).at.sub(visited.at);
    // Whoever flies off is caught up with sooner.
    const lag = VISIT.lagMs / (1 + VISIT.haste * step.length());
    step.multiplyScalar(still ? 1 : 1 - Math.exp((visited.now === null ? 0 : visited.now - now) / lag));
    visited.now = now;
    if (step.length() > 1e-5) {
      visited.at.add(step);
      rig.accompany(step);
    }
    if (!visited.isMet && rig.done() === 1) {
      // The camera has arrived, and the animal notices it.
      visited.isMet = true;
      berths.get(visited.islandId)?.island.glance(visited.key);
    }
    if (now - visited.clearedAt > VISIT.clearMs) {
      visited.clearedAt = now;
      clearView();
    }
  }

  /** The leaves of the tree that an animal lives in open up before it, as the camera arrives. */
  function makeRoom() {
    const item = visitedItem();
    const seen = visited && item && item.counted !== "trees" ? visited.at : null;
    if (seen) {
      camera.updateMatrixWorld();
      const { x, y, z } = seen.clone().applyMatrix4(camera.matrixWorldInverse);
      parting.value.set(x, y, z, aimAt(item!).reach * VISIT.room * rig.done());
    } else {
      parting.value.w = 0;
    }
  }

  function render(now: number) {
    frame = 0;
    if (!pacer.isDue(now) && !owed) {
      requestRender();
      return;
    }
    owed = false;
    judge(now);
    clock.value = still ? 0 : (now / 1000) % 10_000;
    if (photos.update(now, still)) {
      requestRender();
    }
    drift(now);
    accompany(now);
    travelling = rig.update(now);
    recentre(now);
    if (travelling) {
      requestRender();
    }
    const fading = fade(now);
    const sliding = middle?.update(now, still) ?? false;
    weather(now);
    beams.shine(blooming ?? (playing === null ? [] : [playing]));
    if (beams.update(now, sunWay(), { presence, still }) && !still) {
      requestRender();
    }
    air.part(beams.gap(), camera.position, presence);
    stagedAt ??= now;
    // The storm takes the last cards with it, as soon as nobody can see it, and the camera rises behind it.
    if (staged?.event.type === "winter" && !covered && now - stagedAt >= STORM.whiteBy) {
      covered = true;
      flying.clear();
      hold();
    }
    flying.update(now, camera);
    if (presence === 0) {
      planting.clear();
    }
    if (planting.update(now, renderer.domElement.height)) {
      requestRender();
    }
    sway(now);
    middle?.showSign(seesMiddle());
    const relax = holdBreath(now);
    const sink = riseAboveGround();
    meadow?.update(now, camera.position, levels[level].grass, presence);
    camera.updateMatrixWorld();
    const seen = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const whole = new Frustum().setFromProjectionMatrix(seen);
    const isSeen = (id: string) => {
      const lit = litAt(id);
      return lit !== null && whole.intersectsSphere(new Sphere(lit.position.clone(), lit.radius * WIDEST + ISLAND_HEIGHT));
    };
    const watched = watchedId();
    const ahead = travelling ? rig.goal().position : null;
    for (const [id, moored] of berths) {
      const { island } = moored;
      const eye = island.group.worldToLocal(camera.position.clone());
      const picture = new Frustum().setFromProjectionMatrix(seen.clone().multiply(island.group.matrixWorld));
      // Where the camera goes is alive before it arrives, and where it comes from stays so until then.
      moored.near = id === focusId || id === watched || Math.hypot(eye.x, eye.z) < island.radius() + NEARBY || (travelling && moored.near);
      island.update(now, eye, { isNear: moored.near, isSeen: isSeen(id), ahead: ahead && { at: island.group.worldToLocal(ahead.clone()), done: rig.done() } }, picture);
      island.showTag(camera, !showcase && !visited && presence === 1 && (!staged || covered || staged.event.type === "draw") && !holdsBreath(now) && (survey ? survey.islandId === null : id !== focusId), 0.92 - (2 * insets.top) / Math.max(1, container.clientHeight));
    }
    if (sunlight.update(now, { isSeen, pace: levels[level].shadowMs, travelling, still, presence })) {
      renderer.shadowMap.needsUpdate = true;
    }
    air.look(camera.position.distanceTo(controls.target));
    makeRoom();
    renderer.render(scene, camera);
    prepare();
    // Whatever else asks for the camera sees it where the rig has put it.
    sink?.();
    relax?.();
    if (!ready && berths.get(focusId ?? "")?.island.isLoaded()) {
      ready = true;
      onReady?.();
    }
    // The forest is alive, so it goes on for as long as somebody can see it.
    // Behind the cards it rests, as soon as everything has found its place.
    if (!still && visible && (!above || travelling || fading || sliding || !ready || isUnderWay())) {
      requestRender();
    }
  }

  /** After the first picture, prepares everything that comes later. A showcase begins with all that it shows. */
  function prepare() {
    if (warm || showcase || berths.size === 0) {
      return;
    }
    const fadeAll = (share: number) => {
      berths.forEach(({ island }) => island.fade(share));
      middle?.fade(share);
    };
    // Whatever fades behind the cards needs other shaders while it does.
    warm = warmUp(renderer, scene, camera, (compile) => {
      fadeAll(0.5);
      compile();
      fadeAll(presence);
    });
  }

  /** Keeps the camera out of the hills of the meadow. Returns what puts it back. */
  function riseAboveGround(): (() => void) | null {
    const lowest = meadow ? meadow.heightAt(camera.position.x, camera.position.z) + HEADROOM : -Infinity;
    if (camera.position.y >= lowest) {
      return null;
    }
    const [position, turn] = [camera.position.clone(), camera.quaternion.clone()];
    camera.position.y = lowest;
    camera.lookAt(controls.target);
    return () => {
      camera.position.copy(position);
      camera.quaternion.copy(turn);
    };
  }

  /** Pulls the camera towards a card that may be the last winter; if it is, until the storm has covered it. Returns what lets go again. */
  function holdBreath(now: number): (() => void) | null {
    const age = now - (stagedAt ?? now);
    const strained = staged && !lingering && !still ? strainAt(staged.event, age) : null;
    if (strained) {
      strain = { at: showAt(strained.slot, strained.count), share: strained.share };
    } else if (staged?.event.type !== "winter" || age >= STORM.whiteBy) {
      strain = null;
    }
    if (!strain) {
      return null;
    }
    const { position } = typeof strain.at === "function" ? strain.at(camera) : strain.at;
    return pullTowards(camera, position, strain.share);
  }

  /** While a card may be the last winter, not even a name distracts from it. After the last one nothing comes back. */
  function holdsBreath(now: number): boolean {
    if (!staged || lingering || covered) {
      return false;
    }
    const age = now - (stagedAt ?? now);
    return staged.event.type === "winter" || openingsOf(staged.event).some(({ tense, winter, at, openAt }) => tense && age >= at && (age < openAt || winter === LAST_WINTER));
  }

  /** Whether the ground that the player sees still changes. */
  function isUnderWay(): boolean {
    const visited = berths.get(focusId ?? "");
    return Boolean(visited && (visited.drift || visited.season.isTurning() || !visited.island.isSettled())) || centreSnow.isTurning();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (width > 0 && height > 0) {
      camera.aspect = width / height;
      centre();
      renderer.setSize(width, height);
      fall();
      owed = true;
      // Turning a phone changes how far away the camera has to be to see the whole island.
      settle();
      requestRender();
    }
  }

  function show(forests: ShownForest[], visitedId: string, homeId = visitedId, game = "") {
    const isFirst = berths.size === 0;
    const flies = !isFirst && focusId !== visitedId;
    focusId = visitedId;
    for (const [id, { name, island }] of berths) {
      // A new name needs a new banner.
      if (!forests.some((forest) => forest.id === id && forest.name === name)) {
        scene.remove(island.group);
        island.dispose();
        berths.delete(id);
      }
    }
    const seasons: Season[] = [];
    const islands = forests.map(({ id, name, trees, caveCount, points = null, spots = [] }, seat) => {
      const known = berths.get(id)?.island;
      const season = berths.get(id)?.season ?? createSeason();
      if (!known) {
        season.turn(stageNow(), blooming?.includes(id) ?? false, 0, true);
      }
      const island = known ?? createIsland({ name, biome: biomeOf(seat, game, environment), seat, season, environment, still, closeUp: () => (presence > 0 ? levels[level].closeUp : 0), onLoaded: requestRender });
      // On opening the view, only the visited forest grows before the player's eyes.
      island.show(trees, caveCount, !known && (id !== visitedId || showcase !== undefined), Math.max(0, ...spots.map((spot) => Math.hypot(...placeOf(spot)))) + SPOT_MARGIN);
      island.writePoints(survey ? (survey.gains?.[id] ?? null) : points);
      if (showcase) {
        island.hideBanner();
      } else if (!known) {
        island.fade(presence);
      }
      seasons.push(season);
      return island;
    });
    berthsFor(islands.map((island) => island.radius()), middle ? MIDDLE_RADIUS : 0, isMeadow ? ZONE.home : undefined).forEach((berth, seat) => {
      const [{ id, name }, island] = [forests[seat], islands[seat]];
      const known = berths.get(id);
      const { group } = island;
      if (!known) {
        scene.add(group);
      }
      // An island drifts to its new berth; land in the meadow cannot.
      if (!known || isMeadow) {
        group.position.set(berth.x, 0, berth.z);
        group.rotation.y = berth.rotation;
      }
      const moves = Math.hypot(group.position.x - berth.x, group.position.z - berth.z) > 0.001;
      berths.set(id, { name, points: forests[seat].points ?? null, island, season: seasons[seat], berth, near: known?.near ?? false, drift: moves ? { x: group.position.x, z: group.position.z, since: null } : null });
      group.updateMatrixWorld();
    });
    ownId = berths.has(homeId) ? homeId : forests[0].id;
    if (flies) {
      letGo();
    }
    lightUp();
    if (showcase) {
      requestRender();
      return;
    }

    // Every player looks at the clearing from their own side, wherever they come from.
    middle?.turn(heading());
    if (meadow && middle) {
      const players = [...forests.entries()].map(([seat, { id, trees }]) => {
        const { berth, season } = berths.get(id)!;
        const { name, grass } = biomeOf(seat, game, environment);
        return { id, name, grass, x: berth.x, z: berth.z, turn: berth.rotation, radius: ZONE_RADIUS, outline: zoneOutline, snow: season.snow, spring: season.spring, trees: trees.map(({ position: [x, , z] }) => [x, z] as const) };
      });
      // The hill of the clearing turns to whoever looks, but the streams around it stay.
      meadow.show(players, { x: 0, z: 0, turn: 0, radius: MIDDLE_RADIUS, outline: () => WIDEST });
    }
    rig.setReach(Math.max(...[...berths.values()].map(({ island, berth }) => Math.hypot(berth.x, berth.z) + island.radius() * WIDEST)));
    const goal = viewOf(visitedId);
    // Whoever looks at the clearing will come home soon.
    new Set([ownId, visitedId]).forEach((id) => {
      const island = berths.get(id)?.island;
      island?.prepare(island.group.worldToLocal(groundViewOf(id).position));
    });
    if (isFirst) {
      rig.jump(goal);
    } else if (flies) {
      rig.fly(goal, above ? RISE_MS : undefined);
    } else {
      rig.follow(goal);
    }
    // The ground may have moved to make room for what was planted.
    hold();
    requestRender();
  }

  const seesMiddle = () => Math.hypot(controls.target.x, controls.target.z) < MIDDLE_RADIUS;

  /** Whatever stands between the camera and a new tree or animal steps back, for as long as nobody can look around it. */
  function clearView() {
    berths.forEach(({ island, berth }, id) => {
      const followed = visited?.islandId === id ? visitedItem() : undefined;
      if (visited && followed) {
        island.clearView({ eye: island.group.worldToLocal(rig.goal().position.clone()), focus: island.group.worldToLocal(visited.at.clone()), reach: aimAt(followed).reach, own: followed.tree });
        return;
      }
      if (!staged || lingering || above || staged.islandId !== id || staged.event.type !== "plant" || staged.spot === null) {
        island.clearView(null);
        return;
      }
      const { position, target } = goalOf(staged);
      const onIsland = (point: Vector3) => point.sub(island.group.position).applyAxisAngle(new Vector3(0, 1, 0), -berth.rotation);
      island.clearView({ eye: onIsland(position), focus: onIsland(target), reach: isTreeEvent(staged.event) ? PLAIN.tree : PLAIN.dweller });
    });
  }

  /** Keeps the camera with what everybody watches, wherever that is by now. */
  function hold() {
    clearView();
    if (staged) {
      if (covered) {
        rig.lock(viewOfAll());
        rig.jump(viewOfAll());
      } else if (staged.event.type === "winter") {
        // The card is still there to be seen, until the snow has covered it.
        rig.lock(rig.goal());
      } else if (!lingering) {
        rig.lock(goalOf(staged));
      }
    } else if (survey) {
      rig.lock(survey.islandId === null || !berths.has(survey.islandId) ? viewOfAll() : groundViewOf(survey.islandId));
    }
  }

  /** As near as every forest, with its sign above it, still fits; the player's own island is in front. */
  function viewOfAll(): View {
    const { fov, aspect } = opening();
    const slopeUp = Math.tan((fov * Math.PI) / 360);
    const turned = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize().applyAxisAngle(new Vector3(0, 1, 0), heading());
    const [back, right] = [turned(0, 0.8, 1), turned(1, 0, 0)];
    const up = back.clone().cross(right);
    const corners = [...berths.values()].flatMap(({ berth, island }) =>
      Array.from({ length: 8 }, (_, index) => {
        const angle = (index / 8) * Math.PI * 2;
        return new Vector3(berth.x + Math.cos(angle) * island.forestRadius(), index % 2 ? 0 : SIGN_HEIGHT, berth.z + Math.sin(angle) * island.forestRadius());
      })
    );
    const target = new Vector3();
    let distance = 0;
    // What is nearer looks larger, so the best aim is found step by step.
    for (let step = 0; step < 8; step += 1) {
      const seen = corners.map((corner) => {
        const from = corner.clone().sub(target);
        return { across: from.dot(right), high: from.dot(up), nearer: from.dot(back) };
      });
      distance = Math.min(FURTHEST, Math.max(...seen.map(({ across, high, nearer }) => nearer + Math.max(Math.abs(across) / (slopeUp * aspect), Math.abs(high) / slopeUp))));
      const middleOf = (values: number[]) => ((Math.min(...values) + Math.max(...values)) / 2) * distance;
      target.addScaledVector(right, middleOf(seen.map(({ across, nearer }) => across / (distance - nearer))));
      target.addScaledVector(up, middleOf(seen.map(({ high, nearer }) => high / (distance - nearer))));
    }
    return { target, position: target.clone().addScaledVector(back, distance * (aspect < 1 ? 1.4 : 1.06)) };
  }

  function writePoints() {
    berths.forEach(({ island, points }, id) => island.writePoints(survey ? (survey.gains?.[id] ?? null) : points));
  }

  function inCanyon({ x, z, rotation }: Berth, point: Vector3): Vector3 {
    return point.applyAxisAngle(new Vector3(0, 1, 0), rotation).add(new Vector3(x, 0, z));
  }

  /** Everybody looks at every island from the side of their own, so the camera never turns by itself. */
  const heading = () => berths.get(ownId)?.berth.rotation ?? 0;

  /** Whether it happens at one spot of an island. */
  const isOnGround = ({ event, islandId, spot }: Watched) => event.type === "plant" && spot !== null && berths.has(islandId);

  /** Where the camera watches from. It goes along with an island that drifts, so this is where that is now. */
  function goalOf(watched: Watched): View {
    const { event, islandId, spot } = watched;
    if (isInMiddle(event) || !berths.has(islandId)) {
      return groundViewOf(MIDDLE);
    }
    if (!isOnGround(watched) || spot === null) {
      return groundViewOf(islandId);
    }
    const [x, z] = placeOf(spot);
    const isTree = isTreeEvent(event);
    const distance = (isTree ? CLOSE.tree : CLOSE.dweller) * Math.max(1, 0.9 / opening().aspect);
    const target = new Vector3(x, isTree ? 2.4 : 1.8, z + 0.4);
    const { berth, island } = berths.get(islandId)!;
    const seen = inCanyon({ ...berth, x: island.group.position.x, z: island.group.position.z }, target);
    return { position: VIEW_FROM.clone().normalize().multiplyScalar(distance).applyAxisAngle(new Vector3(0, 1, 0), heading()).add(seen), target: seen };
  }

  /** A point before the camera, wherever that is by then. */
  function inFront(eye: Camera, right: number, up: number, distance: number): Vector3 {
    return new Vector3(right, up, -distance).applyQuaternion(eye.quaternion).add(eye.position);
  }

  /** Exactly over something in the window, and just as large. */
  function over({ left, top, width, height }: OnScreen): Place {
    return () => {
      const bounds = renderer.domElement.getBoundingClientRect();
      const distance = (CARD.height * bounds.height) / (Math.max(1, height) * 2 * Math.tan((camera.fov * Math.PI) / 360));
      const { x, y } = pointerAt(left + width / 2, top + height / 2);
      const towards = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position);
      return { position: towards.multiplyScalar(distance / towards.dot(camera.getWorldDirection(new Vector3()))).add(camera.position) };
    };
  }

  /** Where one of several cards is shown, so that all of them fit into the free part of the picture. */
  function showAt(index: number, count: number, turned = false): Place {
    const shown = Math.min(count, MOST_CARDS);
    const rows = rowsOf(shown);
    const [across, row] = [Math.ceil(shown / rows), rows === 1 ? 0 : Math.floor(index / Math.ceil(shown / rows))];
    const inRow = Math.min(across, shown - row * across);
    return (eye) => {
      const { fov, aspect } = opening();
      const slope = 2 * Math.tan((fov * Math.PI) / 360);
      const high = rows === 1 ? CARD.height / SHOWN_SIZE.height : (rows * SHOWN_SIZE.row) / SHOWN_SIZE.twoRows;
      const distance = Math.max(high / slope, (Math.min(across, ROW_CARDS) * SHOWN_SIZE.width) / (0.92 * slope * aspect));
      return { position: inFront(eye, (index - row * across - (inRow - 1) / 2) * SHOWN_SIZE.width, ((rows - 1) / 2 - row) * SHOWN_SIZE.row, distance), turned };
    };
  }

  /** Where one of the first cards is held, side by side at the bottom of the picture. `below` is out of sight. */
  function fanAt(index: number, count: number, { turned = false, below = false } = {}): Place {
    return (eye) => {
      const slope = 2 * Math.tan((camera.fov * Math.PI) / 360);
      const width = CARD.width + (count - 1) * FAN.width;
      const distance = Math.max(11, width / (FAN.across * slope * camera.aspect));
      const place = index - (count - 1) / 2;
      const up = -slope * distance * (below ? 0.8 : FAN.low) - Math.abs(place) ** 2 * 0.03;
      return { position: inFront(eye, place * FAN.width, up, distance - index * 0.02), quaternion: eye.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(UPRIGHT, -place * FAN.turn)), turned };
    };
  }

  /** Sends the cards of an event on their way. Where they come from and go to is what tells the story. */
  function sendCards({ event, islandId, spot }: Watched) {
    const moored = berths.get(islandId);
    if (!moored || !middle) {
      return;
    }
    const at = (x: number, y: number, z: number) => inCanyon(moored.berth, new Vector3(x, y, z));
    const isOwn = islandId === ownId;
    /** The cards of somebody else belong to their island, one's own to the hand at the bottom of the picture. */
    const hand: Place = isOwn ? (eye) => ({ position: inFront(eye, 0, -4, 7) }) : { position: at(0, 7, moored.island.radius() + 2), scale: GONE };
    const fromHand = (cardId: string | null) => {
      const seen = isOwn && cardId !== null ? leaving.get(cardId) : undefined;
      return seen ? { from: over(seen), waits: true } : { from: hand };
    };
    const shown = (index: number, count: number): Step[] => [{ to: showAt(index, count), ms: SHOWN.riseMs }, { to: showAt(index, count), ms: SHOWN.holdMs }];
    /**
     * One card from the deck: it rises face down, waits for its turn, sometimes trembles, and opens. Whoever does not see it sees its back.
     * A winter card then vanishes, except for the last one: that one ends the game, and everything stays where it is.
     */
    const turnOver = ({ slot, winter, tense, comesAt, comesMs, at: turnsAt, flipAt, openAt }: Opening, cardId: string | null, goesTo: Place, lies = false) => {
      const count = slotsOf(event);
      const [secret, open] = [showAt(slot, count, cardId !== null), showAt(slot, count)];
      const isLast = endsGame(event) && (winter === null || winter === LAST_WINTER);
      const goesOn: Step[] =
        winter === null ? [{ to: open, ms: leavesAt(event) - openAt }, { to: goesTo, ms: SHOWN.leaveMs }] : [{ to: open, ms: WINTER.seenMs }, { to: open, ms: WINTER.fadeMs, fades: true }];
      flying.fly(cardId, {
        from: middle!.poseOf("deck", cardId === null),
        steps: [
          { to: secret, ms: comesMs },
          { to: secret, ms: turnsAt - comesAt - comesMs },
          ...(tense ? [{ to: secret, ms: TURN.trembleMs, shake: true }] : []),
          { to: open, ms: openAt - flipAt },
          ...(isLast ? [{ to: open, ms: WINTER.lastMs }] : goesOn)
        ],
        onTop: true,
        stays: lies || isLast,
        delay: comesAt
      });
    };
    const delayOf = (index: number) => SHOW_AFTER_MS + index * NEXT_CARD_MS;
    /** One of the first cards on its way to the own hand; it is turned over there and stays until the real hand takes its place. */
    const drawn = (index: number, count: number, thereAt: number): Step[] => [
      { to: fanAt(index, count, { turned: true }), ms: DEAL.flyMs, arc: 0.1 },
      { to: fanAt(index, count), ms: DEAL.flipMs },
      { to: fanAt(index, count), ms: landingMs(event, false) - thereAt - DEAL.flipMs - FAN_LEAVES_MS },
      { to: fanAt(index, count, { below: true }), ms: FAN_LEAVES_MS }
    ];
    switch (event.type) {
      case "plant": {
        const [x, z] = placeOf(spot ?? 0);
        // Only the player knows which of their cards became the sapling.
        const cardId = event.cardId ?? (isOwn && leaving.size === 1 ? [...leaving.keys()][0] : null);
        const via = showAt(0, 1, event.cardId === null && cardId !== null);
        const { away, scale } = isTreeEvent(event) ? STANDS.tree : STANDS.dweller;
        const high = CARD.height * scale;
        const towards = new Vector3(VIEW_FROM.x, 0, VIEW_FROM.z).setLength(away).applyAxisAngle(new Vector3(0, 1, 0), heading());
        const facing = heading() + Math.atan2(VIEW_FROM.x, VIEW_FROM.z);
        // It stands upright like a sapling, whatever the camera looks down on it from.
        const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), facing).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), LEANS));
        // The forest grows before the card is all in, and its island may drift then: whatever happens on the ground goes along.
        const { group } = moored.island;
        const hole = new Vector3(x, 0, z).add(towards.applyAxisAngle(new Vector3(0, 1, 0), -group.rotation.y));
        const stand = (): Pose => ({ position: group.localToWorld(hole.clone()).setY(high / 2), quaternion: upright, turned: event.cardId === null && cardId !== null, scale });
        planting.dig(group, hole, moored.island.soil, SHOW_AFTER_MS + PLANTED.riseMs + PLANTED.holdMs + PLANTED.leaveMs, facing - group.rotation.y, scale, isTreeEvent(event));
        moored.island.expect(isTreeEvent(event) ? null : hole);
        flying.fly(cardId, {
          ...fromHand(cardId),
          steps: [
            { to: via, ms: PLANTED.riseMs },
            { to: via, ms: PLANTED.holdMs },
            // On top of all leaves until it stands there; only the ground covers it.
            { to: stand, ms: PLANTED.leaveMs },
            { along: (share) => pressed(stand(), high)(share), ms: PLANTED.pressMs, solid: true }
          ],
          onTop: true,
          delay: SHOW_AFTER_MS
        });
        break;
      }
      case "pay": {
        const poses = middle.nextPoses(event.cards.length);
        event.cards.forEach((cardId, index) => {
          flying.fly(cardId, { ...fromHand(cardId), steps: [...shown(index, event.cards.length), { to: poses[index], ms: SHOWN.leaveMs }], onTop: true, stays: true, delay: delayOf(index) });
        });
        break;
      }
      case "deal":
        event.hands.forEach(({ cards }, seat) => {
          const theirs = berths.get(islandOf(seat));
          const isMine = cards.some((cardId) => cardId !== null);
          const goal: Place = { position: theirs ? inCanyon(theirs.berth, new Vector3(0, 7, theirs.island.radius() + 2)) : at(0, 7, 0), scale: GONE };
          cards.forEach((cardId, index) => {
            const comesAt = dealtAt(index, seat, event.hands.length);
            const deck = middle!.poseOf("deck", cardId === null);
            flying.fly(cardId, { from: deck, steps: isMine ? drawn(index, cards.length, comesAt + DEAL.flyMs) : [{ to: goal, ms: DEAL.flyMs, arc: 0.14 }], onTop: isMine, delay: comesAt });
          });
        });
        break;
      case "redraw":
        event.old.forEach((cardId, index) => {
          if (isOwn) {
            flying.fly(cardId, { from: fanAt(index, event.old.length), steps: [{ to: fanAt(index, event.old.length, { below: true }), ms: REDRAW.sinkMs }], waits: true, onTop: true, delay: SHOW_AFTER_MS + index * 30 });
          }
        });
        event.cards.forEach((cardId, index) => {
          const comesAt = redrawnAt(index);
          flying.fly(cardId, { from: middle!.poseOf("deck", cardId === null), steps: isOwn ? drawn(index, event.cards.length, comesAt + DEAL.flyMs) : [{ to: hand, ms: DEAL.flyMs, arc: 0.14 }], onTop: isOwn, delay: comesAt });
        });
        break;
      case "reveal": {
        const [place] = middle.nextPoses(1);
        openingsOf(event).forEach((opening) => turnOver(opening, opening.winter === null ? event.cardId : `winter-${opening.winter}`, place, true));
        break;
      }
      case "draw": {
        const slots = slotsOf(event);
        openingsOf(event).forEach((opening) => turnOver(opening, opening.winter === null ? event.cards[opening.slot].cardId : `winter-${opening.winter}`, hand));
        event.cards.forEach(({ cardId, from }, index) => {
          if (from === "clearing" && cardId) {
            const open = showAt(index, slots);
            const onwards: Step[] = endsGame(event) ? [] : [{ to: hand, ms: SHOWN.leaveMs }];
            flying.fly(cardId, { from: middle!.poseOf(cardId), steps: [{ to: open, ms: SHOWN.riseMs }, { to: open, ms: leavesAt(event) - delayOf(index) - SHOWN.riseMs }, ...onwards], waits: true, onTop: true, stays: endsGame(event), delay: delayOf(index) });
            middle!.lift(cardId);
          }
        });
        // Those that never came, because the game ended before their turn.
        for (let index = event.cards.length + 1; index < slots; index += 1) {
          flying.fly(null, { from: middle.poseOf("deck", true), steps: [{ to: showAt(index, slots), ms: SHOWN.riseMs }], onTop: true, stays: true, delay: delayOf(index) });
        }
        break;
      }
      case "clear": {
        const wind = middle.wind();
        const lying = event.cards.map((cardId) => ({ cardId, pose: middle.poseOf(cardId) }));
        // The gust reaches the cards on its side first.
        lying.sort((a, b) => a.pose.position.dot(wind) - b.pose.position.dot(wind));
        lying.forEach(({ cardId, pose }, index) => {
          flying.fly(cardId, { from: pose, steps: [{ along: blownAway(pose, wind, (index * 0.618) % 1), ms: WIND.ms }], waits: true, delay: WIND.afterMs + index * WIND.nextMs });
          middle.lift(cardId);
        });
        break;
      }
      case "cave": {
        const cave: Pose = { position: at(CAVE.position[0], 0.9, CAVE.position[2]), scale: GONE };
        const open = event.cards ?? Array.from({ length: Math.min(event.count, MOST_CARDS) }, () => null);
        open.forEach((cardId, index) => {
          const origin = cardId ? { from: middle.poseOf(cardId), waits: true } : { from: event.from === "hand" ? hand : middle.poseOf("deck", true) };
          flying.fly(cardId, { ...origin, steps: [{ to: cave, ms: CAVE_MS, arc: 0.14 }], delay: CAVE_AFTER_MS + index * (NEXT_CARD_MS / 2) });
          if (cardId) {
            middle.lift(cardId);
          }
        });
        break;
      }
    }
    leaving.clear();
  }

  /** The view of a whole island once it has reached its berth. */
  function viewOf(id: string): View {
    return above ? viewDownOn(id) : groundViewOf(id);
  }

  /** From above, and so near that the ground is all there is to see: the cards lie on it. */
  function viewDownOn(id: string): View {
    const { clientWidth: width, clientHeight: height } = container;
    const { position, target } = groundViewOf(id);
    const moored = berths.get(id);
    const heart = moored?.island.heart();
    const { x, z } = moored && heart ? inCanyon(moored.berth, new Vector3(heart.x, 0, heart.z)) : { x: 0, z: 0 };
    const shore = heart?.radius ?? MIDDLE_RADIUS;
    // The middle of the island lies in the middle of what is free, so it is further to the opposite edges.
    const shifted = (one: number, other: number, whole: number) => 1 + Math.abs(one - other) / Math.max(1, whole);
    const [across, up] = [camera.aspect * shifted(insets.left, insets.right, width), shifted(insets.top, insets.bottom, height)];
    const distance = (shore * FILLED) / (Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(across, up));
    const middleOfIt = new Vector3(x, 0, z);
    // Not exactly from above, so the front of the island stays at the bottom of the picture.
    const back = position.sub(target).setY(0).setLength(distance * 0.02);
    return { target: middleOfIt, position: middleOfIt.clone().add(back).setY(distance) };
  }

  function groundViewOf(id: string): View {
    const { fov, aspect } = opening();
    if (id === MIDDLE && middle) {
      return middle.view(fov, aspect);
    }
    const { island, berth } = berths.get(id)!;
    const { position, target } = island.view(fov, aspect, berth.rotation - heading());
    const seen = { ...berth, rotation: heading() };
    return { position: inCanyon(seen, position), target: inCanyon(seen, target) };
  }

  /** Where a point of the window lies in the picture, from -1 to 1. */
  function pointerAt(clientX: number, clientY: number): Vector2 {
    const bounds = renderer.domElement.getBoundingClientRect();
    return new Vector2(((clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((clientY - bounds.top) / bounds.height) * 2);
  }

  function spotAt(clientX: number, clientY: number): number | null {
    const island = berths.get(ownId)?.island;
    const open = [...(marked ?? []), ...fullTrees];
    if (!island || open.length === 0) {
      return null;
    }
    raycaster.setFromCamera(pointerAt(clientX, clientY), camera);
    const awayFrom = (from: Vector3) => (spot: number) => {
      const [x, z] = placeOf(spot);
      return Math.hypot(x - from.x, z - from.z);
    };
    const nearest = (away: (spot: number) => number, among = open) => among.reduce((best, spot) => (away(spot) < away(best) ? spot : best));
    // Whoever points at the crown of a tree means that tree, not the ground far behind it.
    const [hit] = raycaster.intersectObjects([...island.items.values()].map(({ mesh }) => mesh), false);
    const stands = hit && island.group.worldToLocal(hit.object.getWorldPosition(new Vector3()));
    if (stands) {
      const tree = nearest(awayFrom(stands));
      if (awayFrom(stands)(tree) < TREE_REACH) {
        return tree;
      }
    }
    const at = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!at) {
      return null;
    }
    const onIsland = island.group.worldToLocal(at);
    return marked?.length && island.contains(onIsland.x, onIsland.z) ? nearest(awayFrom(onIsland), marked) : null;
  }

  // --- Picking a card; a drag that turns the camera is not a click ---
  const raycaster = new Raycaster();
  let pressedAt: Vector2 | null = null;

  /** An ant or a butterfly is hard to hit, so being near it counts, unless something stands in front of it, `clear` away. */
  function smallNear(pointer: Vector2, bounds: DOMRect, all: Item[], clear: number): { item: Item; distance: number } | null {
    let nearest: { item: Item; distance: number } | null = null;
    let least = TINY_REACH_PX[device];
    for (const item of all) {
      const { geometry, scale } = item.mesh;
      if (item.motion.kind === "sway" || !geometry.attributes.position) {
        continue;
      }
      if (!geometry.boundingBox) {
        geometry.computeBoundingBox();
      }
      const box = geometry.boundingBox!;
      if (box.getSize(new Vector3()).multiply(scale).length() > TINY) {
        continue;
      }
      for (const place of [item.mesh.localToWorld(box.getCenter(new Vector3())), ...(item.crowd?.places() ?? [])]) {
        const distance = camera.position.distanceTo(place);
        const seen = place.project(camera);
        const off = Math.hypot(((seen.x - pointer.x) * bounds.width) / 2, ((seen.y - pointer.y) * bounds.height) / 2);
        if (off < least && clear >= distance - 1) {
          [nearest, least] = [{ item, distance }, off];
        }
      }
    }
    return nearest;
  }

  /** The card under the pointer, or the island it is on. */
  function pickAt(event: PointerEvent): { item: Item } | { visit: string } | { take: string } | null {
    const bounds = renderer.domElement.getBoundingClientRect();
    const pointer = pointerAt(event.clientX, event.clientY);
    raycaster.setFromCamera(pointer, camera);
    const all = [...(berths.get(focusId ?? "")?.island.items.values() ?? [])];
    const [hit] = raycaster.intersectObjects(all.flatMap(({ mesh, crowd }) => (crowd?.solid && crowd.mesh.visible ? [mesh, crowd.mesh] : [mesh])), false);
    const inMiddle = middle?.hit(raycaster);
    const small = smallNear(pointer, bounds, all, Math.min(hit?.distance ?? Infinity, inMiddle?.distance ?? Infinity));
    for (const [id, { island }] of berths) {
      const [reached] = id === focusId ? [] : raycaster.intersectObjects([island.bounds, island.tag], false);
      // A name lies on top of everything, an island only in front of what is behind it.
      if (reached && (reached.object === island.tag || ((!hit || reached.distance < hit.distance) && (!inMiddle || reached.distance < inMiddle.distance) && (!small || reached.distance < small.distance - 1)))) {
        return { visit: id };
      }
    }
    if (inMiddle && !small && (!hit || inMiddle.distance < hit.distance)) {
      if (focusId !== MIDDLE) {
        return { visit: MIDDLE };
      }
      return inMiddle.take ? { take: inMiddle.take } : null;
    }
    const touched = all.find(({ mesh, crowd }) => hit !== undefined && (mesh === hit.object || crowd?.mesh === hit.object));
    const item = touched && touched.motion.kind !== "sway" ? touched : (small?.item ?? touched);
    // Nobody may know which card became a sapling.
    return item?.face ? { item } : null;
  }
  const onPointerDown = (event: PointerEvent) => {
    pressedAt = new Vector2(event.clientX, event.clientY);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (rig.isLocked() || above) {
      pressedAt = null;
      return;
    }
    const clicked = pressedAt !== null && pressedAt.distanceTo(new Vector2(event.clientX, event.clientY)) < CLICK_TOLERANCE_PX;
    pressedAt = null;
    // While a place is being chosen, the ground matters and not what stands on it.
    const spot = clicked ? spotAt(event.clientX, event.clientY) : null;
    if (spot !== null) {
      onSpot?.(spot);
      return;
    }
    const picked = clicked ? pickAt(event) : null;
    if (picked && "item" in picked) {
      visitItem(focusId!, picked.item);
    } else if (picked && "take" in picked) {
      onTake?.(picked.take);
    } else if (picked) {
      onVisit(picked.visit);
    } else if (clicked) {
      letGo();
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.buttons === 0) {
      renderer.domElement.style.cursor = marked?.length || pickAt(event) ? "pointer" : "grab";
    }
  };

  if (!showcase) {
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
  }
  const onContextLost = () => onLost?.();
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    requestRender();
  });
  watcher.observe(container);
  function applySettings(next: Graphics) {
    settings = next;
    pacer.limit(next.frameRate);
    const wanted = next.quality === "auto" ? auto.level() : next.quality;
    if (wanted !== level) {
      setLevel(wanted);
    }
    requestRender();
  }
  setLevel(level);
  applySettings(settings);
  resize();

  function clearStage() {
    flying.clear();
    leaving.clear();
    middle?.settle();
  }

  function endWatch() {
    if (staged) {
      letGo();
      staged = null;
      lingering = covered = false;
      clearStage();
      clearView();
      if (survey) {
        hold();
      } else {
        rig.release();
      }
      lightUp();
      requestRender();
    }
  }

  return {
    show,
    table(clearing, deckCount, open) {
      middle?.show(clearing, deckCount, open);
      requestRender();
    },
    pick(cards) {
      middle?.pick(cards);
      requestRender();
    },
    leave(cardId, from) {
      leaving.set(cardId, from);
    },
    markSpots(spots, chosen, full = []) {
      const island = berths.get(ownId)?.island;
      if (!island) {
        return;
      }
      const changed = (marked ?? []).join() !== (spots ?? []).join();
      marked = spots;
      meadow?.mark(ownId, spots ?? []);
      fullTrees = full;
      marks.show(spots ?? [], chosen);
      island.group.add(marks.group);
      if (changed) {
        island.mark(spots ?? []);
        settle();
      }
      requestRender();
    },
    spotAt,
    hear(islandId, dwellerId) {
      const island = berths.get(islandId)?.island;
      const animal = island?.group.getObjectByName(dwellerId);
      if (!island || !animal) {
        return null;
      }
      const at = camera.worldToLocal(animal.getWorldPosition(new Vector3()));
      return { pan: at.x / Math.max(1, Math.hypot(at.x, at.z) * 0.6), near: 1 - Math.min(1, Math.max(0, (at.length() - 7) / 45)), flies: island.flies(dwellerId) };
    },
    call(islandId, dwellerId, startsIn, lasts) {
      berths.get(islandId)?.island.call(dwellerId, startsIn, lasts);
    },
    graphics: applySettings,
    watch(next, ms) {
      if (!above) {
        letGo();
        staged = next;
        stagedAt = null;
        lingering = covered = false;
        // The last winter card lies there until the storm has covered it.
        if (next.event.type !== "winter") {
          flying.clear();
          middle?.settle();
        }
        hold();
        if (!still) {
          sendCards(next);
        }
        lightUp();
        requestRender();
      }
      // Not counted in pictures: a hidden tab draws none.
      return new Promise((resolve) => setTimeout(resolve, ms));
    },
    linger() {
      if (staged) {
        lingering = true;
        clearStage();
        clearView();
        rig.linger();
        requestRender();
      }
    },
    endWatch,
    letGo,
    overview(at) {
      letGo();
      if (at) {
        survey = { islandId: at === "all" ? null : at.islandId, gains: null };
        hold();
      } else if (survey) {
        survey = null;
        rig.release();
      }
      writePoints();
      lightUp();
      requestRender();
    },
    highlight(group, gains) {
      berths.forEach(({ island }) => island.highlight(group));
      if (survey) {
        survey.gains = gains ?? null;
        writePoints();
      }
      requestRender();
    },
    winter(next, { calm = false } = {}) {
      stage = Math.min(next, snowDepth.length - 1);
      letItSnow(calm);
    },
    shine(islandId) {
      playing = islandId;
      requestRender();
    },
    bloom(islandIds) {
      blooming = islandIds;
      letItSnow(false);
    },
    lookDown(on) {
      if (above !== on) {
        endWatch();
        letGo();
        above = on;
        rig.rest(on);
        if (focusId) {
          rig.fly(viewOf(focusId), RISE_MS);
        }
        fall();
        requestRender();
      }
    },
    frame(next) {
      insets = next;
      const to = new Vector2((insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2);
      if (still || rig.done() === 1) {
        recentring = null;
        middleAt.copy(to);
      } else {
        recentring = { from: middleAt.clone(), to, startedAt: null };
      }
      centre();
      const item = visitedItem();
      if (item && !staged) {
        // What was pressed has to fit into the part that is left of the picture.
        approach(item);
      } else {
        settle();
      }
      hold();
      requestRender();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      watcher.disconnect();
      controls.dispose();
      berths.forEach(({ island }) => island.dispose());
      mist?.dispose();
      meadow?.dispose();
      beams.dispose();
      air.dispose();
      middle?.dispose();
      marks.dispose();
      flying.clear();
      planting.clear();
      stacks?.dispose();
      flakes.dispose();
      warm?.dispose();
      sunlight.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

