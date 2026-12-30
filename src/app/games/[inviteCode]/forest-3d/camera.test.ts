// @vitest-environment jsdom
import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCameraRig } from "./camera";

const view = (x: number, y: number, z: number) => ({ position: new Vector3(x, y, z), target: new Vector3(x / 2, 0, z / 2) });
let camera: PerspectiveCamera;
let controls: OrbitControls;
let rig: ReturnType<typeof createCameraRig>;
let now: number;

function run(milliseconds: number) {
  for (const end = now + milliseconds; now < end; now += 20) {
    rig.update(now);
  }
}
/** What a drag by the player ends up doing. */
function pan(x: number, z: number) {
  camera.position.add(new Vector3(x, 0, z));
  controls.target.add(new Vector3(x, 0, z));
  controls.dispatchEvent({ type: "change" });
}
const setUp = (still = false) => {
  camera = new PerspectiveCamera();
  controls = new OrbitControls(camera, document.createElement("div"));
  rig = createCameraRig(camera, controls, { still, onMove: vi.fn() });
  rig.jump(view(0, 10, 40));
};
beforeEach(() => {
  now = 0;
  setUp();
});

describe("the camera", () => {
  it("goes further away for a scene than a player may", () => {
    controls.maxDistance = 50;
    rig.lock(view(0, 150, 200));
    run(3000);
    expect(camera.position.distanceTo(new Vector3(0, 150, 200))).toBeLessThan(0.001);
    expect(controls.maxDistance).toBe(50);
  });

  it("returns to where the player stood after a scene", () => {
    pan(3, 1);
    const [before, target] = [camera.position.clone(), controls.target.clone()];
    rig.lock(view(-30, 8, 5));
    run(3000);
    expect(camera.position.distanceTo(new Vector3(-30, 8, 5))).toBeLessThan(0.001);
    expect(controls.enabled).toBe(false);
    rig.release();
    run(3000);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.001);
    expect(controls.target.distanceTo(target)).toBeLessThan(0.001);
    expect(controls.enabled).toBe(true);
  });

  it("lingers at a scene, from where the player may look around or still goes home", () => {
    const before = camera.position.clone();
    const there = new Vector3(-30, 8, 5);
    rig.lock(view(-30, 8, 5));
    run(3000);
    rig.linger();
    run(3000);
    expect(camera.position.distanceTo(there)).toBeLessThan(0.001);
    expect([controls.enabled, rig.isLocked()]).toEqual([true, false]);
    rig.lock(view(-30, 8, 6));
    expect(controls.enabled).toBe(false);
    run(3000);
    rig.release();
    run(3000);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.001);

    rig.lock(view(-30, 8, 5));
    run(3000);
    rig.linger();
    pan(2, 0);
    rig.release();
    run(3000);
    expect(camera.position.distanceTo(there.setX(-28))).toBeLessThan(0.001);
  });

  it("returns to the same place after several scenes in a row", () => {
    const before = camera.position.clone();
    rig.lock(view(-30, 8, 5));
    run(500);
    rig.lock(view(30, 8, 5));
    run(3000);
    rig.release();
    run(3000);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.001);
  });

  it("goes where the player asked to go during a scene, once it is over", () => {
    rig.lock(view(-30, 8, 5));
    run(500);
    rig.fly(view(30, 8, 5));
    run(3000);
    expect(camera.position.x).toBeCloseTo(-30);
    rig.release();
    run(3000);
    expect(camera.position.x).toBeCloseTo(30);
  });

  it("does not follow the forest once the player looked around", () => {
    pan(3, 1);
    const before = camera.position.clone();
    rig.follow(view(0, 20, 60));
    run(2000);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.001);
    rig.fly(view(0, 20, 60));
    run(3000);
    rig.follow(view(0, 25, 70));
    run(2000);
    expect(camera.position.z).toBeCloseTo(70);
  });

  it("goes along with an animal, lets the player look around it, and returns to where it was", () => {
    pan(3, 1);
    controls.minDistance = 4;
    const [before, target] = [camera.position.clone(), controls.target.clone()];
    rig.visit({ position: new Vector3(5, 2, 3), target: new Vector3(5, 1, 0) });
    run(400);
    rig.accompany(new Vector3(1, 0, 0));
    run(3000);
    expect(camera.position.distanceTo(new Vector3(6, 2, 3))).toBeLessThan(0.001);
    pan(0, 0.5);
    rig.accompany(new Vector3(0, 2, 0));
    expect(camera.position.distanceTo(new Vector3(6, 4, 3.5))).toBeLessThan(0.001);
    // A forest that grows meanwhile does not take the camera away.
    rig.follow(view(0, 20, 60));
    run(2000);
    expect(camera.position.x).toBeCloseTo(6);
    rig.leave();
    run(3000);
    expect(camera.position.distanceTo(before)).toBeLessThan(0.001);
    expect(controls.target.distanceTo(target)).toBeLessThan(0.001);
    expect(controls.minDistance).toBe(4);
  });

  it("returns from an animal to the whole forest as large as it is by then", () => {
    rig.visit({ position: new Vector3(5, 2, 3), target: new Vector3(5, 1, 0) });
    run(3000);
    rig.follow(view(0, 20, 60));
    rig.leave();
    run(3000);
    expect(camera.position.z).toBeCloseTo(60);
  });

  it("cannot be moved out of the world", () => {
    rig.setReach(50);
    pan(500, 0);
    expect(Math.hypot(controls.target.x, controls.target.z)).toBeCloseTo(50);
    expect(camera.position.x - controls.target.x).toBeCloseTo(0);
  });

  it("looks at something on its way between two islands and the middle", () => {
    rig.fly({ position: new Vector3(0, 9, 10), target: new Vector3(0, 0, -0.5) });
    let widest = 0;
    for (let step = 0; step < 120; step += 1) {
      run(20);
      widest = Math.max(widest, Math.abs(controls.target.x), Math.abs(camera.position.x));
    }
    expect(widest).toBeLessThan(0.1);
  });

  it.each([
    ["to the clearing from its own forest", { position: new Vector3(0, 8, 12), target: new Vector3(0, 0.6, -3.2) }],
    ["from a close look at one tree to the whole forest", { position: new Vector3(0, 30, 60), target: new Vector3(0, 2, 24) }]
  ])("moves in a straight line %s", (_, goal) => {
    rig.jump({ position: new Vector3(0, 9, 40), target: new Vector3(0, 1, 24) });
    rig.fly(goal);
    for (let step = 0; step < 120; step += 1) {
      run(20);
      expect(Math.max(Math.abs(camera.position.x), Math.abs(controls.target.x))).toBeLessThan(0.1);
    }
    expect(camera.position.z).toBeCloseTo(goal.position.z);
  });

  it("goes around the clearing when it comes from the opposite forest, without tipping over on the way", () => {
    rig.jump({ position: new Vector3(0, 9, -40), target: new Vector3(0, 1, -24) });
    rig.fly({ position: new Vector3(0, 8, 12), target: new Vector3(0, 0.6, -3.2) });
    let looked = controls.target.clone().sub(camera.position).setY(0).normalize();
    for (let step = 0; step < 120; step += 1) {
      run(20);
      const looks = controls.target.clone().sub(camera.position).setY(0);
      expect(looks.length()).toBeGreaterThan(10);
      expect(looks.normalize().angleTo(looked)).toBeLessThan(0.15);
      looked = looks;
    }
    expect(camera.position.z).toBeCloseTo(12);
  });

  it("turns on the spot between two forests that lie opposite each other", () => {
    rig.jump({ position: new Vector3(0, 20, -15), target: new Vector3(0, 0, 20) });
    rig.fly({ position: new Vector3(0, 20, 15), target: new Vector3(0, 0, -20) });
    for (let step = 0; step < 120; step += 1) {
      run(20);
      expect(Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z)).toBeGreaterThan(30);
    }
    expect(controls.target.z).toBeCloseTo(-20);
  });

  it("jumps when the player prefers reduced motion", () => {
    setUp(true);
    rig.lock(view(-30, 8, 5));
    rig.update(0);
    expect(camera.position.x).toBeCloseTo(-30);
  });
});
