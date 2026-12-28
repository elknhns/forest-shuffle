// @vitest-environment jsdom
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cardPicker } from "../../../../game/engine/testing";
import { createFlyingCards, type Pose } from "./flying-cards";

const oak = cardPicker().tree("oak");
const camera = new PerspectiveCamera();
let scene: Scene;
let cards: ReturnType<typeof createFlyingCards>;
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  scene = new Scene();
  cards = createFlyingCards(scene, () => undefined);
});
const lying: Pose = { position: new Vector3(0, 1, 0), quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1) };
const there: Pose = { position: new Vector3(10, 0, 0) };
const isAt = ({ position, quaternion }: Pose) => {
  const [card] = scene.children;
  expect(card.position.distanceTo(position)).toBeLessThan(0.001);
  expect(card.quaternion.angleTo(quaternion ?? camera.quaternion)).toBeLessThan(0.001);
};
const front = () => new Vector3(0, 0, 1).applyQuaternion(scene.children[0].quaternion).z;

describe("flying cards", () => {
  it("flies after its delay and is gone when it lands", () => {
    cards.fly(oak, { from: lying, steps: [{ to: there, ms: 1000 }], delay: 500 });
    cards.update(0, camera);
    expect(scene.children[0].visible).toBe(false);
    cards.update(1000, camera);
    expect(scene.children[0].visible).toBe(true);
    expect(scene.children[0].position.x).toBeCloseTo(5);
    cards.update(1500, camera);
    expect(scene.children).toHaveLength(0);
  });

  it("begins exactly like the card it replaces, already while it waits", () => {
    cards.fly(oak, { from: lying, steps: [{ to: there, ms: 1000 }], delay: 500, waits: true });
    for (const now of [0, 499, 500]) {
      cards.update(now, camera);
      expect(scene.children[0].visible).toBe(true);
      expect(scene.children[0].scale.x).toBe(1);
      isAt(lying);
    }
  });

  it("stays where it landed until everything is cleared, so there is never a gap", () => {
    cards.fly(oak, { from: there, steps: [{ to: lying, ms: 1000 }], delay: 0, stays: true });
    cards.update(0, camera);
    cards.update(5000, camera);
    isAt(lying);
    cards.clear();
    expect(scene.children).toHaveLength(0);
  });

  it("shows a secret card face down", () => {
    cards.fly(null, { from: lying, steps: [{ to: there, ms: 1000 }], delay: 0 });
    expect(scene.children[0].name).toBe("flying-face-down");
  });

  it("goes from one step to the next without a jump, and turns over on the way", () => {
    const eye: Pose = { position: new Vector3(3, 4, 5) };
    cards.fly(oak, { from: { ...lying, quaternion: undefined, turned: true }, steps: [{ to: () => eye, ms: 600 }, { to: () => eye, ms: 1000 }, { to: there, ms: 600 }], delay: 0 });
    cards.update(0, camera);
    expect(front()).toBeCloseTo(-1);
    let before = scene.children[0].position.clone();
    for (let now = 10; now < 2200; now += 10) {
      cards.update(now, camera);
      expect(scene.children[0].position.distanceTo(before)).toBeLessThan(0.4);
      before = scene.children[0].position.clone();
      if (now >= 600 && now <= 1600) {
        isAt(eye);
        expect(front()).toBeCloseTo(1);
      }
    }
  });

  it("is on top of everything, until it goes into the ground", () => {
    cards.fly(oak, { from: lying, steps: [{ to: there, ms: 100 }, { to: lying, ms: 100, solid: true }], delay: 0, onTop: true });
    const hides = () => {
      const sides: boolean[] = [];
      scene.traverse((part) => part instanceof Mesh && sides.push((part.material as MeshBasicMaterial).depthTest));
      return sides.every(Boolean);
    };
    cards.update(0, camera);
    expect(hides()).toBe(false);
    cards.update(150, camera);
    expect(hides()).toBe(true);
  });
});
