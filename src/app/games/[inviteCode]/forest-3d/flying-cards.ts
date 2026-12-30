import { Quaternion, Vector3, type Camera, type Scene } from "three";

import { smooth } from "./camera";
import { createCard } from "./card-picture";

/** Shown cards lie on top of the world and its signs, so nothing hides them. */
const ON_TOP = 15;
const TURNED = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

const ROLL = new Vector3(0, 0, 1);

/** How a card is held: without a `quaternion` it faces the camera, and `turned` shows its back instead. */
export type Pose = { position: Vector3; quaternion?: Quaternion; turned?: boolean; scale?: number };
/** Somewhere in the world, or somewhere that moves along with the camera. */
export type Place = Pose | ((camera: Camera) => Pose);
/** One part of the way: to a place, or along a path of its own. */
export type Step = { ms: number } & ({ to: Place; /** How far up it bows, compared with the distance. */ arc?: number; /** Trembles, more and more. */ shake?: boolean; /** Vanishes on the way. */ fades?: boolean; /** Goes behind what stands before it, and into the ground. */ solid?: boolean } | { along: (share: number) => Pose; solid?: boolean });
type FlightOptions = {
  from: Place;
  steps: Step[];
  delay: number;
  /** Already lies there while it waits, so that nothing appears out of nowhere. */
  waits?: boolean;
  /** Shown on top of everything, until a solid step. */
  onTop?: boolean;
  /** Stays where it landed until everything is cleared; by then the real card lies in the same place. */
  stays?: boolean;
};
type Flight = FlightOptions & { card: ReturnType<typeof createCard>; startedAt: number | null };

/** Cards on their way through the world. Each begins and ends exactly as the card it stands for lies there. */
export function createFlyingCards(scene: Scene, onLoaded: () => void) {
  let flights: Flight[] = [];

  function land({ card }: Flight) {
    scene.remove(card.card);
    card.dispose();
  }

  function held(pose: Pose, camera: Camera): Required<Omit<Pose, "turned">> {
    const quaternion = pose.quaternion?.clone() ?? camera.quaternion.clone();
    return { position: pose.position, quaternion: pose.turned ? quaternion.multiply(TURNED) : quaternion, scale: pose.scale ?? 1 };
  }
  const at = (place: Place, camera: Camera) => held(typeof place === "function" ? place(camera) : place, camera);

  /** Returns false once it has landed. */
  function move({ card, from, steps, stays }: Flight, age: number, camera: Camera): boolean {
    let start = from;
    let left = age;
    for (const [index, step] of steps.entries()) {
      const isLast = index === steps.length - 1;
      if (left >= step.ms && (!isLast || !stays)) {
        left -= step.ms;
        start = "to" in step ? step.to : step.along(1);
        continue;
      }
      const share = Math.min(1, left / step.ms);
      const { position, quaternion, scale } = "to" in step ? between(at(start, camera), at(step.to, camera), smooth(share), step.arc ?? 0) : held(step.along(share), camera);
      if ("to" in step && step.shake) {
        const force = 0.35 + share * 0.65;
        quaternion.multiply(new Quaternion().setFromAxisAngle(ROLL, Math.sin(left * 0.055) * 0.055 * force));
      }
      card.glow("to" in step && step.shake ? Math.min(1, share * 4) : 0);
      card.fade("to" in step && step.fades ? 1 - share : 1);
      card.card.position.copy(position);
      card.card.quaternion.copy(quaternion);
      card.card.scale.setScalar(Math.max(0.001, scale));
      if (step.solid) {
        card.putOnTop(null);
      }
      return true;
    }
    return false;
  }

  return {
    /** Null flies face down. */
    fly(cardId: string | null, options: FlightOptions) {
      const card = createCard(cardId, onLoaded);
      card.card.name = cardId === null ? "flying-face-down" : `flying-${cardId}`;
      card.card.visible = false;
      if (options.onTop) {
        card.putOnTop(ON_TOP);
      }
      scene.add(card.card);
      flights.push({ ...options, card, startedAt: null });
    },
    update(now: number, camera: Camera) {
      flights = flights.filter((flight) => {
        flight.startedAt ??= now + flight.delay;
        const age = now - flight.startedAt;
        if (age < 0 && !flight.waits) {
          return true;
        }
        flight.card.card.visible = true;
        const flies = move(flight, Math.max(0, age), camera);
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

type Held = Required<Omit<Pose, "turned">>;

function between(from: Held, to: Held, share: number, arc: number): Held {
  const position = from.position.clone().lerp(to.position, share);
  position.y += Math.sin(share * Math.PI) * from.position.distanceTo(to.position) * arc;
  return { position, quaternion: from.quaternion.clone().slerp(to.quaternion, share), scale: from.scale + (to.scale - from.scale) * share };
}
