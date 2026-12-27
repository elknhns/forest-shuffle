import type { Camera, Scene, Vector3 } from "three";

import { CARD, createCard } from "./card-picture";
import { smooth } from "./camera";

export const FLIGHT_MS = 1400;
/** A planted card goes into the ground during the last part of its flight. */
const SINK_SHARE = 0.3;

type Flight = { card: ReturnType<typeof createCard>; from: Vector3; to: Vector3; sink: boolean; stays: boolean; delay: number; startedAt: number | null };

/** Cards on their way through the world. They always face the camera; null flies face down. */
export function createFlyingCards(scene: Scene, onLoaded: () => void) {
  let flights: Flight[] = [];

  function land({ card }: Flight) {
    scene.remove(card.card);
    card.dispose();
  }

  return {
    fly(cardId: string | null, from: Vector3, to: Vector3, { sink = false, stays = false, delay }: { sink?: boolean; /** Until everything is cleared. */ stays?: boolean; delay: number }) {
      const card = createCard(cardId, onLoaded);
      card.card.name = cardId === null ? "flying-face-down" : `flying-${cardId}`;
      card.card.visible = false;
      scene.add(card.card);
      flights.push({ card, from: from.clone(), to: to.clone(), sink, stays, delay, startedAt: null });
    },
    update(now: number, camera: Camera) {
      flights = flights.filter((flight) => {
        const { card: { card }, from, to, sink, stays, delay } = flight;
        flight.startedAt ??= now + delay;
        const progress = stays ? Math.min(1, (now - flight.startedAt) / FLIGHT_MS) : (now - flight.startedAt) / FLIGHT_MS;
        if (progress >= 1 && !stays) {
          land(flight);
          return false;
        }
        card.visible = progress >= 0;
        const air = sink ? 1 - SINK_SHARE : 1;
        const share = smooth(Math.min(1, Math.max(0, progress) / air));
        card.position.lerpVectors(from, to, share);
        card.position.y += Math.sin(share * Math.PI) * from.distanceTo(to) * 0.14;
        if (sink) {
          // It stands on the ground first, and then goes down as a whole.
          card.position.y += (CARD.height / 2) * share - (CARD.height * 1.1 * Math.max(0, progress - air)) / SINK_SHARE;
        }
        card.scale.setScalar(sink || stays ? 1 : 1 - 0.7 * Math.max(0, share - 0.8) * 5);
        card.quaternion.copy(camera.quaternion);
        return true;
      });
    },
    /** The scene is over, so nothing is on its way any more. */
    clear() {
      flights.forEach(land);
      flights = [];
    }
  };
}
