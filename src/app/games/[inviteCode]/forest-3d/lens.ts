import { Vector3, type PerspectiveCamera } from "three";

import type { EventView } from "../../../../game/engine/events";
import { openingsOf, slotsOf, TURN } from "../../../../game/scene-time";
import { smooth } from "./camera";

const LAST_WINTER = 3;
/** The widest view while a card trembles, how much larger that card looks by then, and how far it has come to the middle of the picture. */
const PULL = { fov: 66, larger: 1.3, centred: 0.6 };
/** When it was not the last winter, everything is back before the next card may begin. */
const BACK_MS = TURN.reliefMs - 30;

export type Strain = { slot: number; count: number; /** From 0, as always, to 1, as strained as it gets. */ share: number };

/** Which card everybody holds their breath for, so long after the scene began. After the last winter card the breath is not let go. */
export function strainAt(event: EventView, age: number): Strain | null {
  for (const { slot, winter, tense, at, openAt } of openingsOf(event)) {
    const isLast = winter === LAST_WINTER;
    if (tense && age >= at && (isLast || age < openAt + BACK_MS)) {
      const strained = smooth(Math.min(1, (age - at) / TURN.trembleMs));
      return { slot, count: slotsOf(event), share: isLast || age < openAt ? strained : 1 - smooth((age - openAt) / BACK_MS) };
    }
  }
  return null;
}

/**
 * The dolly zoom: the camera goes to the card while its view gets wider. The card grows only a little, but the world behind it falls away.
 * `card` is where the card is in the world. Returns what puts the camera back.
 */
export function pullTowards(camera: PerspectiveCamera, card: Vector3, share: number): () => void {
  const [position, fov] = [camera.position.clone(), camera.fov];
  const slopeAt = (angle: number) => Math.tan((angle * Math.PI) / 360);
  const seen = card.clone().sub(position).applyQuaternion(camera.quaternion.clone().invert());
  const wide = fov + (PULL.fov - fov) * share;
  const nearer = slopeAt(fov) / (slopeAt(wide) * (1 + (PULL.larger - 1) * share));
  const aside = (1 - PULL.centred * share) * (1 / (1 + (PULL.larger - 1) * share));
  const next = new Vector3(seen.x * aside, seen.y * aside, seen.z * nearer);
  const move = (to: Vector3, angle: number) => {
    camera.position.copy(to);
    camera.fov = angle;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  move(card.clone().sub(next.applyQuaternion(camera.quaternion)), wide);
  return () => move(position, fov);
}
