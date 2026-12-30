import { BufferGeometry, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from "three";

import { getSpecies, type SpeciesId } from "../../../../game/engine/cards";
import { burrowAt, firstHeap, heapAt, holeAt, HILLS } from "./burrow";
import { hillHeight, HILL } from "./detailed/ant-hill";
import { hash } from "./hash";
import { arrivalAt, arrivalTime, fluttering, motions, poseAt, type Motion, type Place } from "./motion";
import { createMovingMaterial, type MovingMaterial } from "./moving-material";

/** Where one of many is, as seen from the thing it belongs to. `turn` of 0 faces +x, `tilt` is nose up. Those that walk at their own pace say how far their legs swing. */
export type Member = { x: number; y: number; z: number; turn: number; tilt: number; size: number; stride?: number; strideAt?: number };

const TAU = Math.PI * 2;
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

/** A salamander card shows a group of so many, together with the first one, spread out over the ground beside it. */
const GROUP = { least: 4, most: 5 };
const groupOf = (seed: number): number => GROUP.least + Math.floor(hash(Math.floor(seed * 9973), 29) * (GROUP.most - GROUP.least + 1));
const BESIDE = [[0.34, 0.46], [-0.02, -0.52], [0.46, -0.24], [0.02, 0.82]];
/** They come one after the other, each this much later, as a share of the time that the first one needs. */
const LATER = 0.07;
/** Each of the others comes and wanders around on its own. `since` is null until all of them have arrived; until then `coming` goes from 0 to 1. */
export function salamanderAt(index: number, since: number | null, coming: number, { room, seed }: Place): Member {
  const [own, facing, size] = [1, 2, 3].map((salt) => hash(index * 5 + Math.floor(seed * 9973), salt * 7));
  const motion = motions["fire-salamander"];
  const place = { room: { out: Math.min(room.out, 0.4), aside: Math.min(room.aside, 0.3) }, height: 0, seed: own };
  const arrived = Math.max(0, (coming - (index + 1) * LATER) / (1 - BESIDE.length * LATER));
  const arrival = since === null ? arrivalAt(motion, place, arrived * arrivalTime(motion)) : null;
  const pose = arrival?.pose ?? poseAt(motion, place, since ?? 0);
  // Some turn to the left when they are there, and the others to the right.
  const turn = arrival && index % 2 ? -pose.turn : pose.turn;
  const turned = (facing - 0.5) * 2.4;
  const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
  // Where there is less room they sit closer together.
  const [out, aside] = [BESIDE[index][0] * Math.min(1, room.out / 0.6), BESIDE[index][1] * Math.min(1, room.aside / 0.5)];
  return { x: out + pose.out * cos + pose.aside * sin, y: pose.up, z: aside - pose.out * sin + pose.aside * cos, turn: turned + turn, tilt: 0, size: (0.72 + size * 0.24) * (arrival?.across ?? 1), stride: pose.stride, strideAt: pose.strideAt };
}

/** Lumps of earth that fly out of a hole while the mole digs, and how long one of them flies, in seconds. */
const CLODS = { count: 12, lasts: 0.62 };
/** The heaps of a mole, and after them the lumps of earth that it throws out. */
export function moundAt(index: number, since: number | null, coming: number, place: Place): Member {
  if (index < HILLS) {
    const { out, aside } = holeAt(place, index);
    const grown = since === null ? (index === 0 ? firstHeap(coming) : 0) : heapAt(place, index, since);
    return { x: out, y: -0.1 * (1 - grown), z: aside, turn: index * 1.9, tilt: 0, size: Math.max(0.0001, grown * (0.74 + hash(index, 41) * 0.16)) };
  }
  const clod = index - HILLS;
  const [a, b, c] = [1, 2, 3].map((salt) => hash(clod + 5, salt * 13));
  const time = since ?? coming * 3.2;
  const { out, aside, digs } = since === null ? { out: 0, aside: 0, digs: coming > 0.06 && coming < 0.7 ? 1 : 0 } : burrowAt(place, since);
  const flown = (time / CLODS.lasts + clod / CLODS.count) % 1;
  const [angle, far] = [a * TAU + Math.floor(time / CLODS.lasts + clod / CLODS.count) * 2.4, 0.08 + (0.14 + b * 0.2) * flown];
  return { x: out + Math.cos(angle) * far, y: 0.08 + (0.7 + c * 0.7) * flown * (1 - flown) - 0.1 * flown, z: aside + Math.sin(angle) * far, turn: angle + flown * 5, tilt: flown * 4, size: Math.max(0.0001, digs * (0.05 + c * 0.07)) };
}

const antMotion: Motion = { kind: "walk", speed: ANTS.speed, step: 0.05, legs: { hip: 0.14, many: true } };
type Kind = {
  count: number;
  motion: Motion;
  at: (index: number, moment: { time: number; seed: number } & Pick<Strayed, "since" | "coming" | "place">) => Member;
  /** Whether places are in forest units, whatever the model is scaled to. */
  free: boolean;
  /** Whether they stay around the place of their owner while it goes for a round. */
  stays?: boolean;
  /** Whether they already keep to that place while their owner arrives. */
  rooted?: boolean;
  /** Large enough for a shadow, and for being clicked. */
  solid?: boolean;
};
const crowds: Partial<Record<SpeciesId, Kind>> = {
  gnat: { count: GNATS, motion: motions.gnat, at: (index, { time }) => gnatAt(index, time), free: true },
  "wood-ant": { count: ANTS.count, motion: antMotion, at: (index, { time }) => antAt(index, time), free: false },
  mole: { count: HILLS + CLODS.count, motion: { kind: "sway", amount: 0 }, at: (index, { since, coming, place }) => moundAt(index, since, coming, place), free: true, stays: true, rooted: true, solid: true }
};
function kindOf(species: SpeciesId, seed: number): Kind | undefined {
  if (species === "fire-salamander") {
    return { count: groupOf(seed) - 1, motion: motions[species], at: (index, { since, coming, place }) => salamanderAt(index, since, coming, place), free: true, stays: true, rooted: true, solid: true };
  }
  return getSpecies(species).tags.includes("butterfly") ? { count: flockOf(seed) - 1, motion: fluttering, at: (index, { time }) => flutterAt(index, time, seed), free: true, stays: true } : crowds[species];
}

/** How far the owner is from its place, seen from there, and how far it has turned away from where it faces at rest. `since` is for how many seconds it has been there: null while it arrives, when `coming` goes from 0 to 1. */
export type Strayed = { out: number; up: number; aside: number; turn: number; tilt: number; since: number | null; coming: number; place: Place };

export type Crowd = { mesh: InstancedMesh; moving: MovingMaterial; /** Whether each of them can be clicked. */ solid: boolean; update(geometry: BufferGeometry, scale: number, time: number, visible: boolean, strayed: Strayed): void; /** Where each of them is in the world. */ places(): Vector3[]; dispose(): void };

/** The small ones that belong to one card, in one draw call. They arrive with `owner`; `seed` belongs to the card. */
export function createCrowd(species: SpeciesId, owner: Object3D, seed: number): Crowd | null {
  const kind = kindOf(species, seed);
  if (!kind) {
    return null;
  }
  const { count, motion, at, free, stays, rooted, solid = false } = kind;
  const gait = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
  let dressed: { model: BufferGeometry; own: BufferGeometry } | null = null;
  const moving = createMovingMaterial(motion, 1, 0);
  let mesh: InstancedMesh | null = null;
  const place = new Object3D();
  const matrix = new Matrix4();
  const back = new Quaternion();

  /** The model is shared by the whole forest, but how each one of these walks is not. */
  function withGait(model: BufferGeometry): BufferGeometry {
    if (dressed?.model !== model) {
      undress();
      const own = new BufferGeometry();
      Object.entries(model.attributes).forEach(([name, attribute]) => own.setAttribute(name, attribute));
      own.setIndex(model.index);
      own.setAttribute("aGait", gait);
      dressed = { model, own };
    }
    return dressed.own;
  }
  /** Lets go of what belongs to the model first, or it would be thrown away for everybody. */
  function undress() {
    if (dressed) {
      const { model, own } = dressed;
      Object.keys(model.attributes).forEach((name) => own.deleteAttribute(name));
      own.setIndex(null);
      own.dispose();
      dressed = null;
    }
  }
  place.rotation.order = "YZX";
  const flight = { room: { out: 0, aside: 0 }, height: 0, seed: 0.4 };
  const crowd: Crowd = {
    mesh: new InstancedMesh(undefined, moving.picture, count),
    moving,
    solid,
    update(geometry, scale, time, visible, strayed) {
      const { out, up, aside, turn: turned, tilt: leans, since, coming, place: home } = strayed;
      mesh ??= crowd.mesh;
      mesh.visible = visible;
      if (!visible) {
        return;
      }
      const walks = motion.kind === "walk" && solid;
      mesh.geometry = walks ? withGait(geometry) : geometry;
      const unit = free ? 1 / scale : 1;
      // Whatever flies or walks by itself does not swing around when its owner turns.
      if (free) {
        back.setFromEuler(new Euler(0, turned, leans, "YZX")).invert();
        mesh.quaternion.copy(back);
        // Until it has arrived, a flock comes along with it.
        if (stays && (rooted || since !== null)) {
          mesh.position.set(-out, -up, -aside).multiplyScalar(unit).applyQuaternion(back);
        }
      }
      for (let index = 0; index < count; index += 1) {
        const { x, y, z, turn, tilt, size, stride = 0, strideAt = 0 } = at(index, { time, seed, since, coming, place: home });
        if (walks) {
          gait.setXY(index, stride, strideAt % TAU);
        }
        place.position.set(x * unit, y * unit, z * unit);
        place.rotation.set(0, turn, tilt);
        place.scale.setScalar(size);
        place.updateMatrix();
        mesh.setMatrixAt(index, place.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      gait.needsUpdate = walks;
      // They have moved, so where a click could hit them has to be found anew.
      mesh.boundingSphere = null;
      const flying = motion.kind === "hover";
      moving.pose({ ...poseAt(motion, flight, time), stride: flying || solid ? 0 : 0.9, strideAt: flying ? 0 : time * 13 });
    },
    places: () =>
      crowd.mesh.visible
        ? Array.from({ length: count }, (_, index) => {
            crowd.mesh.getMatrixAt(index, matrix);
            return crowd.mesh.localToWorld(new Vector3().setFromMatrixPosition(matrix));
          })
        : [],
    dispose() {
      undress();
      crowd.mesh.dispose();
      moving.dispose();
    }
  };
  crowd.mesh.name = "crowd";
  crowd.mesh.frustumCulled = false;
  crowd.mesh.visible = false;
  crowd.mesh.castShadow = solid;
  crowd.mesh.receiveShadow = solid;
  crowd.mesh.customDepthMaterial = moving.shadow;
  owner.add(crowd.mesh);
  return crowd;
}
