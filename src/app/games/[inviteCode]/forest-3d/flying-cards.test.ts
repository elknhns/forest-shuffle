// @vitest-environment jsdom
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cardPicker } from "../../../../game/engine/testing";
import { createFlyingCards, FLIGHT_MS, SHOWN } from "./flying-cards";

const oak = cardPicker().tree("oak");
const camera = new PerspectiveCamera();
let scene: Scene;
let cards: ReturnType<typeof createFlyingCards>;
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  scene = new Scene();
  cards = createFlyingCards(scene, () => undefined);
});
const [from, to] = [new Vector3(0, 1, 0), new Vector3(10, 0, 0)];

describe("flying cards", () => {
  it("flies after its delay and is gone when it lands", () => {
    cards.fly(oak, from, to, { delay: 500 });
    cards.update(0, camera);
    const [card] = scene.children;
    expect(card.visible).toBe(false);
    cards.update(500 + FLIGHT_MS / 2, camera);
    expect(card.visible).toBe(true);
    expect(card.position.x).toBeCloseTo(5);
    cards.update(500 + FLIGHT_MS, camera);
    expect(scene.children).toHaveLength(0);
  });

  it("shows a secret card face down", () => {
    cards.fly(null, from, to, { delay: 0 });
    expect(scene.children[0].name).toBe("flying-face-down");
  });

  it("waits before the camera to be read, and tells when it leaves", () => {
    const left = vi.fn();
    const eye = new Vector3(3, 4, 5);
    cards.fly(oak, from, to, { via: () => eye, flips: true, delay: 100, onStart: left });
    cards.update(0, camera);
    expect(left).not.toHaveBeenCalled();
    cards.update(150, camera);
    const [card] = scene.children;
    // Face down at first.
    expect(new Vector3(0, 0, 1).applyQuaternion(card.quaternion).z).toBeLessThan(0);
    for (const now of [100 + SHOWN.riseMs, 90 + SHOWN.riseMs + SHOWN.holdMs]) {
      cards.update(now, camera);
      expect(card.position.distanceTo(eye)).toBeLessThan(0.01);
      expect(new Vector3(0, 0, 1).applyQuaternion(card.quaternion).z).toBeCloseTo(1);
    }
    expect(left).toHaveBeenCalledTimes(1);
    cards.update(100 + SHOWN.riseMs + SHOWN.holdMs + SHOWN.leaveMs, camera);
    expect(scene.children).toHaveLength(0);
  });

  it("sinks as a whole into the ground", () => {
    cards.fly(oak, from, to, { sink: true, delay: 0 });
    cards.update(0, camera);
    cards.update(FLIGHT_MS * 0.7, camera);
    expect(scene.children[0].position.y).toBeGreaterThan(1);
    cards.update(FLIGHT_MS * 0.999, camera);
    expect(scene.children[0].position.y).toBeLessThan(-1.1);
  });

  it("clears everything when the scene is over", () => {
    cards.fly(oak, from, to, { delay: 0 });
    cards.clear();
    expect(scene.children).toHaveLength(0);
  });
});
