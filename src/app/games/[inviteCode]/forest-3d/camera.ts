import { Vector3, type PerspectiveCamera } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { View } from "./island";

export const GLIDE_MS = 760;
const FLIGHT_MS = 1850;
/** While the camera is with one animal, the player may come this near. */
const NEAREST = 1.4;
/** To a scene and back: there has to be time left to watch. */
const SCENE_MS = 1180;
const UP = new Vector3(0, 1, 0);

export const smooth = (progress: number) => progress * progress * (3 - 2 * progress);

const headingOf = ({ position, target }: View) => Math.atan2(position.x - target.x, position.z - target.z);

/** How far the camera turns on its way. Every island is seen from the same side, so this is 0 unless the player looked around. */
function turnBetween(from: View, to: View): number {
  const angle = headingOf(to) - headingOf(from);
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

type RigOptions = { still: boolean; onMove: () => void };

/** Moves the camera for the player, for a growing forest and for a scene, without them getting in each other's way. */
export function createCameraRig(camera: PerspectiveCamera, controls: OrbitControls, { still, onMove }: RigOptions) {
  let glide: { from: View; to: View; far: boolean; duration: number; startedAt: number | null; done: number } | null = null;
  let movedByPlayer = false;
  let moving = false;
  let reach = Infinity;
  let resting = false;
  /** Where the camera returns to after a scene. */
  let saved: View | null = null;
  /** The scene is over, but the camera waits there for the next one unless the player moves it. */
  let lingering = false;

  /** Where the camera was before it went to one animal or tree, and whether the player had moved it there. */
  let before: { view: View; moved: boolean; nearest: number } | null = null;

  const here = (): View => ({ position: camera.position.clone(), target: controls.target.clone() });
  const isAt = (goal: View, at: View) => at.position.distanceTo(goal.position) < 0.001 && at.target.distanceTo(goal.target) < 0.001;

  function place({ position, target }: View) {
    moving = true;
    camera.position.copy(position);
    controls.target.copy(target);
    // How far a player may back away does not hold for a scene.
    const [nearest, furthest] = [controls.minDistance, controls.maxDistance];
    [controls.minDistance, controls.maxDistance] = [0, Infinity];
    controls.update();
    [controls.minDistance, controls.maxDistance] = [nearest, furthest];
    moving = false;
  }

  /** `far` is for the way to something else; a short glide does not cut it short. */
  function go(to: View, far: boolean, duration = far ? FLIGHT_MS : GLIDE_MS) {
    if (!isAt(to, glide?.to ?? here())) {
      glide = { from: here(), to, far: far || (glide?.far ?? false), duration: Math.max(duration, glide?.far && !far ? glide.duration : 0), startedAt: null, done: 0 };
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
      if (before) {
        before.view = before.moved ? before.view : goal;
        return;
      }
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
    /** Goes to one animal or tree and stays there, wherever the player turns, until `leave`. */
    visit(goal: View) {
      before ??= { view: glide?.to ?? here(), moved: movedByPlayer, nearest: controls.minDistance };
      controls.minDistance = Math.min(NEAREST, before.nearest);
      go(goal, true, SCENE_MS);
    },
    /** What the camera is visiting has moved by this much. */
    accompany(step: Vector3) {
      const along = ({ position, target }: View): View => ({ position: position.clone().add(step), target: target.clone().add(step) });
      if (glide) {
        glide.to = along(glide.to);
      } else {
        place(along(here()));
      }
    },
    /** Back to where it was before the visit. */
    leave() {
      if (before) {
        const { view, moved, nearest } = before;
        before = null;
        controls.minDistance = nearest;
        movedByPlayer = moved;
        go(view, true, SCENE_MS);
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
    /** How much of the way there is done, from 0 to 1. */
    done: () => glide?.done ?? 1,
    isLocked: () => saved !== null && !lingering,
    /** Moves along with ground that moves. */
    shift(step: Vector3) {
      if (before) {
        before.view = { position: before.view.position.clone().add(step), target: before.view.target.clone().add(step) };
      } else if (saved) {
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
      const { from, to, duration } = glide;
      glide.startedAt ??= now;
      const progress = still ? 1 : Math.min(1, (now - glide.startedAt) / duration);
      const eased = smooth(progress);
      glide.done = eased;
      const turn = turnBetween(from, to);
      // It floats straight to what it looks at next, and turns around that only as much as it has to.
      const target = from.target.clone().lerp(to.target, eased);
      const offset = from.position.clone().sub(from.target).lerp(to.position.clone().sub(to.target).applyAxisAngle(UP, -turn), eased);
      place({ position: offset.applyAxisAngle(UP, turn * eased).add(target), target });
      if (progress === 1) {
        glide = null;
      }
      return progress < 1;
    }
  };
}
