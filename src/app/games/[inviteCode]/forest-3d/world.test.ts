// @vitest-environment jsdom
import { BoxGeometry, type Mesh, type Object3D, type PerspectiveCamera, type Scene } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layoutForest, type PlacedTree } from "../../../../game/engine/forest-layout";
import { cardPicker, testTree } from "../../../../game/engine/testing";
import { createForestWorld, type ForestWorld } from "./world";

const drawn = vi.hoisted(() => ({ camera: null as unknown, scene: null as unknown, times: 0 }));

// jsdom has no WebGL, so only the drawing itself is replaced.
vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    shadowMap = {};
    setPixelRatio() {}
    setSize() {}
    dispose() {}
    render(scene: unknown, camera: unknown) {
      Object.assign(drawn, { scene, camera, times: drawn.times + 1 });
    }
  }
}));
const box = new BoxGeometry(1, 1, 1);
vi.mock("./model-library", () => ({ lookOf: () => ({ geometry: box, smooth: true, scale: 1 }), caveLook: () => box }));

let world: ForestWorld;
let container: HTMLElement;
let now: number;
let frames: FrameRequestCallback[];
let setVisible: (visible: boolean) => void;

function start(reducedMotion = false) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reducedMotion && query.includes("reduced-motion") }));
  container = document.createElement("div");
  document.body.append(container);
  world = createForestWorld(container, () => undefined);
}

beforeEach(() => {
  now = 0;
  frames = [];
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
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

function draw(milliseconds: number) {
  for (let elapsed = 0; elapsed <= milliseconds; elapsed += 20) {
    now += 20;
    frames.splice(0).forEach((callback) => callback(now));
  }
}

/** Trees in a row, 5.5 apart, starting at the middle. */
function forest(count: number): PlacedTree[] {
  return Array.from({ length: count }, (_, index) => ({ id: `t${index}`, face: null, position: [index * 5.5, 0, 0], dwellers: [] }));
}

const cameraAt = () => (drawn.camera as PerspectiveCamera).position.toArray().map((value) => Number(value.toFixed(3)));

function framed(count: number) {
  world.show(forest(count), 0, true);
  draw(2000);
  return cameraAt();
}

describe("the forest camera", () => {
  it("glides back until a grown forest fits", () => {
    start();
    const whole = framed(8);
    const single = framed(1);

    world.show(forest(8), 0, false);
    draw(200);
    expect(cameraAt()).not.toEqual(single);
    expect(cameraAt()).not.toEqual(whole);
    draw(2000);
    expect(cameraAt()).toEqual(whole);
  });

  it("stays where the player put it, until another forest is shown", () => {
    start();
    const whole = framed(8);
    framed(1);
    container.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    draw(100);
    const chosen = cameraAt();

    world.show(forest(8), 0, false);
    draw(2000);
    expect(cameraAt()).toEqual(chosen);

    expect(framed(8)).toEqual(whole);
  });

  it("gives way when the player moves it during the glide", () => {
    start();
    framed(1);
    world.show(forest(8), 0, false);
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
    world.show(forest(8), 0, false);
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
    world.show([], 0, true);
    draw(100);
    expect((drawn.scene as Scene).children.filter(({ name }) => name.startsWith("grass"))).toHaveLength(0);

    world.show(forest(1), 0, false);
    draw(600);
    expect(grown("grass-t0")).toBeLessThan(0.3);
    draw(4000);
    expect(grown("grass-t0")).toBe(1);
  });

  it("lets a tree grow and brings its dweller in afterwards", () => {
    start();
    world.show(withHares(1), 0, true);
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

  it("keeps animals moving while somebody can see them", () => {
    start();
    world.show(withHares(1), 0, true);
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
    world.show(withHares(2), 0, true);
    draw(12_000);
    world.show(withHares(6), 0, false);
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
    const eyes = () => {
      const found: Object3D[] = [];
      (drawn.scene as Scene).traverse((object) => object.name === "eye" && object.visible && found.push(object));
      return found.length;
    };
    world.show(forest(1), 0, true);
    draw(100);
    expect(eyes()).toBe(0);
    world.show(forest(1), 3, false);
    draw(100);
    expect(eyes()).toBe(6);
  });

  it("shows everything at once and stands still when the player prefers reduced motion", () => {
    start(true);
    world.show(withHares(1), 0, true);
    draw(40);
    expect(find("t0")!.scale.y).toBe(1);
    expect(find(hares[0])!.scale.y).toBe(1);
    expect(grown("grass-t0")).toBe(1);
    expect(frames).toHaveLength(0);
  });

  it("forgets what is no longer in the forest", () => {
    start();
    world.show(withHares(2), 0, true);
    draw(100);
    world.show(withHares(1), 0, false);
    draw(100);
    expect(find(hares[1])).toBeUndefined();
    world.show([], 0, false);
    draw(100);
    expect(find("t0")).toBeUndefined();
    expect(find("grass-t0")).toBeUndefined();
  });
});
