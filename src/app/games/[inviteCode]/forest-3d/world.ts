import {
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  FrontSide,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { CardFace } from "../../../../game/engine/cards";
import { CAVE, type PlacedDweller, type PlacedTree, type Position } from "../../../../game/engine/forest-layout";
import { createGround } from "./ground";
import { bladesOf, patchesFor, type Patch } from "./meadow";
import { caveLook, lookOf } from "./model-library";
import { arrivalAt, motions, poseAt, saplingMotion, type Arrival, type Motion, type Place } from "./motion";
import { clock, createMovingMaterial, type MovingMaterial } from "./moving-material";

const ARRIVE_STAGGER_MS = 70;
/** Who lives in a new tree waits until there is something to live in. */
const DWELLER_DELAY_MS = 800;
const SHIFT_MS = 900;
const GRASS_DELAY_MS = 500;
const GRASS_MS = 3200;
const GLIDE_MS = 900;
const CLICK_TOLERANCE_PX = 6;
/** Models nearer than this to the camera show all their detail; phones can afford fewer of them. */
const CLOSE_UP = { fine: 18, coarse: 10 };
/** Milliseconds between two pictures and between two shadows; phones get fewer to stay cool. */
const PACE = { fine: { picture: 0, shadow: 30 }, coarse: { picture: 30, shadow: 90 } };
/** Tiny animals react to clicks this many pixels around them. */
const TINY_REACH_PX = { fine: 16, coarse: 26 };
const TINY = 0.75;
/** The cave shows one pair of eyes per card, up to this many. */
const MOST_EYES = 10;

/** `bornAt` is "waiting" until the model has arrived. */
type Item = {
  mesh: Mesh;
  moving: MovingMaterial;
  key: string;
  face: CardFace | null;
  motion: Motion;
  place: Place;
  home: Position;
  rotation: number;
  delay: number;
  bornAt: number | "waiting";
  arrived: boolean;
  airborne: boolean;
  /** What a tree adds to the meadow; `from` is when it starts to spread. */
  grass: { mesh: Mesh; patch: Patch; countAt(grown: number): number; from: number | null } | null;
  /** After its place changed, it moves there from where it was. */
  shift: { from: Vector3; turn: number; since: number } | "due" | null;
};

/** A place for the camera and the point it looks at. */
type View = { position: Vector3; target: Vector3 };

export type ForestWorld = {
  /**
   * Shows this forest and a cave with this many cards; only what is new arrives. The camera backs away with it, unless the player moved the camera.
   * `reframe` starts over: it points the camera at the whole forest at once.
   */
  show(forest: PlacedTree[], caveCount: number, reframe: boolean): void;
  dispose(): void;
};

/** Owns everything three.js. Throws when the browser cannot create a WebGL context. */
export function createForestWorld(container: HTMLElement, onPick: (face: CardFace) => void): ForestWorld {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Shadows are redrawn at their own, slower pace.
  renderer.shadowMap.autoUpdate = false;
  container.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 4;
  controls.maxDistance = 90;

  const sun = new DirectionalLight("#fff1d6", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new HemisphereLight("#eaf4ff", "#8a9a5b", 1.6), new AmbientLight("#ffffff", 0.3));

  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const device = coarse ? "coarse" : "fine";
  const waiting = new BufferGeometry();
  const ground = createGround(scene);
  const blades = createMovingMaterial({ kind: "sway", amount: 0.05 }, 0.25, 0);
  blades.picture.side = FrontSide;

  const rock = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  const cave = new Mesh(waiting, rock);
  cave.castShadow = true;
  cave.receiveShadow = true;
  cave.position.set(...CAVE.position);
  cave.rotation.y = CAVE.rotation;
  const eye = { geometry: new SphereGeometry(0.03, 10, 8), material: new MeshBasicMaterial({ color: "#ffd873" }) };
  const eyes = Array.from({ length: MOST_EYES * 2 }, (_, index) => {
    const pair = Math.floor(index / 2);
    const mesh = new Mesh(eye.geometry, eye.material);
const row = Math.floor(pair / 4);
    mesh.position.set(0.22, 0.3 + row * 0.21 + (pair % 2) * 0.07, ((pair * 3) % 4 - 1.5) * 0.25 + (row % 2) * 0.08 + (index % 2 ? 0.048 : -0.048));
    mesh.visible = false;
    mesh.name = "eye";
    cave.add(mesh);
    return mesh;
  });
  scene.add(cave);

  const items = new Map<string, Item>();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  let disposed = false;
  let glide: { from: View; to: View; startedAt: number | null } | null = null;
  let movedByPlayer = false;
  let movingCamera = false;
  let visible = true;
  let caveCards = 0;
  let drawnAt = -Infinity;
  let shadowsAt = -Infinity;

  function requestRender() {
    if (!disposed) {
      frame ||= requestAnimationFrame(render);
    }
  }

  function moveCamera({ position, target }: View) {
    movingCamera = true;
    camera.position.copy(position);
    controls.target.copy(target);
    controls.update();
    movingCamera = false;
  }

  function continueGlide(now: number) {
    if (!glide) {
      return;
    }
    const { from, to } = glide;
    glide.startedAt ??= now;
    const progress = still ? 1 : Math.min(1, (now - glide.startedAt) / GLIDE_MS);
    const eased = progress * progress * (3 - 2 * progress);
    moveCamera({ position: from.position.clone().lerp(to.position, eased), target: from.target.clone().lerp(to.target, eased) });
    if (progress === 1) {
      glide = null;
    } else {
      requestRender();
    }
  }

  /** Puts an item where it is at this moment and returns whether its model is here. */
  function animate(item: Item, now: number, started: number): boolean {
    const { mesh, moving, motion, place, home, rotation } = item;
    const look = lookOf(item.face?.species ?? null, item.key, camera.position.distanceTo(mesh.position) < CLOSE_UP[device], requestRender, item.airborne);
    if (!look) {
      return false;
    }
    mesh.geometry = look.geometry;
    moving.dress(look.smooth);
    if (item.bornAt === "waiting") {
      item.bornAt = now + item.delay + Math.min(started * ARRIVE_STAGGER_MS, 1800);
    }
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
    const target = new Vector3(home[0] + current.out * cos + current.aside * sin, home[1] + current.up, home[2] - current.out * sin + current.aside * cos);
    let heading = rotation + current.turn;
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
    moving.pose(current);
    item.airborne = current.airborne;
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

  function showCave(now: number) {
    const model = caveLook(camera.position.distanceTo(cave.position) < CLOSE_UP[device], requestRender);
    if (model) {
      cave.geometry = model;
    }
    eyes.forEach((mesh, index) => {
      const pair = Math.floor(index / 2);
      // Each pair blinks in its own rhythm.
      const blink = still ? 1 : Math.abs(((now / 1000 + pair * 1.37) % (3.1 + pair * 0.43)) - 0.12) < 0.12 ? 0.1 : 1;
      mesh.visible = model !== null && pair < caveCards;
      mesh.scale.set(1, blink, 1);
    });
  }

  function render(now: number) {
    frame = 0;
    if (now - drawnAt < PACE[device].picture) {
      requestRender();
      return;
    }
    drawnAt = now;
    clock.value = still ? 0 : (now / 1000) % 10_000;
    continueGlide(now);
    let started = 0;
    let spreading = false;
    for (const item of items.values()) {
      const isNew = item.bornAt === "waiting";
      if (animate(item, now, started) && isNew) {
        started += 1;
      }
      spreading = spreadGrass(item, now) || spreading;
    }
    if (spreading) {
      paintMeadow();
    }
    showCave(now);
    if (now - shadowsAt >= PACE[device].shadow) {
      renderer.shadowMap.needsUpdate = true;
      shadowsAt = now;
    }
    renderer.render(scene, camera);
    // The forest is alive, so it goes on for as long as somebody can see it.
    if (!still && visible) {
      requestRender();
    }
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (width > 0 && height > 0) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      requestRender();
    }
  }

  function add(key: string, face: CardFace | null, motion: Motion, place: Place, home: Position, plantHeight: number, delay: number): Item {
    // A gust passes over the forest, so what stands further along bends a little later.
    const moving = createMovingMaterial(motion, plantHeight, -home[0] * 0.3 - home[2] * 0.15 + place.seed * 0.6);
    const mesh = new Mesh(waiting, moving.picture);
    mesh.name = key;
    mesh.customDepthMaterial = moving.shadow;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.order = "YZX";
    mesh.scale.setScalar(0.001);
    scene.add(mesh);
    return { mesh, moving, key, face, motion, place, home, rotation: 0, delay, bornAt: "waiting", arrived: false, airborne: false, grass: null, shift: null };
  }

  function remove(item: Item) {
    scene.remove(item.mesh);
    item.moving.dispose();
    if (item.grass) {
      scene.remove(item.grass.mesh);
      item.grass.mesh.geometry.dispose();
    }
  }

  /** `patches` are those of this tree and of all trees before it. */
  function placeTree(tree: PlacedTree, patches: Patch[]): Item {
    const motion = tree.face ? motions[tree.face.species] : saplingMotion;
    const item = items.get(tree.id) ?? add(tree.id, tree.face, motion, { room: { out: 0, aside: 0 }, height: 0, seed: seedOf(tree.id) }, tree.position, tree.face ? 6 : 1.7, 0);
    if (!item.grass) {
      const { geometry, countAt } = bladesOf(patches);
      const mesh = new Mesh(geometry, blades.picture);
      mesh.name = `grass-${tree.id}`;
      mesh.receiveShadow = true;
      geometry.setDrawRange(0, 0);
      item.grass = { mesh, patch: { ...patches[patches.length - 1], grown: 0 }, countAt, from: null };
      scene.add(mesh);
    }
    return item;
  }

  function placeDweller(tree: PlacedTree, { key, face, position, rotation, room }: PlacedDweller, isNewTree: boolean): Item {
    const place = { room, height: position[1], seed: seedOf(key) };
    const home: Position = [tree.position[0] + position[0], position[1], tree.position[2] + position[2]];
    const item = items.get(key) ?? add(key, face, motions[face.species], place, home, 0.9, isNewTree ? DWELLER_DELAY_MS : 0);
    // A newcomer on the same side makes the others move up.
    const moved = item.home.some((value, axis) => value !== home[axis]) || item.place.room.out !== room.out || item.place.room.aside !== room.aside;
    if (moved && item.bornAt !== "waiting" && !still) {
      item.shift = "due";
    }
    return Object.assign(item, { home, rotation, place });
  }

  function show(forest: PlacedTree[], caveCount: number, reframe: boolean) {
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

    const radius = Math.max(Math.hypot(CAVE.position[0], CAVE.position[2]), ...forest.map(({ position: [x, , z] }) => Math.hypot(x, z))) + 6;
    ground.resize(radius);
    sun.position.set(-radius, radius * 1.4 + 6, radius);
    Object.assign(sun.shadow.camera, { left: -radius - 2, right: radius + 2, top: radius + 4, bottom: -radius - 2, near: 0.1, far: radius * 5 + 20 });
    sun.shadow.camera.updateProjectionMatrix();

    shadowsAt = -Infinity;
    if (reframe) {
      movedByPlayer = false;
      glide = null;
      moveCamera(viewOfAll(forest));
    } else if (!movedByPlayer) {
      glide = { from: { position: camera.position.clone(), target: controls.target.clone() }, to: viewOfAll(forest), startedAt: null };
    }
    requestRender();
  }

  function viewOfAll(forest: PlacedTree[]): View {
    const places = [[0, 0, 0], CAVE.position, ...forest.map(({ position }) => position)] as Position[];
    const xs = places.map((position) => position[0]);
    const zs = places.map((position) => position[2]);
    const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
    const center = new Vector3(middle(xs), 2.1, middle(zs));
    const extent = Math.max(0, ...places.map(([x, , z]) => Math.hypot(x - center.x, z - center.z))) + 3;
    const slopeUp = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    // Seen from this angle the ground looks less than half as deep as it is wide.
    const distance = extent * 0.4 + Math.max(extent / (slopeUp * camera.aspect), (extent * 0.45 + 2.6) / slopeUp);
    // The near half looks larger, so aim a little in front of the middle.
    center.z += extent * 0.18;
    return { target: center, position: center.clone().add(new Vector3(0.3, 0.5, 1).normalize().multiplyScalar(distance)) };
  }

  // --- Picking a card; a drag that turns the camera is not a click ---
  const raycaster = new Raycaster();
  let pressedAt: Vector2 | null = null;

  function faceAt(event: PointerEvent): CardFace | null {
    const bounds = renderer.domElement.getBoundingClientRect();
    const pointer = new Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const all = [...items.values()];
    const [hit] = raycaster.intersectObjects(all.map(({ mesh }) => mesh), false);
    const touched = all.find(({ mesh }) => mesh === hit?.object);
    if (touched && touched.motion.kind !== "sway") {
      return touched.face;
    }
    // An ant or a butterfly is hard to hit, so being near it counts, unless something stands in front of it.
    let nearest: Item | null = null;
    let least = TINY_REACH_PX[device];
    for (const item of all) {
      if (item.motion.kind === "sway" || !item.mesh.geometry.boundingBox) {
        continue;
      }
      const middle = item.mesh.geometry.boundingBox.getCenter(new Vector3());
      const length = item.mesh.geometry.boundingBox.getSize(new Vector3()).multiply(item.mesh.scale).length();
      item.mesh.localToWorld(middle);
      if (length > TINY || (hit && hit.distance < camera.position.distanceTo(middle) - 1)) {
        continue;
      }
      const seen = middle.project(camera);
      const distance = Math.hypot(((seen.x - pointer.x) * bounds.width) / 2, ((seen.y - pointer.y) * bounds.height) / 2);
      if (distance < least) {
        [nearest, least] = [item, distance];
      }
    }
    return (nearest ?? touched)?.face ?? null;
  }
  const onPointerDown = (event: PointerEvent) => {
    pressedAt = new Vector2(event.clientX, event.clientY);
  };
  const onPointerUp = (event: PointerEvent) => {
    const clicked = pressedAt !== null && pressedAt.distanceTo(new Vector2(event.clientX, event.clientY)) < CLICK_TOLERANCE_PX;
    pressedAt = null;
    const face = clicked ? faceAt(event) : null;
    if (face) {
      onPick(face);
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.buttons === 0) {
      renderer.domElement.style.cursor = faceAt(event) ? "pointer" : "grab";
    }
  };

  controls.addEventListener("change", () => {
    // Whatever moved the camera, if it was not us, it was the player.
    if (!movingCamera) {
      movedByPlayer = true;
      glide = null;
    }
    requestRender();
  });
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    requestRender();
  });
  watcher.observe(container);
  resize();

  return {
    show,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      watcher.disconnect();
      controls.dispose();
      items.forEach(remove);
      blades.dispose();
      ground.dispose();
      rock.dispose();
      eye.geometry.dispose();
      eye.material.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

/** A number from 0 to 1 that belongs to a card, so it always moves in the same way. */
function seedOf(key: string): number {
  return [...key].reduce((sum, character) => (sum * 33 + character.charCodeAt(0)) % 9973, 17) / 9973;
}
