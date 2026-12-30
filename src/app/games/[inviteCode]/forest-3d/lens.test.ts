import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import type { EventView } from "../../../../game/engine/events";
import { openingsOf } from "../../../../game/scene-time";
import { pullTowards, strainAt } from "./lens";

const drawOf = (stage: number | null): EventView => ({ id: 1, version: 1, playerId: "ana", type: "draw", cause: "turn", cards: stage === 3 ? [] : [{ cardId: null, from: "deck" }, { cardId: null, from: "deck" }], slots: 2, winters: stage === null ? [] : [{ slot: 0, stage }], tense: [0] }) as EventView;

describe("holding one's breath", () => {
  it("strains while the card trembles and is over before the next one when it was nothing", () => {
    const event = drawOf(null);
    const [first, second] = openingsOf(event);
    expect(strainAt(event, first.at - 1)).toBeNull();
    expect(strainAt(event, first.flipAt)).toEqual({ slot: 0, count: 2, share: 1 });
    // Nothing tells what the card is before it is open.
    expect(strainAt(event, first.openAt - 1)!.share).toBe(1);
    expect(strainAt(event, first.openAt + 200)!.share).toBeLessThan(1);
    expect(strainAt(event, second.at)).toBeNull();
  });

  it("does not let go after the last winter card", () => {
    const event = drawOf(3);
    expect(strainAt(event, openingsOf(event)[0].openAt + 5000)!.share).toBe(1);
  });
});

describe("the dolly zoom", () => {
  const camera = new PerspectiveCamera(40, 1.5, 0.1, 500);
  camera.position.set(3, 9, 14);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const at = (right: number, up: number, away: number) => new Vector3(right, up, -away).applyQuaternion(camera.quaternion).add(camera.position);
  const heightOf = (from: Vector3) => {
    const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    return from.clone().add(up).project(camera).y - from.clone().project(camera).y;
  };

  it("makes the card larger and what is behind it smaller, and puts everything back", () => {
    const [card, behind] = [at(2, 0, 7), at(0, 0, 40)];
    const [position, sizes, aside] = [camera.position.clone(), [heightOf(card), heightOf(behind)], card.clone().project(camera).x];
    const relax = pullTowards(camera, card, 1);
    expect(heightOf(card) / sizes[0]).toBeCloseTo(1.3);
    expect(heightOf(behind) / sizes[1]).toBeLessThan(0.75);
    expect(card.clone().project(camera).x).toBeCloseTo(aside * 0.4);
    relax();
    expect(camera.position).toEqual(position);
    expect(camera.fov).toBe(40);
    expect(heightOf(card)).toBeCloseTo(sizes[0]);
  });

  it("changes nothing at rest", () => {
    const [card, position] = [at(2, 1, 7), camera.position.clone()];
    pullTowards(camera, card, 0);
    expect(camera.position.distanceTo(position)).toBeLessThan(1e-6);
    expect(camera.fov).toBe(40);
  });
});
