import {
  AmbientLight,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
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
import type { PlacedTree, Position } from "../../../../game/engine/forest-layout";
import { lookOf } from "./model-library";

const GROW_MS = 700;
const GROW_STAGGER_MS = 45;
const CLICK_TOLERANCE_PX = 6;
/** Models nearer than this to the camera show all their detail; phones can afford fewer of them. */
const CLOSE_UP = { fine: 18, coarse: 10 };

/** `growFrom` is "waiting" until the model has arrived, and null once it is fully grown. */
type Item = { mesh: Mesh; key: string; face: CardFace | null; growFrom: number | "waiting" | null };

export type ForestWorld = {
  /** Shows this forest; only what is new grows. `reframe` also points the camera at all of it. */
  show(forest: PlacedTree[], reframe: boolean): void;
  dispose(): void;
};

/** Owns everything three.js. Throws when the browser cannot create a WebGL context. */
export function createForestWorld(container: HTMLElement, onPick: (face: CardFace) => void): ForestWorld {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Turning the camera does not move any shadow, so they are only redrawn when the forest changes.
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

  const faceted = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const smooth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide });
  const waiting = new BufferGeometry();
  const closeUp = window.matchMedia("(pointer: coarse)").matches ? CLOSE_UP.coarse : CLOSE_UP.fine;
  const groundGeometry = new CylinderGeometry(1, 0.94, 1, 40);
  const grass = new MeshStandardMaterial({ color: "#93b56a", flatShading: true, roughness: 1 });
  const ground = new Mesh(groundGeometry, grass);
  ground.receiveShadow = true;
  scene.add(ground);

  const items = new Map<string, Item>();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  let disposed = false;

  // Drawing only when something changed keeps phones cool.
  function requestRender() {
    if (!disposed) {
      frame ||= requestAnimationFrame(render);
    }
  }

  function render(now: number) {
    frame = 0;
    let started = 0;
    for (const item of items.values()) {
      const look = lookOf(item.face?.species ?? null, item.key, camera.position.distanceTo(item.mesh.position) < closeUp, requestRender);
      if (!look) {
        continue;
      }
      item.mesh.geometry = look.geometry;
      item.mesh.material = look.smooth ? smooth : faceted;
      if (item.growFrom === "waiting") {
        item.growFrom = still ? now - GROW_MS : now + Math.min(started * GROW_STAGGER_MS, 1500);
        started += 1;
      }
      if (item.growFrom !== null) {
        const progress = Math.min(1, Math.max(0, (now - item.growFrom) / GROW_MS));
        item.mesh.scale.setScalar(Math.max(0.001, easeOutBack(progress)));
        renderer.shadowMap.needsUpdate = true;
        if (progress === 1) {
          item.growFrom = null;
        } else {
          requestRender();
        }
      }
    }
    renderer.render(scene, camera);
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

  function show(forest: PlacedTree[], reframe: boolean) {
    const wanted = new Set<string>();
    const place = (key: string, face: CardFace | null, [x, y, z]: Position, rotation: number) => {
      wanted.add(key);
      let item = items.get(key);
      if (!item) {
        const mesh = new Mesh(waiting, smooth);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.scale.setScalar(0.001);
        item = { mesh, key, face, growFrom: "waiting" };
        items.set(key, item);
        scene.add(mesh);
      }
      item.mesh.position.set(x, y, z);
      item.mesh.rotation.y = rotation;
    };

    for (const tree of forest) {
      place(tree.id, tree.face, tree.position, 0);
      for (const dweller of tree.dwellers) {
        const position = [0, 1, 2].map((axis) => tree.position[axis] + dweller.position[axis]) as unknown as Position;
        place(dweller.key, dweller.face, position, dweller.rotation);
      }
    }
    for (const [key, { mesh }] of items) {
      if (!wanted.has(key)) {
        scene.remove(mesh);
        items.delete(key);
      }
    }

    const radius = Math.max(0, ...forest.map(({ position: [x, , z] }) => Math.hypot(x, z))) + 3.4;
    ground.scale.set(radius, 0.6, radius);
    ground.position.y = -0.3;
    sun.position.set(-radius, radius * 1.4 + 6, radius);
    Object.assign(sun.shadow.camera, { left: -radius - 2, right: radius + 2, top: radius + 4, bottom: -radius - 2, near: 0.1, far: radius * 5 + 20 });
    sun.shadow.camera.updateProjectionMatrix();

    renderer.shadowMap.needsUpdate = true;
    if (reframe) {
      frameForest(forest);
    }
    requestRender();
  }

  function frameForest(forest: PlacedTree[]) {
    const xs = forest.map(({ position }) => position[0]);
    const zs = forest.map(({ position }) => position[2]);
    const middle = (values: number[]) => (values.length ? (Math.min(...values) + Math.max(...values)) / 2 : 0);
    const center = new Vector3(middle(xs), 2.1, middle(zs));
    const extent = Math.max(0, ...forest.map(({ position: [x, , z] }) => Math.hypot(x - center.x, z - center.z))) + 3.2;
    const slopeUp = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    // Seen from this angle the ground looks less than half as deep as it is wide.
    const distance = extent * 0.4 + Math.max(extent / (slopeUp * camera.aspect), (extent * 0.45 + 2.6) / slopeUp);
    // The near half looks larger, so aim a little in front of the middle.
    center.z += extent * 0.18;
    controls.target.copy(center);
    camera.position.copy(center).add(new Vector3(0.3, 0.5, 1).normalize().multiplyScalar(distance));
    controls.update();
  }

  // --- Picking a card; a drag that turns the camera is not a click ---
  const raycaster = new Raycaster();
  let pressedAt: Vector2 | null = null;

  function faceAt(event: PointerEvent): CardFace | null {
    const bounds = renderer.domElement.getBoundingClientRect();
    const pointer = new Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects([...items.values()].map(({ mesh }) => mesh), false);
    return [...items.values()].find(({ mesh }) => mesh === hit?.object)?.face ?? null;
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

  controls.addEventListener("change", requestRender);
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    show,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      faceted.dispose();
      smooth.dispose();
      grass.dispose();
      groundGeometry.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

function easeOutBack(progress: number): number {
  const shifted = progress - 1;
  return 1 + 2.2 * shifted ** 3 + 1.2 * shifted ** 2;
}
