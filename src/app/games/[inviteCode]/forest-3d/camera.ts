import { Vector3, type PerspectiveCamera } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { View } from "./island";

export const GLIDE_MS = 760;
const FLIGHT_MS = 1850;
/** To a scene and back: there has to be time left to watch. */
const SCENE_MS = 1180;
/** What lies this near to the middle of the canyon is the clearing, which is in no direction of its own. */
const CENTRAL = 7;
/** Two targets nearer to each other than this belong to the same island; it is far less than between neighbours. */
const SAME_ISLAND = 0.6;
const UP = new Vector3(0, 1, 0);

export const smooth = (progress: number) => progress * progress * (3 - 2 * progress);

const isCentral = ({ target }: View) => Math.hypot(target.x, target.z) < CENTRAL;
/** From the middle of the canyon to an island, or, for the clearing, to the side from which it is seen. */
const sideOf = (view: View) => (isCentral(view) ? Math.atan2(view.position.x - view.target.x, view.position.z - view.target.z) : Math.atan2(view.target.x, view.target.z));

/**
 * How far the camera turns around the canyon, so that it always looks at an island or the clearing on its way to
 * another one. Closer to something on the same island, or on the same side, it moves in a straight line.
 */
function turnBetween(from: View, to: View): number {
  const angle = sideOf(to) - sideOf(from);
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  return Math.abs(turn) < SAME_ISLAND ? 0 : turn;
}

type RigOptions = { still: boolean; onMove: () => void };

/** Moves the camera for the player, for a growing forest and for a scene, without them getting in each other's way. */
export function createCameraRig(camera: PerspectiveCamera, controls: OrbitControls, { still, onMove }: RigOptions) {
  let glide: { from: View; to: View; circling: boolean; duration: number; startedAt: number | null } | null = null;
  let movedByPlayer = false;
  let moving = false;
  let reach = Infinity;
  let resting = false;
  /** Where the camera returns to after a scene. */
  let saved: View | null = null;
  /** The scene is over, but the camera waits there for the next one unless the player moves it. */
  let lingering = false;

  const here = (): View => ({ position: camera.position.clone(), target: controls.target.clone() });
  const isAt = (goal: View, at: View) => at.position.distanceTo(goal.position) < 0.001 && at.target.distanceTo(goal.target) < 0.001;

  function place({ position, target }: View) {
    moving = true;
    camera.position.copy(position);
    controls.target.copy(target);
    // How far a player may back away does not hold for a scene.
    const furthest = controls.maxDistance;
    controls.maxDistance = Infinity;
    controls.update();
    controls.maxDistance = furthest;
    moving = false;
  }

  function go(to: View, circling: boolean, duration = circling ? FLIGHT_MS : GLIDE_MS) {
    if (!isAt(to, glide?.to ?? here())) {
      glide = { from: here(), to, circling: circling || (glide?.circling ?? false), duration: Math.max(duration, glide?.circling && !circling ? glide.duration : 0), startedAt: null };
      onMove();
    }
  }

  controls.addEventListener("change", () => {
    // Whatever moved the camera, if it was not us, it was the player.
    if (!moving) {
      movedByPlayer = true;
      if (lingering) {
        [saved, lingering] = [null, false];
      }
      glide = null;
      const away = Math.hypot(controls.target.x, controls.target.z);
      if (away > reach) {
        const back = new Vector3(controls.target.x, 0, controls.target.z).multiplyScalar(reach / away - 1);
        controls.target.add(back);
        camera.position.add(back);
      }
    }
    onMove();
  });

  return {
    /** At once, without a flight. */
    jump(goal: View) {
      glide = null;
      place(goal);
    },
    /** Backs away as a forest grows, unless the player looked around. */
    follow(goal: View) {
      if (movedByPlayer) {
        return;
      }
      if (saved) {
        saved = goal;
      } else {
        go(goal, false);
      }
    },
    /** To where the player asked to go. */
    fly(goal: View, duration?: number) {
      movedByPlayer = false;
      if (saved) {
        saved = goal;
      } else {
        go(goal, true, duration);
      }
    },
    /** While the camera rests, the player cannot move it at all. */
    rest(on: boolean) {
      resting = on;
      controls.enabled = !resting && (!saved || lingering);
    },
    /** For a scene that everybody watches; the player gets the camera back with `release`. */
    lock(goal: View) {
      saved ??= glide?.to ?? here();
      lingering = false;
      controls.enabled = false;
      go(goal, true, SCENE_MS);
    },
    /** Stays after a scene, because more is to come, and lets the player look around meanwhile. */
    linger() {
      if (saved) {
        lingering = true;
        controls.enabled = !resting;
      }
    },
    release() {
      lingering = false;
      if (saved) {
        const goal = saved;
        saved = null;
        controls.enabled = !resting;
        go(goal, true, SCENE_MS);
      }
    },
    /** Where the camera is or will be soon. */
    goal: () => glide?.to ?? here(),
    isLocked: () => saved !== null && !lingering,
    /** Moves along with ground that moves. */
    shift(step: Vector3) {
      if (saved) {
        saved = { position: saved.position.clone().add(step), target: saved.target.clone().add(step) };
      } else if (!glide) {
        place({ position: camera.position.clone().add(step), target: controls.target.clone().add(step) });
      }
    },
    /** How far from the middle the player may look. */
    setReach(radius: number) {
      reach = radius;
    },
    /** Returns whether the camera is still under way. */
    update(now: number): boolean {
      if (!glide) {
        return false;
      }
      const { from, to, circling, duration } = glide;
      glide.startedAt ??= now;
      const progress = still ? 1 : Math.min(1, (now - glide.startedAt) / duration);
      const eased = smooth(progress);
      const turn = circling ? turnBetween(from, to) : 0;
      // The camera and what it looks at turn together, as if both stood on one turntable.
      const step = (start: Vector3, end: Vector3) => start.clone().lerp(end.clone().applyAxisAngle(UP, -turn), eased).applyAxisAngle(UP, turn * eased);
      place({ position: step(from.position, to.position), target: step(from.target, to.target) });
      if (progress === 1) {
        glide = null;
      }
      return progress < 1;
    }
  };
}
