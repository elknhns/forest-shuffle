import { Quaternion, Vector3 } from "three";

import { smooth } from "./camera";
import type { Pose } from "./flying-cards";

/** How far a gust carries a card, how high it goes on the way, and how much of the way it takes to leave the ground. */
const [CARRY, CLIMB, LIFT, LIFTED_BY] = [34, 8, 1.9, 0.22];
/** From here on it gets lost in the distance. */
const LOST = 0.7;

/** The way of a card that the wind picks up: it lifts off first, so no corner scrapes the ground, and then tumbles away. */
export function blownAway({ position, quaternion = new Quaternion() }: Pose, wind: Vector3, seed: number): (share: number) => Pose {
  const aside = new Vector3(-wind.z, 0, wind.x);
  const axis = new Vector3(Math.sin(seed * 12.9), 0.5, Math.cos(seed * 7.3)).normalize();
  const spin = 7 + seed * 6;
  return (share) => {
    const lifted = smooth(Math.min(1, share / LIFTED_BY));
    const swing = Math.sin(share * 8 + seed * 6) - Math.sin(seed * 6);
    return {
      position: position
        .clone()
        .addScaledVector(wind, share ** 1.9 * CARRY)
        .addScaledVector(aside, swing * 0.9 * share + (seed - 0.5) * 9 * share ** 2)
        .add(new Vector3(0, lifted * LIFT + CLIMB * share ** 1.6 + swing * 0.4 * share, 0)),
      quaternion: new Quaternion().setFromAxisAngle(axis, spin * share ** 1.7).multiply(quaternion),
      scale: 1 - smooth(Math.max(0, (share - LOST) / (1 - LOST)))
    };
  };
}
