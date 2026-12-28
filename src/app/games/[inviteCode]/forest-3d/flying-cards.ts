import type { Camera, Scene, Vector3 } from "three";

import { CARD, createCard } from "./card-picture";
import { smooth } from "./camera";

export const FLIGHT_MS = 1400;
/** A card that is shown to everybody rises to the camera, waits there to be read, and goes on. */
export const SHOWN = { riseMs: 700, holdMs: 1300, leaveMs: 800 };
/** A planted card goes into the ground during the last part of its flight. */
const SINK_SHARE = 0.3;
/** Shown cards lie on top of the world and its signs, so nothing hides them. */
const ON_TOP = 15;

/** Somewhere in the world, or somewhere that moves along with the camera. */
export type Place = Vector3 | ((camera: Camera) => Vector3);
type FlightOptions = {
  delay: number;
  sink?: boolean;
  /** Until everything is cleared. */
  stays?: boolean;
  /** Where the card is shown on its way. */
  via?: Place;
  /** Lies face down first and turns over while it rises. */
  flips?: boolean;
  /** When the card leaves its place. */
  onStart?: () => void;
};
type Flight = Omit<FlightOptions, "onStart"> & { card: ReturnType<typeof createCard>; from: Place; to: Place; onStart: (() => void) | null; startedAt: number | null };

const at = (place: Place, camera: Camera) => (typeof place === "function" ? place(camera) : place);

/** Cards on their way through the world. They always face the camera; null flies face down. */
export function createFlyingCards(scene: Scene, onLoaded: () => void) {
  let flights: Flight[] = [];

  function land({ card }: Flight) {
    scene.remove(card.card);
    card.dispose();
  }

  /** Straight from one place to another. Returns false once it has landed. */
  function cross({ card: { card }, from, to, sink = false, stays = false }: Flight, age: number, camera: Camera): boolean {
    const progress = stays ? Math.min(1, age / FLIGHT_MS) : age / FLIGHT_MS;
    if (progress >= 1 && !stays) {
      return false;
    }
    const [start, end] = [at(from, camera), at(to, camera)];
    const air = sink ? 1 - SINK_SHARE : 1;
    const share = smooth(Math.min(1, progress / air));
    card.position.lerpVectors(start, end, share);
    card.position.y += Math.sin(share * Math.PI) * start.distanceTo(end) * 0.14;
    if (sink) {
      // It stands on the ground first, and then goes down as a whole.
      card.position.y += (CARD.height / 2) * share - (CARD.height * 1.1 * Math.max(0, progress - air)) / SINK_SHARE;
    }
    card.scale.setScalar(sink || stays ? 1 : 1 - 0.7 * Math.max(0, share - 0.8) * 5);
    card.quaternion.copy(camera.quaternion);
    return true;
  }

  /** By way of the camera, where it waits to be read. */
  function present({ card: { card }, from, via, to, flips = false }: Flight, age: number, camera: Camera): boolean {
    const { riseMs, holdMs, leaveMs } = SHOWN;
    const leaving = (age - riseMs - holdMs) / leaveMs;
    if (leaving >= 1) {
      return false;
    }
    const risen = smooth(Math.min(1, age / riseMs));
    const left = smooth(Math.max(0, leaving));
    card.position.lerpVectors(at(from, camera), at(via!, camera), risen).lerp(at(to, camera), left);
    card.scale.setScalar(1 - 0.5 * left);
    card.quaternion.copy(camera.quaternion);
    if (flips) {
      card.rotateY(Math.PI * (1 - risen));
    }
    return true;
  }

  return {
    fly(cardId: string | null, from: Place, to: Place, { onStart, ...options }: FlightOptions) {
      const card = createCard(cardId, onLoaded);
      card.card.name = cardId === null ? "flying-face-down" : `flying-${cardId}`;
      card.card.visible = false;
      if (options.via) {
        card.putOnTop(ON_TOP);
      }
      scene.add(card.card);
      flights.push({ ...options, card, from: keep(from), to: keep(to), onStart: onStart ?? null, startedAt: null });
    },
    update(now: number, camera: Camera) {
      flights = flights.filter((flight) => {
        flight.startedAt ??= now + flight.delay;
        const age = now - flight.startedAt;
        if (age < 0) {
          return true;
        }
        flight.card.card.visible = true;
        flight.onStart?.();
        flight.onStart = null;
        const flies = flight.via ? present(flight, age, camera) : cross(flight, age, camera);
        if (!flies) {
          land(flight);
        }
        return flies;
      });
    },
    /** The scene is over, so nothing is on its way any more. */
    clear() {
      flights.forEach(land);
      flights = [];
    }
  };
}

const keep = (place: Place): Place => (typeof place === "function" ? place : place.clone());
