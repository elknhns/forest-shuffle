// @vitest-environment jsdom
import { BoxGeometry, Vector3, type DirectionalLight, type FogExp2, type InstancedMesh, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Points, Scene, Quaternion } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { baseCards } from "../../../../game/engine/cards";
import type { Environment } from "../../../../game/engine/environment";
import type { EventView } from "../../../../game/engine/events";
import { layoutForest, type PlacedTree } from "../../../../game/engine/forest-layout";
import { cardPicker, testTree } from "../../../../game/engine/testing";
import { placeOf } from "../../../../game/engine/forest-spots";
import { landingMs, openingsOf, PLANTED, sceneMs, SHOW_AFTER_MS, STORM } from "../../../../game/scene-time";
import { asPrinted } from "./card-picture";
import { MIDDLE } from "./middle";
import { createMiddleIsland } from "./middle-island";
import { createForestWorld, type ForestWorld, type Showcase } from "./world";

const drawn = vi.hoisted(() => ({ camera: null as unknown, scene: null as unknown, times: 0, pixels: 0, fov: 0, prepared: [] as unknown[] }));

// jsdom has no WebGL, so only the drawing itself is replaced.
vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    shadowMap = {};
    info = { programs: [] };
    setPixelRatio(pixels: number) {
      drawn.pixels = pixels;
    }
    setSize() {}
    dispose() {}
    setRenderTarget() {}
    compile(root: Object3D) {
      drawn.prepared.push(root);
    }
    render(scene: unknown, camera: unknown) {
      Object.assign(drawn, { scene, camera, fov: (camera as PerspectiveCamera).fov, times: drawn.times + 1 });
    }
  }
}));
const box = new BoxGeometry(1, 1, 1);
box.computeBoundingBox();
/** The things whose detailed model was asked for. */
const detailed = new Set<string>();
vi.mock("./model-library", () => ({
  lookOf: (species: string | null, key: string, close: boolean) => {
    if (close) {
      detailed.add(key);
    }
    return { geometry: box, smooth: true, scale: species === "peacock-butterfly" ? 0.1 : 1 };
  },
  memberLook: () => box,
  caveLook: () => box
}));

const onPick = vi.fn();
const onVisit = vi.fn();
const onReady = vi.fn();
const onTake = vi.fn();
const onSpot = vi.fn();
const onPace = vi.fn();
let resized: () => void;
let shownId = "";
let world: ForestWorld;
/** One player's island; `another` is somebody else's than before. */
function show(trees: PlacedTree[], caveCount: number, another: boolean) {
  shownId = another ? `${shownId}+` : shownId;
  world.show([{ id: shownId, name: "Ana", trees, caveCount }], shownId);
}

let container: HTMLElement;
let now: number;
let frames: FrameRequestCallback[];
let setVisible: (visible: boolean) => void;

function start(reducedMotion = false, showcase?: Showcase, environment?: Environment) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reducedMotion && query.includes("reduced-motion") }));
  container = document.createElement("div");
  document.body.append(container);
  world = createForestWorld(container, { onPick, onVisit, onReady, onTake, onSpot, onPace }, showcase, environment);
}

beforeEach(() => {
  now = 0;
  frames = [];
  onPick.mockClear();
  onVisit.mockClear();
  onReady.mockClear();
  onTake.mockClear();
  onPace.mockClear();
  localStorage.clear();
  drawn.prepared = [];
  // Things that jsdom leaves out: drawing text and following a pointer.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.assign(HTMLCanvasElement.prototype, { setPointerCapture() {}, releasePointerCapture() {} });
  vi.stubGlobal("ResizeObserver", class { constructor(callback: () => void) { resized = callback; } observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
      setVisible = (visible) => callback([{ isIntersecting: visible }]);
    }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});

afterEach(() => {
  world.dispose();
  container.remove();
  vi.unstubAllGlobals();
});

function draw(milliseconds: number, turn = 20) {
  for (let elapsed = 0; elapsed <= milliseconds; elapsed += turn) {
    now += turn;
    frames.splice(0).forEach((callback) => callback(now));
  }
}

/** Trees in a row, 5.5 apart, starting at the middle. */
function forest(count: number): PlacedTree[] {
  return Array.from({ length: count }, (_, index) => ({ id: `t${index}`, face: null, position: [index * 5.5, 0, 0], dwellers: [] }));
}

/** As seen from the island, which moves away from the middle when it grows. */
const cameraAt = () => {
  const island = (drawn.scene as Scene).getObjectByName("t0")!.parent!;
  return island.worldToLocal((drawn.camera as PerspectiveCamera).position.clone()).toArray().map((value) => Number(value.toFixed(3)));
};

function framed(count: number) {
  show(forest(count), 0, true);
  draw(3000);
  return cameraAt();
}

describe("the forest camera", () => {
  it("glides back until a grown forest fits", () => {
    start();
    const whole = framed(8);
    const single = framed(1);

    show(forest(8), 0, false);
    draw(200);
    expect(cameraAt()).not.toEqual(single);
    expect(cameraAt()).not.toEqual(whole);
    draw(2000);
    expect(cameraAt()).toEqual(whole);
  });

  it("prepares the shaders of what is still to come once, and looks as before", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    start();
    draw(100);
    show(forest(1), 0, true);
    draw(3000);
    vi.advanceTimersByTime(3000);
    const count = drawn.prepared.length;
    // The scene as it is, and as it looks while it fades.
    expect(drawn.prepared.slice(-2)).toEqual([drawn.scene, drawn.scene]);
    expect(drawn.prepared.indexOf(drawn.scene)).toBe(count - 2);
    const seen: Material[] = [];
    (drawn.scene as Scene).getObjectByName("t0")!.parent!.traverse((child) => seen.push(...[(child as Mesh).material ?? []].flat()));
    expect(seen.filter(({ userData }) => userData.look).length).toBeGreaterThan(2);
    expect(seen.every(({ userData, opacity }) => !userData.look || opacity === 1)).toBe(true);
    show(forest(2), 0, false);
    draw(3000);
    vi.advanceTimersByTime(3000);
    expect(drawn.prepared).toHaveLength(count);
    vi.useRealTimers();
  });

  it("reports its first complete picture once", () => {
    start();
    expect(onReady).not.toHaveBeenCalled();
    show(forest(2), 0, true);
    draw(200);
    show(forest(3), 0, false);
    draw(200);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("stays where the player put it, until another forest is shown", () => {
    start();
    const whole = framed(8);
    framed(1);
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    draw(100);
    const chosen = cameraAt();

    show(forest(8), 0, false);
    draw(2000);
    expect(cameraAt()).toEqual(chosen);

    expect(framed(8)).toEqual(whole);
  });

  it("gives way when the player moves it during the glide", () => {
    start();
    framed(1);
    show(forest(8), 0, false);
    draw(200);
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    draw(20);
    const chosen = cameraAt();
    draw(2000);
    expect(cameraAt()).toEqual(chosen);
  });

  it("jumps instead of gliding when the player prefers reduced motion", () => {
    start(true);
    const whole = framed(8);
    framed(1);
    show(forest(8), 0, false);
    draw(0);
    expect(cameraAt()).toEqual(whole);
  });
});

const find = (name: string) => (drawn.scene as Scene).getObjectByName(name);
/** The share of its blades that a tree's grass shows. */
const grown = (name: string) => {
  const { geometry } = find(name) as Mesh;
  return geometry.drawRange.count / geometry.index!.count;
};
const at = (name: string) => find(name)!.position.clone();

describe("life in the forest", () => {
  const pick = cardPicker();
  const birch = pick.tree("birch");
  const hares = Array.from({ length: 6 }, () => pick.dweller("european-hare", "left"));
  const withHares = (count: number) => layoutForest([testTree("t0", birch, { left: hares.slice(0, count) })]);

  it("starts as bare soil, and grass spreads where a tree is planted", () => {
    start();
    show([], 0, true);
    draw(100);
    expect((drawn.scene as Scene).getObjectsByProperty("type", "Mesh").filter(({ name }) => name.startsWith("grass"))).toHaveLength(0);

    show(forest(1), 0, false);
    draw(600);
    expect(grown("grass-t0")).toBeLessThan(0.3);
    draw(4000);
    expect(grown("grass-t0")).toBe(1);
  });

  it("lets a tree grow and brings its dweller in afterwards", () => {
    start();
    show(withHares(1), 0, true);
    draw(500);
    expect(find("t0")!.scale.y).toBeGreaterThan(0.1);
    expect(find(hares[0])!.scale.y).toBeLessThan(0.01);
    draw(1300);
    const underway = at(hares[0]);
    draw(2500);
    expect(find("t0")!.scale.y).toBeCloseTo(1);
    expect(find(hares[0])!.scale.y).toBeCloseTo(1);
    expect(at(hares[0]).length()).toBeLessThan(underway.length() - 0.3);
  });

  it("calls a new animal to life with light that does not stay, but no tree", () => {
    start();
    show(withHares(1), 0, true);
    draw(5000);
    const lights = () => (drawn.scene as Scene).getObjectsByProperty("name", "awakening").length;
    expect(lights()).toBe(0);
    show(withHares(2), 0, false);
    draw(100);
    expect(lights()).toBe(1);
    draw(4000);
    expect(lights()).toBe(0);

    show([...withHares(2), { id: "new", face: null, position: [9, 0, 0], dwellers: [] }], 0, false);
    draw(100);
    expect(lights()).toBe(0);
  });

  it("keeps animals moving while somebody can see them", () => {
    start();
    show(withHares(1), 0, true);
    draw(4000);
    const home = at(hares[0]);
    let furthest = 0;
    for (let second = 0; second < 25; second += 1) {
      draw(1000);
      furthest = Math.max(furthest, at(hares[0]).distanceTo(home));
    }
    expect(furthest).toBeGreaterThan(0.5);

    setVisible(false);
    draw(100);
    const { times } = drawn;
    draw(1000);
    expect(drawn.times).toBe(times);
    setVisible(true);
    draw(100);
    expect(drawn.times).toBeGreaterThan(times);
  });

  it("lets the others make room instead of jumping aside", () => {
    start();
    show(withHares(2), 0, true);
    draw(12_000);
    show(withHares(6), 0, false);
    let before = at(hares[0]);
    let step = 0;
    for (let frame = 0; frame < 60; frame += 1) {
      draw(0);
      step = Math.max(step, at(hares[0]).distanceTo(before));
      before = at(hares[0]);
    }
    expect(step).toBeLessThan(0.12);
    expect(step).toBeGreaterThan(0);
  });

  it("shows one pair of eyes in the cave per card", () => {
    start();
    const eyes = () => (find("eyes") as InstancedMesh).count;
    const size = () => find("eyes")!.parent!.scale.x;
    show(forest(1), 0, true);
    draw(100);
    expect(eyes()).toBe(0);
    const empty = size();
    show(forest(1), 13, false);
    draw(100);
    expect(eyes()).toBe(26);
    // The cave grows little by little to make room for them.
    const growing = size();
    draw(4000);
    expect(growing).toBeLessThan(size());
    expect(size()).toBeGreaterThan(empty * 1.4);
  });

  it("shows everything at once and stands still when the player prefers reduced motion", () => {
    start(true);
    show(withHares(1), 0, true);
    draw(40);
    expect(find("t0")!.scale.y).toBe(1);
    expect(find(hares[0])!.scale.y).toBe(1);
    expect(grown("grass-t0")).toBe(1);
    expect(frames).toHaveLength(0);
  });

  it("forgets what is no longer in the forest", () => {
    start();
    show(withHares(2), 0, true);
    draw(100);
    show(withHares(1), 0, false);
    draw(100);
    expect(find(hares[1])).toBeUndefined();
    show([], 0, false);
    draw(100);
    expect(find("t0")).toBeUndefined();
    expect(find("grass-t0")).toBeUndefined();
  });
});

describe("the islands of all players", () => {
  const pick = cardPicker();
  const birches = Array.from({ length: 4 }, () => pick.tree("birch"));
  const table = (budiTrees = 1) => [
    { id: "ana", name: "Ana", trees: layoutForest([testTree("a0", birches[0])]), caveCount: 0 },
    { id: "budi", name: "Budi", trees: layoutForest(birches.slice(1, 1 + budiTrees).map((id, index) => testTree(`b${index}`, id))), caveCount: 2 }
  ];
  const islandOf = (tree: string) => find(tree)!.parent!;
  /** Where the camera is as the owner of this tree's island sees it. */
  const cameraFrom = (tree: string) => islandOf(tree).worldToLocal((drawn.camera as PerspectiveCamera).position.clone());

  /** The direction in which the camera looks, seen from above. */
  const looks = () => {
    const { x, z } = (drawn.camera as PerspectiveCamera).getWorldDirection(new Vector3());
    return Math.atan2(x, z);
  };

  it("shows everyone at once, facing outwards, and starts before the visited one", () => {
    start();
    world.show(table(), "ana");
    draw(2000);
    expect(islandOf("a0").position.distanceTo(islandOf("b0").position)).toBeGreaterThan(25);
    expect(cameraFrom("a0").z).toBeGreaterThan(5);
    // The camera stands at the player's own shore, so the clearing and the other forests lie behind their forest.
    expect(cameraFrom("b0").z).toBeLessThan(-20);
  });

  it("lets only the visited forest grow when the view opens", () => {
    start();
    world.show(table(), "ana");
    draw(60);
    expect(find("a0")!.scale.y).toBeLessThan(0.9);
    expect(find("b0")!.scale.y).toBe(1);
  });

  it("asks for the detailed models of one's own forest while the camera is still elsewhere, and for none that it will not need", () => {
    start();
    detailed.clear();
    // Budi's tree is too far away for them, also from where the camera goes.
    world.show(table(), "budi", "ana");
    expect([...detailed]).toEqual(["a0"]);
  });

  it("floats straight to another island without turning, also after the player moved the camera", () => {
    start();
    world.show(table(), "ana", "ana");
    draw(100);
    const before = looks();
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    world.show(table(), "budi", "ana");
    for (let step = 0; step < 30; step += 1) {
      draw(100);
      expect(Math.cos(looks() - before)).toBeCloseTo(1, 5);
    }
    // Budi's island faces the other way, so its cave is in front now.
    expect(cameraFrom("b0").z).toBeLessThan(-5);
  });

  it("keeps the camera with its island when a neighbour needs more room", () => {
    start();
    world.show(table(), "ana");
    draw(100);
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    draw(100);
    const [before, place] = [cameraFrom("a0"), islandOf("a0").position.clone()];
    const grown = [table()[0], { ...table()[1], trees: forest(6).map((tree) => ({ ...tree, id: `b-${tree.id}` })) }];
    world.show(grown, "ana");
    draw(1500);
    expect(islandOf("a0").position.distanceTo(place)).toBeGreaterThan(3);
    expect(cameraFrom("a0").distanceTo(before)).toBeLessThan(0.01);
  });

  it("backs away when the picture becomes narrow, unless the player moved the camera", () => {
    const setWidth = (value: number) => Object.defineProperty(container, "clientWidth", { value, configurable: true });
    start();
    Object.defineProperty(container, "clientHeight", { value: 600, configurable: true });
    world.show(table(), "ana");
    setWidth(900);
    resized();
    draw(1500);
    const wide = cameraFrom("a0").length();
    setWidth(300);
    resized();
    draw(1500);
    const narrow = cameraFrom("a0").length();
    expect(narrow).toBeGreaterThan(wide * 1.3);
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    draw(100);
    const own = cameraFrom("a0").length();
    setWidth(900);
    resized();
    draw(1500);
    expect(cameraFrom("a0").length()).toBeCloseTo(own);
  });

  it("visits another island on a click", () => {
    start();
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    world.show(table(), "ana");
    draw(100);
    const canvas = container.querySelector("canvas")!;
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
    const seen = islandOf("b0").position.clone().setY(3).project(drawn.camera as PerspectiveCamera);
    const [clientX, clientY] = [(seen.x + 1) * 400, (1 - seen.y) * 300];
    for (const type of ["pointerdown", "pointerup"]) {
      canvas.dispatchEvent(new MouseEvent(type, { clientX, clientY }));
    }
    expect(onVisit).toHaveBeenCalledWith("budi");
  });

  it("comes out of the mist once for a showcase, which cannot be moved", () => {
    const onReady = vi.fn();
    start(false, { onReady });
    world.show(table(), "ana");
    draw(50);
    const far = (drawn.camera as PerspectiveCamera).position.length();
    draw(6000);
    const camera = (drawn.camera as PerspectiveCamera).position;
    expect(camera.length()).toBeLessThan(far * 0.6);
    expect(onReady).toHaveBeenCalledTimes(1);

    const near = camera.length();
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 400 }));
    draw(50);
    expect(camera.length()).toBeCloseTo(near, 0);
  });

  it("raises a new banner when a player changes their name", () => {
    start();
    const forests = table();
    world.show(forests, "ana");
    draw(50);
    const before = islandOf("b0");
    world.show(forests.map((forest) => (forest.id === "budi" ? { ...forest, name: "Bima" } : forest)), "ana");
    draw(50);
    expect(islandOf("b0")).not.toBe(before);
  });
});

describe("the middle island", () => {
  const cards = cardPicker();
  const [oak, beech] = [cards.tree("oak"), cards.tree("beech")];
  const forests = [{ id: "ana", name: "Ana", trees: forest(1), caveCount: 0, points: 4 }, { id: "budi", name: "Budi", trees: [], caveCount: 0, points: null }];

  function open(insets = { top: 0, right: 0, bottom: 0, left: 0 }) {
    start();
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    container.querySelector("canvas")!.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
    resized();
    world.frame(insets);
    world.show(forests, "ana");
    world.table([oak, beech], 80, true);
    draw(100);
  }
  const seen = (name: string) => {
    // The real renderer does this for every picture.
    (drawn.camera as PerspectiveCamera).updateMatrixWorld();
    const at = find(name)!.getWorldPosition(new Vector3()).project(drawn.camera as PerspectiveCamera);
    return { clientX: (at.x + 1) * 400, clientY: (1 - at.y) * 300 };
  };
  const click = (at: { clientX: number; clientY: number }) => {
    for (const type of ["pointerdown", "pointerup"]) {
      container.querySelector("canvas")!.dispatchEvent(new MouseEvent(type, at));
    }
  };

  it("gives its cards", () => {
    open();
    world.show(forests, MIDDLE);
    draw(3000);
    click(seen(`clearing-${beech}`));
    expect(onTake).toHaveBeenLastCalledWith(beech);
    click(seen("deck"));
    expect(onTake).toHaveBeenLastCalledWith("deck");
  });

  it("lets the deck lie flat on the ground, with nothing of it in the snow", () => {
    const middle = createMiddleIsland(new Scene(), { value: 0 }, () => undefined);
    middle.show([], 160, true);
    const upOf = new Vector3(0, 0, 1).applyQuaternion(middle.poseOf("deck", true).quaternion!);
    expect(upOf.y).toBeCloseTo(1);
    middle.dispose();
  });

  it("lets a card leave the deck as it lies there, so it only has to turn over", () => {
    const middle = createMiddleIsland(new Scene(), { value: 0 }, () => undefined);
    middle.show([], 80, false);
    const upOf = (isSecret: boolean) => new Vector3(0, 1, 0).applyQuaternion(middle.poseOf("deck", isSecret).quaternion!);
    // The top of the picture points the same way on both sides of the card.
    expect(upOf(false).distanceTo(upOf(true))).toBeLessThan(0.001);
    middle.dispose();
  });

  it("rises above the island for the cards, rests there and comes back", () => {
    open();
    const before = (drawn.camera as PerspectiveCamera).position.clone();
    world.lookDown(true);
    draw(5000);
    const { position } = drawn.camera as PerspectiveCamera;
    const below = find("t0")!.getWorldPosition(new Vector3());
    expect(Math.hypot(position.x - below.x, position.z - below.z)).toBeLessThan(position.y * 0.3);
    const { times } = drawn;
    draw(1000);
    expect(drawn.times).toBeLessThanOrEqual(times + 1);
    world.lookDown(false);
    draw(3000);
    expect(position.distanceTo(before)).toBeLessThan(0.01);
  });

  it("fades only the models for the cards, and keeps the ground and its grass", () => {
    open();
    const looks = () => (find("t0") as Mesh).material as MeshStandardMaterial;
    const lying = () => find(`clearing-${beech}`)!.parent!;
    const seen = (object: Object3D | null): boolean => !object || (object.visible && seen(object.parent));
    world.lookDown(true);
    draw(300);
    expect(looks().opacity).toBeGreaterThan(0.2);
    expect(looks().opacity).toBeLessThan(0.8);
    expect(looks().transparent).toBe(true);
    draw(2000);
    for (const name of ["t0", "banner", "eyes"]) {
      expect(seen(find(name)!)).toBe(false);
    }
    expect(seen(lying())).toBe(false);
    expect(seen(find("grass-t0")!)).toBe(true);
    world.lookDown(false);
    draw(2000);
    expect(seen(find("t0")!)).toBe(true);
    expect(seen(find("banner")!)).toBe(true);
    expect(seen(lying())).toBe(true);
    expect([looks().opacity, looks().transparent]).toEqual([1, false]);
  });

  it("comes so near that the ground fills the picture behind the cards", () => {
    open();
    world.lookDown(true);
    draw(3000);
    const camera = drawn.camera as PerspectiveCamera;
    const height = camera.position.y;
    const island = find("t0")!.parent!.getWorldPosition(new Vector3());
    const corner = Math.tan((camera.fov * Math.PI) / 360) * height * Math.hypot(1, camera.aspect);
    expect(corner + Math.hypot(camera.position.x - island.x, camera.position.z - island.z)).toBeLessThan(12);
  });

  /** How straight the cards and the camera face this way: 1 is exactly. */
  const facing = (x: number, z: number) => {
    const { position } = drawn.camera as PerspectiveCamera;
    const card = find(`clearing-${oak}`)!;
    const foot = new Vector3(0, -1, 0).transformDirection(card.matrixWorld).setY(0).normalize();
    const forest = new Vector3(x, 0, z).normalize();
    return Math.min(foot.dot(forest), position.clone().setY(0).normalize().dot(forest));
  };

  it("faces the player's own forest, wherever the camera comes from", () => {
    open();
    const { x, z } = find("t0")!.parent!.position;
    world.show(forests, MIDDLE, "ana");
    draw(3000);
    expect(facing(x, z)).toBeGreaterThan(0.99);
    world.show(forests, "budi", "ana");
    draw(3000);
    world.show(forests, MIDDLE, "ana");
    draw(3000);
    expect(facing(x, z)).toBeGreaterThan(0.99);
    // The other player sees the same cards from the other side.
    world.show(forests, MIDDLE, "budi");
    draw(3000);
    expect(facing(-x, -z)).toBeGreaterThan(0.99);
  });

  it("faces the viewer also for what somebody else does there", () => {
    open();
    const { x, z } = find("t0")!.parent!.position;
    world.show(forests, "budi", "ana");
    draw(3000);
    void world.watch({ event: { type: "clear", id: 1, version: 1, playerId: "budi", cards: [oak] }, islandId: "budi", spot: null }, 10);
    draw(2000);
    expect(facing(x, z)).toBeGreaterThan(0.99);
  });

  it("finds the open spot nearest to the pointer, and none beyond the ground", () => {
    open();
    world.markSpots([1, 2, 3], 2);
    draw(2000);
    for (const spot of [1, 2, 3]) {
      const { clientX, clientY } = seen(`mark-${spot}`);
      expect(world.spotAt(clientX + 4, clientY)).toBe(spot);
    }
    expect(world.spotAt(0, 0)).toBeNull();
    click(seen("mark-3"));
    expect(onSpot).toHaveBeenLastCalledWith(3);
    world.markSpots(null, null);
    draw(100);
    expect(world.spotAt(400, 300)).toBeNull();
    expect(find("mark-1")).toBeUndefined();
  });

  it("means the tree whose crown is pointed at, if that tree is marked", () => {
    open();
    world.markSpots([0, 1, 2, 3, 4], null);
    draw(2000);
    const tree = find("t0") as Mesh;
    tree.geometry.computeBoundingBox();
    const top = tree.localToWorld(tree.geometry.boundingBox!.getCenter(new Vector3())).project(drawn.camera as PerspectiveCamera);
    const crown = [(top.x + 1) * 400, (1 - top.y) * 300] as const;
    expect(world.spotAt(...crown)).toBe(0);
    world.markSpots([1, 2, 3, 4], null);
    expect(world.spotAt(...crown)).not.toBe(0);
  });

  it("no longer shows a card that was taken", () => {
    open();
    world.table([beech], 80, true);
    draw(50);
    expect(find(`clearing-${oak}`)).toBeUndefined();
    expect(find(`clearing-${beech}`)).toBeTruthy();
  });

  it("changes the points on a sign without a new island", () => {
    open();
    const island = find("t0")!.parent!;
    const tag = island.getObjectByName("name-tag")!;
    expect(tag.userData.value).toBe(4);
    world.show([{ ...forests[0], points: 9 }, forests[1]], "ana");
    expect(tag.userData.value).toBe(9);
    expect(find("t0")!.parent).toBe(island);
  });

  it("shows the visited island beside a panel, not behind it", () => {
    open({ top: 0, right: 0, bottom: 0, left: 400 });
    draw(2000);
    expect(seen("t0").clientX).toBeGreaterThan(500);
  });
});

describe("the graphics settings of the world", () => {
  const pictures = (milliseconds: number, turn?: number) => {
    const before = drawn.times;
    draw(milliseconds, turn);
    return drawn.times - before;
  };
  beforeEach(() => vi.stubGlobal("devicePixelRatio", 3));

  it("keeps to the chosen frame rate", () => {
    start();
    framed(1);
    world.graphics({ quality: "high", frameRate: 30, showRate: false });
    expect(Math.abs(pictures(2000, 10) - 60)).toBeLessThan(4);
    world.graphics({ quality: "high", frameRate: null, showRate: false });
    expect(Math.abs(pictures(2000, 10) - 200)).toBeLessThan(4);
  });

  it("draws at once after the canvas changed, so it never stays empty", () => {
    start();
    framed(1);
    world.graphics({ quality: "high", frameRate: 30, showRate: false });
    draw(200, 5);
    for (const quality of ["low", "medium", "high"] as const) {
      world.graphics({ quality, frameRate: 30, showRate: false });
      draw(0, 5);
      world.graphics({ quality, frameRate: 30, showRate: false });
      resized();
      expect(pictures(0, 5)).toBe(1);
    }
  });

  it.each([["low", 1], ["medium", 2], ["high", 3]] as const)("draws the canyon at %s with %s banks of mist", (quality, banks) => {
    start();
    world.graphics({ quality, frameRate: 60, showRate: false });
    draw(50);
    expect((drawn.scene as Scene).children.filter(({ name, visible }) => name === "veil" && visible)).toHaveLength(banks);
  });

  it("lowers the detail by itself when the picture is slow, and says which one it uses", () => {
    start();
    framed(1);
    expect(drawn.pixels).toBe(2);
    draw(4500, 50);
    expect(drawn.pixels).toBe(1.5);
    expect(onPace.mock.lastCall![0]).toMatchObject({ level: "medium", struggling: false });
    draw(14_000, 50);
    expect(drawn.pixels).toBe(1);
    expect(onPace.mock.lastCall![0]).toMatchObject({ level: "low", struggling: true });
  });

  it("leaves a chosen level alone", () => {
    start();
    framed(1);
    world.graphics({ quality: "high", frameRate: 60, showRate: false });
    draw(10_000, 50);
    expect(drawn.pixels).toBe(2);
    expect(onPace.mock.lastCall![0]).toMatchObject({ level: "high", struggling: false });
  });

  it("starts with what this device chose before", () => {
    localStorage.setItem("forest-shuffle:graphics", JSON.stringify({ quality: "low", frameRate: 60, showRate: false }));
    start();
    expect(drawn.pixels).toBe(1);
  });
});

describe("a scene that everybody watches", () => {
  const forests = ["ana", "budi"].map((id) => ({ id, name: id, trees: forest(1), caveCount: 0 }));
  const event = (details: object) => ({ id: 1, version: 1, playerId: "budi", ...details }) as unknown as EventView;
  const plant = event({ type: "plant", cardId: null, as: "sapling", treeId: "t9" });
  const target = () => {
    const camera = drawn.camera as PerspectiveCamera;
    return camera.position.clone();
  };
  const find = (name: string) => (drawn.scene as Scene).getObjectByName(name);
  const open = (still = false) => {
    start(still);
    world.show(forests, "ana");
    world.table([], 100, false);
    draw(5000);
  };
  const watch = (what: EventView, spot: number | null = 2) => void world.watch({ event: what, islandId: "budi", spot }, 4000);

  it("goes to another island and gives the camera back where it was", () => {
    open();
    const home = target();
    watch(plant);
    draw(3000);
    expect(target().distanceTo(home)).toBeGreaterThan(20);
    world.endWatch();
    draw(3000);
    expect(target().distanceTo(home)).toBeLessThan(0.01);
  });

  it("lets no island lose its shadows or its grass while the camera is on its way", () => {
    open();
    const lights = () => (drawn.scene as Scene).children.filter((child) => (child as DirectionalLight).isDirectionalLight) as DirectionalLight[];
    const shaded = () => lights().filter(({ shadow }) => shadow.intensity === 1).length;
    const blades = () => {
      const seen: number[] = [];
      (drawn.scene as Scene).traverseVisible(({ name, scale }) => name.startsWith("grass-") && seen.push(scale.y));
      return seen;
    };
    draw(1000);
    const [before, lit] = [blades(), lights().find(({ shadow }) => shadow.intensity === 1)!];
    const home = lit.target.position.clone();
    expect(before.length).toBeGreaterThan(0);
    watch(plant);
    draw(450);
    expect(shaded()).toBe(2);
    expect(lit.target.position.distanceTo(home)).toBe(0);
    expect(blades().filter((height) => height === 1).length).toBeGreaterThanOrEqual(before.length);
  });

  it("stays at a scene until the next one, also when the forests are shown again", () => {
    open();
    const home = target();
    watch(plant);
    draw(3000);
    const there = target();
    world.linger();
    world.show(forests, "ana");
    draw(3000);
    expect(target().distanceTo(there)).toBeLessThan(0.01);
    world.endWatch();
    draw(3000);
    expect(target().distanceTo(home)).toBeLessThan(0.01);
  });

  it("goes to the clearing for a card that is turned over, and shows it to everybody", () => {
    open();
    watch(plant);
    draw(3000);
    const there = target();
    const oak = cardPicker().tree("oak");
    watch(event({ type: "reveal", cardId: oak }), null);
    draw(1100);
    expect(target().distanceTo(there)).toBeGreaterThan(10);
    expect(Math.hypot(target().x, target().z)).toBeLessThan(20);
    expect(isShown(oak)).toBe(true);
    // It lies in the clearing before the real one takes its place, and is gone with the scene.
    draw(3000);
    world.table([oak], 99, false);
    draw(100);
    liesWhere(oak);
    world.endWatch();
    expect(find(`flying-${oak}`)).toBeUndefined();
  });

  /** A card in the air and the one in the clearing are the same to the eye. */
  const liesWhere = (cardId: string) => {
    const [flying, lying] = [find(`flying-${cardId}`)!, find(`clearing-${cardId}`)!];
    expect(flying.getWorldPosition(new Vector3()).distanceTo(lying.getWorldPosition(new Vector3()))).toBeLessThan(0.01);
    expect(flying.getWorldQuaternion(new Quaternion()).angleTo(lying.getWorldQuaternion(new Quaternion()))).toBeLessThan(0.01);
  };

  /** In the middle of the picture, large enough to be read. */
  const isShown = (cardId: string) => {
    const camera = drawn.camera as PerspectiveCamera;
    camera.updateMatrixWorld();
    const card = find(`flying-${cardId}`)!;
    const at = card.getWorldPosition(new Vector3());
    const seen = at.clone().project(camera);
    return Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.2 && at.distanceTo(camera.position) < 12;
  };

  it("shows what somebody pays with before it lies in the clearing", () => {
    open();
    const pick = cardPicker();
    const paid = [pick.tree("oak"), pick.tree("birch")];
    watch(event({ type: "pay", cards: paid }), null);
    draw(1300);
    expect(paid.map(isShown)).toEqual([true, true]);
    draw(2000);
    world.table(paid, 100, false);
    draw(100);
    paid.forEach(liesWhere);
    world.endWatch();
    expect(paid.map((cardId) => find(`flying-${cardId}`))).toEqual([undefined, undefined]);
  });

  it("lets one's own card go on from where it left the hand", () => {
    open();
    vi.spyOn(container.querySelector("canvas")!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 800, 600));
    const oak = cardPicker().tree("oak");
    world.leave(oak, { left: 500, top: 400, width: 80, height: 112 });
    void world.watch({ event: event({ type: "pay", cards: [oak], playerId: "ana" }), islandId: "ana", spot: null }, 4000);
    draw(20);
    const camera = drawn.camera as PerspectiveCamera;
    camera.updateMatrixWorld();
    const at = find(`flying-${oak}`)!.getWorldPosition(new Vector3()).project(camera);
    expect([(at.x + 1) * 400, (1 - at.y) * 300].map(Math.round)).toEqual([540, 456]);
    expect(find(`flying-${oak}`)!.visible).toBe(true);
  });

  it("takes a card out of the clearing while everybody sees it go, and names nothing secret", () => {
    open();
    const oak = cardPicker().tree("oak");
    world.table([oak], 100, false);
    watch(event({ type: "draw", cause: "turn", cards: [{ cardId: oak, from: "clearing" }, { cardId: null, from: "deck" }] }), null);
    draw(1500);
    expect(isShown(oak)).toBe(true);
    expect(find(`clearing-${oak}`)!.visible).toBe(false);
    expect(find("flying-face-down")).toBeTruthy();
    world.endWatch();
    expect(find(`clearing-${oak}`)!.visible).toBe(true);
  });

  it("turns all cards of a draw over in their places, and lets a winter card vanish from its own", () => {
    open();
    const oak = cardPicker().tree("oak");
    const four = event({ type: "draw", cause: "turn", cards: Array.from({ length: 4 }, (_, index) => ({ cardId: index === 0 ? oak : null, from: "deck" as const })), winters: [{ slot: 1, stage: 2 }] });
    const [first, winter, next] = openingsOf(four);
    const faceDown = () => (drawn.scene as Scene).getObjectsByProperty("name", "flying-face-down").filter(({ visible }) => visible).length;
    void world.watch({ event: four, islandId: "budi", spot: null }, sceneMs(four, false));
    draw(first.at);
    // Oak and winter have names, but still show their backs like the other two.
    expect([oak, "winter-2"].map((cardId) => Boolean(find(`flying-${cardId}`)?.visible))).toEqual([true, true]);
    expect(faceDown()).toBe(2);
    const place = find("flying-winter-2")!.position.clone();
    draw(winter.openAt - first.at + 300);
    expect(find("flying-winter-2")!.visible).toBe(true);
    draw(next.at - winter.openAt + 100);
    expect(find("flying-winter-2")).toBeUndefined();
    expect((drawn.scene as Scene).getObjectsByProperty("name", "flying-face-down").some(({ position }) => position.distanceTo(place) < 3)).toBe(true);
  });

  it("pulls the view towards a card that trembles, and lets go when it was nothing", () => {
    open();
    const tense = event({ type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }], slots: 1, tense: [0] });
    const [card] = openingsOf(tense);
    void world.watch({ event: tense, islandId: "budi", spot: null }, sceneMs(tense, false));
    draw(card.at - 40);
    expect(drawn.fov).toBe(40);
    draw(card.flipAt - card.at);
    expect(drawn.fov).toBeGreaterThan(60);
    // Only the picture is strained; the camera itself stays where it was.
    expect((drawn.camera as PerspectiveCamera).fov).toBe(40);
    draw(card.overAt - card.flipAt + 40);
    expect(drawn.fov).toBe(40);
  });

  it("does not let go after the last winter card before the storm hides everything", () => {
    open();
    const last = event({ type: "draw", cause: "turn", cards: [], slots: 1, winters: [{ slot: 0, stage: 3 }], tense: [0] });
    void world.watch({ event: last, islandId: "budi", spot: null }, sceneMs(last, false));
    draw(sceneMs(last, false) + 100);
    void world.watch({ event: event({ type: "winter", stage: 3 }), islandId: "budi", spot: null }, STORM.ms);
    draw(1000);
    expect(drawn.fov).toBe(66);
    draw(STORM.whiteBy);
    expect(drawn.fov).toBe(40);
  });

  it("rises to the view of all islands only behind the storm, and stays there for the count", () => {
    open();
    const eye = () => (drawn.camera as PerspectiveCamera).position.clone();
    const last = event({ type: "draw", cause: "turn", cards: [], slots: 1, winters: [{ slot: 0, stage: 3 }], tense: [0] });
    void world.watch({ event: last, islandId: "budi", spot: null }, sceneMs(last, false));
    draw(sceneMs(last, false) + 200);
    const atTheCard = eye();
    void world.watch({ event: event({ type: "winter", stage: 3 }), islandId: "budi", spot: null }, STORM.ms);
    draw(STORM.whiteBy - 100);
    expect(eye().distanceTo(atTheCard)).toBeLessThan(0.01);
    draw(200);
    const above = eye();
    expect(above.y).toBeGreaterThan(atTheCard.y + 5);
    // The count begins while the storm goes on, and the storm ends after that.
    world.overview("all");
    draw(1500);
    world.endWatch();
    draw(1500);
    expect(eye().distanceTo(above)).toBeLessThan(0.01);
  });

  it("leaves the last winter card where it is until the storm hides it", () => {
    open();
    const last = event({ type: "draw", cause: "turn", cards: [], slots: 2, winters: [{ slot: 0, stage: 3 }], tense: [0] });
    void world.watch({ event: last, islandId: "budi", spot: null }, sceneMs(last, false));
    draw(sceneMs(last, false) + 200);
    void world.watch({ event: event({ type: "winter", stage: 3 }), islandId: "budi", spot: null }, STORM.ms);
    draw(1000);
    expect(find("flying-winter-3")).toBeTruthy();
    expect(find("flying-face-down")).toBeTruthy();
    draw(STORM.whiteBy);
    expect(find("flying-winter-3")).toBeUndefined();
    expect(find("flying-face-down")).toBeUndefined();
  });

  it("deals to every island, and only shows the player their own cards", () => {
    open();
    const cards = baseCards.slice(0, 6).map(({ id }) => id);
    const deal = event({ type: "deal", hands: [{ playerId: "ana", cards }, { playerId: "budi", cards: Array<null>(6).fill(null) }] });
    void world.watch({ event: deal, islandId: "budi", spot: null }, sceneMs(deal, false));
    draw(landingMs(deal, false) - 700);
    expect(cards.every((cardId) => find(`flying-${cardId}`)?.visible)).toBe(true);
    draw(900);
    expect(cards.some((cardId) => find(`flying-${cardId}`))).toBe(false);
  });

  it("lets the wind blow a full clearing away, never into the ground", () => {
    open();
    const cards = baseCards.slice(0, 10).map(({ id }) => id);
    world.table(cards, 100, false);
    watch(event({ type: "clear", cards }), null);
    draw(20);
    cards.forEach((cardId) => {
      expect(find(`clearing-${cardId}`)!.visible).toBe(false);
      expect(find(`flying-${cardId}`)!.visible).toBe(true);
      liesWhere(cardId);
    });
    for (let step = 0; step < 30; step += 1) {
      draw(80);
      cards.forEach((cardId) => expect(find(`flying-${cardId}`)?.position.y ?? 1).toBeGreaterThan(0));
    }
    draw(1000);
    expect(cards.some((cardId) => find(`flying-${cardId}`))).toBe(false);
  });

  it("lets the cards in the clearing make room instead of jumping aside", () => {
    open();
    const cards = baseCards.slice(0, 6).map(({ id }) => id);
    world.table(cards.slice(0, 5), 100, false);
    draw(100);
    const where = () => find(`clearing-${cards[0]}`)!.position.clone();
    const before = where();
    world.table(cards, 100, false);
    expect(where().distanceTo(before)).toBe(0);
    draw(1500);
    expect(where().distanceTo(before)).toBeGreaterThan(0.1);
  });

  it("raises what the player picked", () => {
    open();
    const oak = cardPicker().tree("oak");
    world.table([oak], 100, true);
    const height = () => find(`clearing-${oak}`)!.position.y;
    const before = height();
    world.pick([oak]);
    draw(1000);
    expect(height()).toBeGreaterThan(before);
    world.pick([]);
    draw(1000);
    expect(height()).toBeCloseTo(before);
  });

  it("does not let anyone move the camera or press an island meanwhile", () => {
    open();
    watch(plant);
    draw(3000);
    const bounds = find("t0")!;
    expect(bounds).toBeTruthy();
    const canvas = container.querySelector("canvas")!;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 800, height: 600 } as DOMRect);
    for (const type of ["pointerdown", "pointerup"]) {
      canvas.dispatchEvent(new MouseEvent(type, { clientX: 400, clientY: 300 }));
    }
    expect(onVisit).not.toHaveBeenCalled();
  });

  it("clears the view of what is planted, and brings the trees back afterwards", () => {
    const row = Array.from({ length: 9 }, (_, spot) => ({ id: `t${spot}`, face: null, position: [placeOf(spot)[0], 0, placeOf(spot)[1]] as const, dwellers: [] }));
    const oak = layoutForest([testTree("oak", cardPicker().tree("oak"))])[0].face;
    start();
    world.show([{ id: "budi", name: "budi", trees: row.map((tree) => ({ ...tree, face: oak })), caveCount: 0 }], "budi");
    draw(5000);
    const faint = () => row.filter(({ id }) => ((find(id) as Mesh).material as Material).opacity < 0.5).map(({ id }) => id);
    expect(faint()).toEqual([]);
    const behind = row.reduce((best, tree) => (tree.position[2] < best.position[2] ? tree : best));
    void world.watch({ event: event({ type: "plant", cardId: null, as: "dweller", treeId: behind.id }), islandId: "budi", spot: Number(behind.id.slice(1)) }, 4000);
    draw(2000);
    expect(faint().length).toBeGreaterThan(0);
    expect(faint()).not.toContain(behind.id);
    world.linger();
    draw(1000);
    expect(faint()).toEqual([]);
  });

  it("presses the card into the ground, from which its tree then comes", () => {
    open();
    watch(plant);
    const { riseMs, holdMs, leaveMs, pressMs } = PLANTED;
    const touches = SHOW_AFTER_MS + riseMs + holdMs + leaveMs;
    draw(touches);
    const stands = find("flying-face-down")!.position.y;
    expect(find("dig")!.visible).toBe(true);
    draw(landingMs(plant, false) - touches);
    expect(find("flying-face-down")!.position.y).toBeLessThan(stands - 0.5);
    draw(pressMs);
    expect(find("flying-face-down")).toBeUndefined();
    // The ground settles on its own, also when the scene is over.
    world.endWatch();
    expect(find("dig")).toBeTruthy();
    draw(4000);
    expect(find("dig")).toBeUndefined();
  });

  it("keeps the hole and its card where they are on the island, also when the island makes room", () => {
    open();
    watch(plant);
    draw(landingMs(plant, false) - 20);
    const island = find("dig")!.parent!;
    const on = (name: string) => island.worldToLocal(find(name)!.getWorldPosition(new Vector3()));
    const eye = () => island.worldToLocal((drawn.camera as PerspectiveCamera).position.clone());
    const [hole, card, seen, berth] = [on("dig"), on("flying-face-down"), eye(), island.position.clone()];
    world.show([forests[0], { ...forests[1], trees: forest(6) }], "ana");
    for (let step = 0; step < 6; step += 1) {
      draw(200);
      expect(on("dig").distanceTo(hole)).toBeLessThan(0.001);
      // Nor does it slide through the picture.
      expect(eye().distanceTo(seen)).toBeLessThan(0.01);
      const now = find("flying-face-down") && on("flying-face-down");
      if (now) {
        expect(Math.hypot(now.x - card.x, now.z - card.z)).toBeLessThan(0.001);
      }
    }
    expect(island.position.distanceTo(berth)).toBeGreaterThan(3);
  });

  it("jumps there and back with reduced motion, without flying cards", () => {
    open(true);
    const home = target();
    watch(plant);
    expect(find("flying-face-down")).toBeUndefined();
    draw(40);
    const there = target();
    expect(there.distanceTo(home)).toBeGreaterThan(20);
    world.endWatch();
    draw(40);
    expect(target().distanceTo(home)).toBeLessThan(0.01);
  });

  it("does not let the player move the camera until the cards are gone", () => {
    open();
    world.lookDown(true);
    draw(3000);
    const { position } = drawn.camera as PerspectiveCamera;
    const above = position.clone();
    const wheel = () => container.querySelector("canvas")!.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    wheel();
    draw(300);
    expect(position.distanceTo(above)).toBeLessThan(0.001);
    // Neither does a scene that is watched on the way give it back too early.
    world.lookDown(false);
    watch(plant);
    draw(500);
    world.lookDown(true);
    world.endWatch();
    draw(3000);
    wheel();
    draw(300);
    expect(position.distanceTo(above)).toBeLessThan(0.01);
    world.lookDown(false);
    draw(3000);
    const home = position.clone();
    wheel();
    draw(300);
    expect(position.distanceTo(home)).toBeGreaterThan(0.1);
  });

  it("frees the camera when the cards cover the world halfway", () => {
    open();
    const home = target();
    watch(plant);
    draw(500);
    world.lookDown(true);
    draw(3000);
    world.endWatch();
    world.lookDown(false);
    draw(3000);
    expect(target().distanceTo(home)).toBeLessThan(0.01);
    expect(find("flying-face-down")).toBeUndefined();
  });

  it("ends on time, also when nothing is drawn", async () => {
    open();
    vi.useFakeTimers();
    const over = vi.fn();
    void world.watch({ event: plant, islandId: "budi", spot: 2 }, 4000).then(over);
    await vi.advanceTimersByTimeAsync(4000);
    expect(over).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe("winter in the world", () => {
  const forests = ["ana", "budi", "citra"].map((id) => ({ id, name: id, trees: forest(2), caveCount: 0 }));
  const find = (name: string) => (drawn.scene as Scene).getObjectByName(name);
  /** What the shader of a thing is told about the snow on it. */
  const snowOf = (thing: Object3D) => {
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: "", fragmentShader: "" };
    const material = (thing as Mesh).material as Material;
    material.onBeforeCompile(shader as never, null as never);
    return shader.uniforms.uSnow.value;
  };
  const depths = () => ((drawn.scene as Scene).children.filter((child) => child.getObjectByName("t0"))).map((island) => snowOf(island.getObjectByName("cliffs")!));
  const middle = () => snowOf(find(MIDDLE)!.getObjectByName("cliffs")!);
  const flakes = () => {
    const points = find("flakes") as Points;
    return points.visible ? points.geometry.drawRange.count : 0;
  };
  const open = (still = false) => {
    start(still);
    world.show(forests, "ana");
    draw(5000);
  };

  it.each([[0, 0], [1, 0.45], [2, 1], [3, 1]])("after %s winter cards it lies %s deep, on everything", (stage, depth) => {
    open();
    world.winter(stage);
    draw(3000);
    expect([...depths(), middle(), snowOf(find("stacks")!)]).toEqual(Array(5).fill(depth));
  });

  it("takes the gold out of the light with every winter card, and out of the haze with it", () => {
    open();
    const light = () => {
      const { color, intensity } = (drawn.scene as Scene).children.find((child) => (child as DirectionalLight).isDirectionalLight) as DirectionalLight;
      const haze = ((drawn.scene as Scene).fog as FogExp2).color;
      return { warmth: color.r - color.b, intensity, haze: haze.r - haze.b };
    };
    const seen = [light(), ...[1, 2, 3].map((stage) => {
      world.winter(stage);
      draw(3000);
      return light();
    })];
    for (const [earlier, later] of [[0, 1], [1, 2], [2, 3]]) {
      expect(seen[later].warmth).toBeLessThan(seen[earlier].warmth);
      expect(seen[later].intensity).toBeLessThan(seen[earlier].intensity);
      expect(seen[later].haze).toBeLessThan(seen[earlier].haze);
    }
    expect(seen[0].warmth).toBeGreaterThan(0);
    expect(seen[3].warmth).toBeLessThan(0);
  });

  it("never colours the name of a player", () => {
    open();
    const labels: Material[] = [];
    (drawn.scene as Scene).traverse((thing) => {
      if ((thing as Object3D & { isSprite?: boolean }).isSprite) labels.push((thing as Mesh).material as Material);
    });
    expect(labels.length).toBeGreaterThan(0);
    labels.forEach((material) => expect(material).toMatchObject(asPrinted));
  });

  it("is there at once when a game is opened in winter", () => {
    open();
    world.winter(2, { calm: true });
    draw(20);
    expect(depths()).toEqual([1, 1, 1]);
  });

  it("reaches the outer islands after the middle", () => {
    open();
    world.winter(1);
    draw(1200);
    expect(middle()).toBeCloseTo(0.45);
    expect(depths()[0]).toBe(0);
  });

  it("covers a tree and its grass planted in winter, but no animal", () => {
    open();
    world.winter(2);
    draw(3000);
    const pick = cardPicker();
    const trees = layoutForest([testTree("new", pick.tree("oak"), { top: [pick.dweller("red-squirrel", "top")] })]);
    world.show(forests.map((shown) => (shown.id === "ana" ? { ...shown, trees } : shown)), "ana");
    draw(3000);
    expect(snowOf(find("new")!)).toBe(1);
    expect(snowOf(find("grass-new")!)).toBe(1);
    expect(snowOf(find(trees[0].dwellers[0].key)!)).toBe(0);
  });

  /** Which islands show something, by seat. */
  const shown = (name: string) => (drawn.scene as Scene).children.filter((child) => child.getObjectByName("t0")).map((island) => Boolean(island.getObjectByName(name)?.visible));

  it("brings spring to the winner's island and hills of snow to all others, and comes back", () => {
    open();
    // The deck ran out before the last winter card came.
    world.winter(1);
    draw(3000);
    expect([shown("snow-hills"), shown("flowers")].flat()).toEqual(Array(6).fill(false));
    world.bloom(["budi"]);
    draw(3000);
    expect(depths()).toEqual([1, 0, 1]);
    expect(shown("flowers")).toEqual([false, true, false]);
    expect(shown("snow-hills")).toEqual([true, false, true]);
    expect(flakes()).toBe(0);
    // Steam rises where the snow has melted, and is gone soon after.
    expect(shown("steam")).toEqual([false, true, false]);
    draw(6000);
    expect(shown("steam")).toEqual([false, false, false]);
    world.bloom(null);
    draw(3000);
    depths().forEach((depth) => expect(depth).toBeCloseTo(0.45));
    expect([shown("snow-hills"), shown("flowers")].flat()).toEqual(Array(6).fill(false));
  });

  it("lets leaves fall until the second winter", () => {
    open();
    world.show(forests.map((shown) => ({ ...shown, trees: layoutForest([testTree("t0", cardPicker().tree("oak"))]) })), "ana");
    draw(3000);
    const leaves = () => shown("leaves")[0];
    expect(leaves()).toBe(true);
    world.winter(1);
    draw(3000);
    expect(leaves()).toBe(true);
    world.winter(2);
    draw(3000);
    expect(leaves()).toBe(false);
  });

  it("lets as many flakes fall as the graphics level allows, and none with reduced motion", () => {
    open();
    expect(flakes()).toBe(0);
    world.winter(1);
    expect(flakes()).toBe(1800);
    world.winter(2);
    expect(flakes()).toBe(2200);
    world.graphics({ quality: "low", frameRate: 60, showRate: false });
    expect(flakes()).toBe(650);
    world.dispose();
    open(true);
    world.winter(2);
    draw(40);
    expect(flakes()).toBe(0);
    expect(depths()).toEqual([1, 1, 1]);
  });

  it("stays green on the home page", () => {
    start(false, { onReady: vi.fn() });
    world.show([{ id: "a", name: "", trees: forest(2), caveCount: 0 }], "a");
    draw(1000);
    expect(depths()).toEqual([0]);
    expect(flakes()).toBe(0);
  });
});

describe("the final count in the world", () => {
  const pick = cardPicker();
  const squirrel = pick.dweller("red-squirrel", "top");
  const trees = layoutForest([testTree("lit", pick.tree("oak"), { top: [squirrel] })]);
  const forests = ["ana", "budi"].map((id) => ({ id, name: id, trees: id === "ana" ? trees : forest(1), caveCount: 0, points: 9 }));
  const find = (name: string) => (drawn.scene as Scene).getObjectByName(name) as Mesh;
  const glows = (name: string) => (find(name).material as MeshStandardMaterial).emissive.getHex() > 0;
  const tags = () => {
    const found: Array<[boolean, unknown]> = [];
    (drawn.scene as Scene).traverse((thing) => thing.name === "name-tag" && found.push([thing.visible, thing.userData.value]));
    return found;
  };
  const position = () => (drawn.camera as PerspectiveCamera).position.clone();
  const open = () => {
    start(false);
    world.show(forests, "ana");
    draw(5000);
  };

  it("sees every island, and no sign tells a total before its time", () => {
    open();
    world.overview("all");
    draw(3000);
    const camera = drawn.camera as PerspectiveCamera;
    const signs: Vector3[] = [];
    (drawn.scene as Scene).traverse((thing) => thing.name === "name-tag" && signs.push(thing.getWorldPosition(new Vector3()).project(camera)));
    expect(signs.length).toBeGreaterThanOrEqual(2);
    signs.forEach(({ x, y }) => expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1));
    expect(tags().map(([, value]) => value).filter((value) => value === 9)).toHaveLength(0);
    world.highlight("trees", { ana: "+5", budi: "+0" });
    draw(40);
    expect(tags()).toEqual(expect.arrayContaining([[true, "+5"], [true, "+0"]]));
  });

  it("lets the sun shine on whoever plays, and in the end only on the winner", () => {
    open();
    const lit = () => {
      const beams = (drawn.scene as Scene).getObjectsByProperty("name", "sunbeam");
      return ["ana", "budi"].filter((_, seat) => beams.some(({ position: { x, z } }) => {
        const island = (drawn.scene as Scene).getObjectByName(seat === 0 ? "lit" : "t0")!.parent!.position;
        return Math.hypot(x - island.x, z - island.z) < 0.01;
      }));
    };
    expect(lit()).toEqual([]);
    world.shine("ana");
    draw(2000);
    expect(lit()).toEqual(["ana"]);
    world.shine("budi");
    draw(200);
    expect(lit()).toEqual(["ana", "budi"]);
    draw(2000);
    expect(lit()).toEqual(["budi"]);
    world.shine(null);
    world.bloom(["ana"]);
    draw(2000);
    expect(lit()).toEqual(["ana"]);
    world.bloom(null);
    draw(2000);
    expect(lit()).toEqual([]);
  });

  it("lights up only what is being counted", () => {
    open();
    world.highlight("above");
    expect([glows(squirrel), glows("lit")]).toEqual([true, false]);
    world.highlight("trees");
    expect([glows(squirrel), glows("lit")]).toEqual([false, true]);
    world.highlight(null);
    expect([glows(squirrel), glows("lit")]).toEqual([false, false]);
  });

  it("stays with the winner when the last scene ends, and gives the camera back afterwards", () => {
    open();
    const home = position();
    void world.watch({ event: { type: "draw", cards: [] } as unknown as EventView, islandId: "ana", spot: null }, 10);
    world.overview({ islandId: "budi" });
    world.endWatch();
    draw(3000);
    expect(position().distanceTo(home)).toBeGreaterThan(20);
    world.overview(null);
    draw(3000);
    expect(position().distanceTo(home)).toBeLessThan(0.01);
    expect(tags().map(([, value]) => value)).toEqual(expect.arrayContaining([9]));
  });
});

describe("a flock of butterflies", () => {
  const oneCard = () => {
    const pick = cardPicker();
    start();
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    show(layoutForest([testTree("t0", pick.tree("oak"), { top: [pick.dweller("peacock-butterfly", "top")] })]), 0, true);
    draw(3500);
    const flock = (drawn.scene as Scene).getObjectByName("crowd") as InstancedMesh;
    const placeOfFirst = () => {
      const matrix = flock.matrix.clone();
      flock.updateWorldMatrix(true, false);
      flock.getMatrixAt(0, matrix);
      return flock.localToWorld(new Vector3().setFromMatrixPosition(matrix));
    };
    return { flock, placeOfFirst, first: flock.parent! };
  };

  it("belongs to one card, and stays at the branch while the first of them flies off", () => {
    const { flock, placeOfFirst, first } = oneCard();
    expect(flock.count).toBeGreaterThanOrEqual(1);
    const seat = first.getWorldPosition(new Vector3());
    let furthest = 0;
    for (let step = 0; step < 300; step += 1) {
      draw(100, 50);
      furthest = Math.max(furthest, first.getWorldPosition(new Vector3()).distanceTo(seat));
      expect(placeOfFirst().distanceTo(seat)).toBeLessThan(1.1);
    }
    expect(furthest).toBeGreaterThan(1.5);
  });

  it("opens its card when any of them is clicked", () => {
    const { placeOfFirst } = oneCard();
    const canvas = container.querySelector("canvas")!;
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
    const { x, y } = placeOfFirst().project(drawn.camera as PerspectiveCamera);
    for (const type of ["pointerdown", "pointerup"]) {
      canvas.dispatchEvent(new MouseEvent(type, { clientX: ((x + 1) / 2) * 800, clientY: ((1 - y) / 2) * 600 }));
    }
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ species: "peacock-butterfly" }));
  });
});

describe("an animal or tree that is pressed", () => {
  const pick = cardPicker();
  const hare = pick.dweller("european-hare", "left");
  const trees = () => layoutForest([testTree("t0", pick.tree("oak"), { left: [hare] }), testTree("t1", pick.tree("birch"))]);
  const eye = () => (drawn.camera as PerspectiveCamera).position.clone();
  const whereIs = (name: string) => (drawn.scene as Scene).getObjectByName(name)!.getWorldPosition(new Vector3());
  let forest: PlacedTree[];

  function press(name: string, lift = 0) {
    const canvas = container.querySelector("canvas")!;
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, 600);
    const { x, y } = whereIs(name).add(new Vector3(0, lift, 0)).project(drawn.camera as PerspectiveCamera);
    for (const type of ["pointerdown", "pointerup"]) {
      canvas.dispatchEvent(new MouseEvent(type, { clientX: ((x + 1) / 2) * 800, clientY: ((1 - y) / 2) * 600 }));
    }
  }
  const open = () => {
    forest = trees();
    start();
    Object.defineProperty(container, "clientWidth", { value: 800 });
    Object.defineProperty(container, "clientHeight", { value: 600 });
    show(forest, 0, true);
    draw(4000);
  };

  it("is where the camera goes, and it stays with it wherever it hops", () => {
    open();
    const before = eye();
    press(hare);
    expect(onPick).toHaveBeenLastCalledWith(expect.objectContaining({ species: "european-hare" }));
    draw(2000);
    let furthest = 0;
    const from = whereIs(hare);
    for (let step = 0; step < 200; step += 1) {
      draw(100, 50);
      expect(eye().distanceTo(whereIs(hare))).toBeLessThan(5.5);
      const seen = whereIs(hare).project(drawn.camera as PerspectiveCamera);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.6);
      furthest = Math.max(furthest, whereIs(hare).distanceTo(from));
    }
    expect(furthest).toBeGreaterThan(0.4);
    world.letGo();
    expect(onPick).toHaveBeenLastCalledWith(null);
    draw(3000);
    expect(eye().distanceTo(before)).toBeLessThan(0.01);
  });

  it("is let go for a scene, after which the camera is back where it was", () => {
    open();
    const before = eye();
    press("t1");
    expect(onPick).toHaveBeenLastCalledWith(expect.objectContaining({ species: "birch" }));
    draw(2000);
    expect(eye().distanceTo(before)).toBeGreaterThan(1);
    void world.watch({ event: { type: "cave", playerId: "ana", cards: null, count: 1, from: "hand" } as unknown as EventView, islandId: shownId, spot: null }, 10);
    expect(onPick).toHaveBeenLastCalledWith(null);
    draw(2000);
    world.endWatch();
    draw(3000);
    expect(eye().distanceTo(before)).toBeLessThan(0.01);
  });

  it("is seen from the same place, whether its card came before or after the camera left", () => {
    const beside = { top: 0, right: 600, bottom: 0, left: 0 };
    open();
    world.frame(beside);
    press("t1");
    draw(3000);
    const wanted = eye();
    press("t1");
    world.frame({ top: 90, right: 0, bottom: 160, left: 0 });
    draw(3000);
    world.frame(beside);
    draw(3000);
    expect(eye().distanceTo(wanted)).toBeLessThan(0.01);
  });

  it("is let go when it is gone", () => {
    open();
    press(hare);
    draw(1500);
    show(layoutForest([testTree("t1", pick.tree("oak"))]), 0, false);
    draw(100);
    expect(onPick).toHaveBeenLastCalledWith(null);
  });
});

describe("a mole", () => {
  it("is already there on the home page, before its own time begins", () => {
    start(false, { onReady: vi.fn() });
    const cards = cardPicker();
    show(layoutForest(["t1", "t2"].map((id) => testTree(id, cards.tree("oak"), { bottom: [cards.dweller("mole", "bottom")] }))), 0, true);
    expect(() => draw(2000)).not.toThrow();
  });
});

describe("the meadow", () => {
  const players = (trees: number) => ["Ana", "Budi"].map((id) => ({ id, name: id, trees: forest(trees).map((tree) => ({ ...tree, id: `${id}-${tree.id}` })), caveCount: 0 }));
  const inScene = (name: string) => (drawn.scene as Scene).children.filter((child) => child.name === name) as InstancedMesh[];
  /** How many tufts have a tree nearby. */
  const lively = () =>
    inScene("meadow-own-grass").reduce((sum, { geometry }) => {
      const near = geometry.getAttribute("aNear");
      return sum + Array.from({ length: near.count }, (_, index) => near.getY(index)).filter((away) => away < 5).length;
    }, 0);

  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  it("has hills, streams and grass instead of a canyon", () => {
    start(false, undefined, "meadow");
    world.show(players(1), "Ana");
    draw(200);
    expect(["meadow-hills", "meadow-water", "meadow-bushes"].map((name) => inScene(name).length)).toEqual([1, 1, 1]);
    expect(inScene("meadow-own-grass").length).toBeGreaterThan(1);
    expect(inScene("stacks")).toEqual([]);
  });

  it("stays as it is when a tree is planted, except for the grass around it", () => {
    start(false, undefined, "meadow");
    world.show(players(1), "Ana");
    draw(200);
    const [[hills], at] = [inScene("meadow-hills"), (drawn.scene as Scene).getObjectByName("Ana-t0")!.parent!.position.toArray()];
    const before = lively();
    expect(before).toBeGreaterThan(0);
    world.show(players(3), "Ana");
    draw(200);
    expect(inScene("meadow-hills")[0]).toBe(hills);
    expect(lively()).toBeGreaterThan(before);
    expect((drawn.scene as Scene).getObjectByName("Ana-t0")!.parent!.position.toArray()).toEqual(at);
  });

  it("never lets the camera sink into a hill", () => {
    start(false, undefined, "meadow");
    world.show(players(1), "Ana");
    draw(3000);
    expect((drawn.camera as PerspectiveCamera).position.y).toBeGreaterThan(1);
  });
});
