import { InstancedMesh, Matrix4, Object3D, Vector3, type BufferGeometry } from "three";

import { getSpecies, type SpeciesId } from "../../../../game/engine/cards";
import { hillHeight, HILL } from "./detailed/ant-hill";
import { hash } from "./hash";
import { fluttering, motions, poseAt, type Motion } from "./motion";
import { createMovingMaterial, type MovingMaterial } from "./moving-material";

/** Where one of many is, as seen from the thing it belongs to. `turn` of 0 faces +x, `tilt` is nose up. */
export type Member = { x: number; y: number; z: number; turn: number; tilt: number; size: number };

const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
/** Of the swarm around the first gnat. */
const [GNATS, SWARM] = [44, { across: 0.52, high: 0.4 }];
/** `size` is that of an ant compared with its model. */
const ANTS = { count: 16, size: 0.3, speed: 0.13, furthest: 1.02 };

/** A butterfly card shows this many, together with the one that sits on the branch. */
const FLOCK = { least: 2, most: 3 };
export const flockOf = (seed: number): number => FLOCK.least + Math.floor(hash(Math.floor(seed * 9973), 17) * (FLOCK.most - FLOCK.least + 1));

/**
 * The others of a butterfly card circle around the branch, +x being away from the trunk. Below it they are seen best,
 * because the camera looks down on the leaves. The seed belongs to the card, so several cards that share a branch each
 * fly their own way.
 */
export function flutterAt(index: number, time: number, seed: number): Member {
  const [a, b, c, d] = [1, 2, 3, 4].map((salt) => hash(index * 7 + Math.floor(seed * 9973), salt * 5));
  const pace = (0.9 + d * 0.5) * (index % 2 ? -1 : 1);
  const at = (moment: number) => {
    const around = moment * pace + a * TAU + Math.sin(moment * 0.6 + b * TAU) * 0.5;
    const wide = 0.42 + 0.08 * Math.sin(moment * 0.8 + c * TAU);
    return {
      x: 0.3 + 0.3 * Math.sin(moment * 0.55 + b * TAU),
      y: 0.04 + wide * Math.sin(around) + 0.035 * Math.sin(moment * 6.7 + c * TAU),
      z: wide * 1.25 * Math.cos(around) + 0.03 * Math.sin(moment * 4.9 + a * TAU)
    };
  };
  const [here, next] = [at(time), at(time + 0.12)];
  return { ...here, turn: Math.atan2(here.z - next.z, next.x - here.x), tilt: 0, size: 0.82 + b * 0.18 };
}

/** One gnat weaves around in the swarm, which it never leaves. */
export function gnatAt(index: number, time: number): Member {
  const [a, b, c, d] = [1, 2, 3, 4].map((salt) => hash(index + 3, salt * 5));
  const pace = 0.7 + d * 0.8;
  const at = (moment: number) => {
    const reach = 0.35 + a * 0.65;
    return {
      x: SWARM.across * reach * Math.sin(moment * pace * 1.9 + b * TAU) * Math.cos(moment * 0.5 + a * TAU),
      y: SWARM.high * (Math.sin(moment * pace * 1.3 + c * TAU) * 0.7 + (c - 0.5) * 0.7),
      z: SWARM.across * reach * Math.cos(moment * pace * 1.6 + a * TAU + b)
    };
  };
  const [here, next] = [at(time), at(time + 0.05)];
  return { ...here, turn: Math.atan2(here.z - next.z, next.x - here.x), tilt: 0, size: 0.75 + b * 0.5 };
}

/** Ants run up and down their hill, and along a few trails to the forest floor. */
export function antAt(index: number, time: number): Member {
  const [a, b, c] = [1, 2, 3].map((salt) => hash(index + 11, salt * 3));
  const isScout = index % 4 !== 0;
  // Three trails lead away from the trunk; the others stay on the hill.
  const trail = isScout ? ((index % 3) - 1) * 1.05 + (a - 0.5) * 0.16 : a * TAU;
  const [near, far] = [0.04 + b * 0.1, isScout ? ANTS.furthest - c * 0.25 : HILL.radius * (0.75 + c * 0.2)];
  const way = far - near;
  const along = (time * ANTS.speed * (0.8 + b * 0.5) + index * 0.37) % (way * 2);
  const outwards = along < way;
  const away = near + (outwards ? along : way * 2 - along);
  // Whoever comes home keeps to the other side of the trail.
  const angle = trail + Math.sin(away * 9 + index) * 0.05 + (outwards ? 0.035 : -0.035) / Math.max(0.3, away);
  const slope = Math.atan2(hillHeight(away + 0.02) - hillHeight(away - 0.02), 0.04);
  return {
    x: Math.cos(angle) * away,
    y: hillHeight(away) + (away < HILL.radius ? 0.008 : 0),
    z: Math.sin(angle) * away,
    turn: -angle + (outwards ? 0 : Math.PI),
    tilt: outwards ? slope : -slope,
    size: ANTS.size * (0.85 + a * 0.3)
  };
}

const antMotion: Motion = { kind: "walk", speed: ANTS.speed, legs: { hip: 0.14, many: true } };
type Kind = {
  count: number;
  motion: Motion;
  at: (index: number, time: number, seed: number) => Member;
  /** Whether places are in forest units, whatever the model is scaled to. */
  free: boolean;
  /** Whether they stay around the place of their owner while it goes for a round. */
  stays?: boolean;
};
const crowds: Partial<Record<SpeciesId, Kind>> = {
  gnat: { count: GNATS, motion: motions.gnat, at: gnatAt, free: true },
  "wood-ant": { count: ANTS.count, motion: antMotion, at: antAt, free: false }
};
const kindOf = (species: SpeciesId, seed: number): Kind | undefined =>
  getSpecies(species).tags.includes("butterfly") ? { count: flockOf(seed) - 1, motion: fluttering, at: flutterAt, free: true, stays: true } : crowds[species];

/** How far the owner is from its place, seen from there, and how far it has turned away from where it faces at rest. */
export type Strayed = { out: number; up: number; aside: number; turn: number };

export type Crowd = { mesh: InstancedMesh; moving: MovingMaterial; update(geometry: BufferGeometry, scale: number, time: number, visible: boolean, strayed: Strayed): void; /** Where each of them is in the world. */ places(): Vector3[]; dispose(): void };

/** The small ones that belong to one card, in one draw call. They arrive with `owner`; `seed` belongs to the card. */
export function createCrowd(species: SpeciesId, owner: Object3D, seed: number): Crowd | null {
  const kind = kindOf(species, seed);
  if (!kind) {
    return null;
  }
  const { count, motion, at, free, stays } = kind;
  const moving = createMovingMaterial(motion, 1, 0);
  let mesh: InstancedMesh | null = null;
  const place = new Object3D();
  const matrix = new Matrix4();
  place.rotation.order = "YZX";
  const flight = { room: { out: 0, aside: 0 }, height: 0, seed: 0.4 };
  const crowd: Crowd = {
    mesh: new InstancedMesh(undefined, moving.picture, count),
    moving,
    update(geometry, scale, time, visible, { out, up, aside, turn: turned }) {
      mesh ??= crowd.mesh;
      mesh.visible = visible;
      if (!visible) {
        return;
      }
      mesh.geometry = geometry;
      const unit = free ? 1 / scale : 1;
      if (stays) {
        mesh.rotation.y = -turned;
        mesh.position.set(-out, -up, -aside).multiplyScalar(unit).applyAxisAngle(UP, -turned);
      }
      for (let index = 0; index < count; index += 1) {
        const { x, y, z, turn, tilt, size } = at(index, time, seed);
        place.position.set(x * unit, y * unit, z * unit);
        place.rotation.set(0, turn, tilt);
        place.scale.setScalar(size);
        place.updateMatrix();
        mesh.setMatrixAt(index, place.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      const flying = motion.kind === "hover";
      moving.pose({ ...poseAt(motion, flight, time), stride: flying ? 0 : 0.9, strideAt: flying ? 0 : time * 13 });
    },
    places: () =>
      crowd.mesh.visible
        ? Array.from({ length: count }, (_, index) => {
            crowd.mesh.getMatrixAt(index, matrix);
            return crowd.mesh.localToWorld(new Vector3().setFromMatrixPosition(matrix));
          })
        : [],
    dispose() {
      crowd.mesh.dispose();
      moving.dispose();
    }
  };
  crowd.mesh.name = "crowd";
  crowd.mesh.frustumCulled = false;
  crowd.mesh.visible = false;
  owner.add(crowd.mesh);
  return crowd;
}
