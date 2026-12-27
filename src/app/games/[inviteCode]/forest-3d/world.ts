import {
  AmbientLight,
  DirectionalLight,
  FrontSide,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { CardFace } from "../../../../game/engine/cards";
import type { PlacedTree } from "../../../../game/engine/forest-layout";
import { berthsFor, type Berth } from "./archipelago";
import { createStacks } from "./cliffs";
import { createIsland, type Island, type Item, type View } from "./island";
import { createMist } from "./mist";
import { clock, createMovingMaterial } from "./moving-material";

const GLIDE_MS = 900;
const FLIGHT_MS = 2200;
const DRIFT_MS = 900;
const APPROACH_MS = 5200;
/** How far away a showcase begins and ends, compared with the view of the whole island. */
const APPROACH = { from: 3.4, to: 0.78 };
/** A showcase looks from lower down and above the trees, which leaves room for a title in the sky. */
const SHOWCASE = { height: 0.62, lift: 2.2 };
const CLICK_TOLERANCE_PX = 6;
/** Models nearer than this to the camera show all their detail; phones can afford fewer of them. */
const CLOSE_UP = { fine: 18, coarse: 10 };
/** Milliseconds between two pictures and between two shadows; phones get fewer to stay cool. */
const PACE = { fine: { picture: 0, shadow: 30 }, coarse: { picture: 30, shadow: 90 } };
/** Tiny animals react to clicks this many pixels around them. */
const TINY_REACH_PX = { fine: 16, coarse: 26 };
const TINY = 0.75;
/** An island this near to the camera is fully alive, also when it is not the one being visited. */
const NEARBY = 22;

/** One player's forest. The order of the islands is that of the seats. */
export type ShownForest = { id: string; name: string; trees: PlacedTree[]; caveCount: number };
/** An island and where it lies; it drifts when a growing neighbour needs room. */
type Moored = { name: string; island: Island; berth: Berth; drift: { x: number; z: number; since: number | null } | null };

export type ForestWorld = {
  /**
   * Shows every player's island and visits one of them; only what is new arrives. Visiting another one flies there.
   * The camera backs away as the visited forest grows, unless the player moved the camera.
   */
  show(forests: ShownForest[], visitedId: string): void;
  dispose(): void;
};
/** A forest to look at only: the camera comes out of the mist and then sways in front of it. */
export type Showcase = { onReady: () => void };
type Handlers = {
  onPick: (face: CardFace) => void;
  onVisit: (playerId: string) => void;
  /** After the first picture that has every model of the visited island. */
  onReady?: () => void;
};

const smooth = (progress: number) => progress * progress * (3 - 2 * progress);

/** Between two islands the camera circles the canyon, so it always looks at an island on its way. */
function between(from: Vector3, to: Vector3, share: number): Vector3 {
  const [start, end] = [Math.atan2(from.x, from.z), Math.atan2(to.x, to.z)];
  const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const reach = Math.hypot(from.x, from.z) * (1 - share) + Math.hypot(to.x, to.z) * share;
  return new Vector3(Math.sin(start + turn * share) * reach, from.y * (1 - share) + to.y * share, Math.cos(start + turn * share) * reach);
}

/** Owns everything three.js. Throws when the browser cannot create a WebGL context. */
export function createForestWorld(container: HTMLElement, { onPick, onVisit, onReady }: Handlers, showcase?: Showcase): ForestWorld {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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

  const sun = new DirectionalLight("#fff1d6", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new HemisphereLight("#eaf4ff", "#8a9a5b", 1.6), new AmbientLight("#ffffff", 0.3));

  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const device = coarse ? "coarse" : "fine";
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const blades = createMovingMaterial({ kind: "sway", amount: 0.05 }, 0.25, 0);
  blades.picture.side = FrontSide;
  const mist = createMist(scene);
  const stacks = createStacks(scene);
  const berths = new Map<string, Moored>();
  let focusId: string | null = null;
  let frame = 0;
  let disposed = false;
  let ready = false;
  let glide: { from: View; to: View; circling: boolean; startedAt: number | null } | null = null;
  let movedByPlayer = false;
  let movingCamera = false;
  let visible = true;
  let drawnAt = -Infinity;
  let shadowsAt = -Infinity;
  let tour: { view: View; since: number | null; at: number } | null = null;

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
    const { from, to, circling } = glide;
    glide.startedAt ??= now;
    const progress = still ? 1 : Math.min(1, (now - glide.startedAt) / (circling ? FLIGHT_MS : GLIDE_MS));
    const eased = smooth(progress);
    const step = (start: Vector3, end: Vector3) => (circling ? between(start, end, eased) : start.clone().lerp(end, eased));
    moveCamera({ position: step(from.position, to.position), target: step(from.target, to.target) });
    if (progress === 1) {
      glide = null;
    } else {
      requestRender();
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
    moveCamera({ position: tour.view.target.clone().add(offset), target: tour.view.target });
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
      if (id === focusId && !glide) {
        const step = group.position.clone().sub(before);
        moveCamera({ position: camera.position.clone().add(step), target: controls.target.clone().add(step) });
      }
    }
    if (moved) {
      lightUp();
    }
  }

  /** Lets the sun follow the visited island, the only one with shadows. */
  function lightUp() {
    const visited = berths.get(focusId ?? "")?.island;
    if (visited) {
      const radius = visited.radius();
      sun.target.position.copy(visited.group.position);
      sun.position.copy(visited.group.position).add(new Vector3(-radius, radius * 1.4 + 6, radius));
      Object.assign(sun.shadow.camera, { left: -radius - 2, right: radius + 2, top: radius + 4, bottom: -radius - 2, near: 0.1, far: radius * 5 + 20 });
      sun.shadow.camera.updateProjectionMatrix();
      shadowsAt = -Infinity;
    }
  }

  function render(now: number) {
    frame = 0;
    if (now - drawnAt < PACE[device].picture) {
      requestRender();
      return;
    }
    drawnAt = now;
    clock.value = still ? 0 : (now / 1000) % 10_000;
    drift(now);
    continueGlide(now);
    sway(now);
    for (const [id, { island }] of berths) {
      const eye = island.group.worldToLocal(camera.position.clone());
      island.update(now, eye, id === focusId || Math.hypot(eye.x, eye.z) < island.radius() + NEARBY);
      island.showTag(camera, !showcase && id !== focusId);
    }
    if (now - shadowsAt >= PACE[device].shadow) {
      renderer.shadowMap.needsUpdate = true;
      shadowsAt = now;
    }
    renderer.render(scene, camera);
    if (!ready && berths.get(focusId ?? "")?.island.isLoaded()) {
      ready = true;
      onReady?.();
    }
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
      // Turning a phone changes how far away the camera has to be to see the whole island.
      if (focusId && !movedByPlayer && !showcase) {
        const to = viewOf(focusId);
        const here = { position: camera.position.clone(), target: controls.target.clone() };
        glide = glide ? { ...glide, to } : { from: here, to, circling: false, startedAt: null };
      }
      requestRender();
    }
  }

  function show(forests: ShownForest[], visitedId: string) {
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
    const islands = forests.map(({ id, name, trees, caveCount }, seat) => {
      const known = berths.get(id)?.island;
      const island = known ?? createIsland({ name, seat, blades, still, closeUp: CLOSE_UP[device], onLoaded: requestRender });
      // On opening the view, only the visited forest grows before the player's eyes.
      island.show(trees, caveCount, !known && (id !== visitedId || showcase !== undefined));
      if (showcase) {
        island.hideBanner();
      }
      return island;
    });
    berthsFor(islands.map((island) => island.radius())).forEach((berth, seat) => {
      const [{ id, name }, island] = [forests[seat], islands[seat]];
      const known = berths.get(id);
      const { group } = island;
      if (!known) {
        group.position.set(berth.x, 0, berth.z);
        group.rotation.y = berth.rotation;
        scene.add(group);
      }
      const moves = Math.hypot(group.position.x - berth.x, group.position.z - berth.z) > 0.001;
      berths.set(id, { name, island, berth, drift: moves ? { x: group.position.x, z: group.position.z, since: null } : null });
      group.updateMatrixWorld();
    });
    lightUp();
    if (showcase) {
      requestRender();
      return;
    }

    const goal = viewOf(visitedId);
    if (isFirst) {
      moveCamera(goal);
    } else if (flies || !movedByPlayer) {
      movedByPlayer = false;
      const heading = glide?.to ?? { position: camera.position, target: controls.target };
      if (flies || heading.position.distanceTo(goal.position) > 0.001 || heading.target.distanceTo(goal.target) > 0.001) {
        glide = { from: { position: camera.position.clone(), target: controls.target.clone() }, to: goal, circling: flies || (glide?.circling ?? false), startedAt: null };
      }
    }
    requestRender();
  }

  /** The view of a whole island once it has reached its berth. */
  function viewOf(id: string): View {
    const { island, berth } = berths.get(id)!;
    const { position, target } = island.view(camera.fov, camera.aspect);
    const inCanyon = (point: Vector3) => point.applyAxisAngle(new Vector3(0, 1, 0), berth.rotation).add(new Vector3(berth.x, 0, berth.z));
    return { position: inCanyon(position), target: inCanyon(target) };
  }

  // --- Picking a card; a drag that turns the camera is not a click ---
  const raycaster = new Raycaster();
  let pressedAt: Vector2 | null = null;

  /** The card under the pointer, or the player whose island it is on. */
  function pickAt(event: PointerEvent): { face: CardFace } | { visit: string } | null {
    const focused = berths.get(focusId ?? "");
    if (!focused) {
      return null;
    }
    const bounds = renderer.domElement.getBoundingClientRect();
    const pointer = new Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const all = [...focused.island.items.values()];
    const [hit] = raycaster.intersectObjects(all.map(({ mesh }) => mesh), false);
    for (const [id, { island }] of berths) {
      const [reached] = id === focusId ? [] : raycaster.intersectObjects([island.bounds, island.tag], false);
      // A name lies on top of everything, an island only in front of what is behind it.
      if (reached && (reached.object === island.tag || !hit || reached.distance < hit.distance)) {
        return { visit: id };
      }
    }
    const touched = all.find(({ mesh }) => mesh === hit?.object);
    if (touched && touched.motion.kind !== "sway") {
      return touched.face && { face: touched.face };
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
    const face = (nearest ?? touched)?.face;
    return face ? { face } : null;
  }
  const onPointerDown = (event: PointerEvent) => {
    pressedAt = new Vector2(event.clientX, event.clientY);
  };
  const onPointerUp = (event: PointerEvent) => {
    const clicked = pressedAt !== null && pressedAt.distanceTo(new Vector2(event.clientX, event.clientY)) < CLICK_TOLERANCE_PX;
    pressedAt = null;
    const picked = clicked ? pickAt(event) : null;
    if (picked && "face" in picked) {
      onPick(picked.face);
    } else if (picked) {
      onVisit(picked.visit);
    }
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.buttons === 0) {
      renderer.domElement.style.cursor = pickAt(event) ? "pointer" : "grab";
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
  if (!showcase) {
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
  }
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
      berths.forEach(({ island }) => island.dispose());
      blades.dispose();
      mist.dispose();
      stacks.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

