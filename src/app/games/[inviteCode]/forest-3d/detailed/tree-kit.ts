import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three";

import { SECOND_BRANCH } from "../tree-turn";
import type { Detail } from "./catalog";
import type { Blades, Veins } from "./leaf-blade";
import { goalsOf, morphOf } from "./leaf-morph";
import { finish, noise, smoothstep } from "./sculpt";
import { wooden } from "./wood";

export const UP = new Vector3(0, 1, 0);

/** Repeatable numbers from 0 to 1. */
export function randomizer(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** The directions of the two bare branches, as turns around the trunk. */
const branches = [0, SECOND_BRANCH].map((turn) => ({ cos: Math.cos(turn), sin: Math.sin(turn) }));

/** Whether this is above or around one of the bare branches, `wide` to each side of it. */
export const isAtBranch = ({ x, z }: Vector3, wide: number, from: number): boolean => branches.some(({ cos, sin }) => x * sin + z * cos > from && Math.abs(x * cos - z * sin) < wide);

/** Where a bird or butterfly may sit; leaves keep out of it. */
export const inPerchSpace = (point: Vector3): boolean => point.y < 2.85 && isAtBranch(point, 0.85, 0.35);

// --- Wood --------------------------------------------------------------------

export type Bark = (point: Vector3, angle: number, along: number) => Color;

/** A bendy round limb along a curve. */
export function limb(points: Vector3[], radius: (along: number, angle: number) => number, rings: number, sides: number, bark: Bark): BufferGeometry {
  const curve = new CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(rings);
  const [positions, normals, colors, faces]: number[][] = [[], [], [], []];
  for (let ring = 0; ring <= rings; ring += 1) {
    const along = ring / rings;
    const center = curve.getPointAt(along);
    for (let side = 0; side <= sides; side += 1) {
      const angle = ((side % sides) / sides) * Math.PI * 2;
      const normal = frames.normals[ring].clone().multiplyScalar(Math.cos(angle)).addScaledVector(frames.binormals[ring], Math.sin(angle));
      const point = center.clone().addScaledVector(normal, radius(along, angle));
      positions.push(...point.toArray());
      normals.push(...normal.toArray());
      colors.push(...bark(point, angle, along).toArray());
      if (ring < rings && side < sides) {
        const here = ring * (sides + 1) + side;
        const next = here + sides + 1;
        faces.push(here, here + 1, next, next, here + 1, next + 1);
      }
    }
  }
  return meshOf(positions, normals, colors, faces);
}

function meshOf(positions: number[], normals: number[], colors: number[], faces: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  return geometry;
}

/** Bark with long cracks (`grain` above 1 makes them finer) and some moss at the foot. */
export function furrowed(light: string, dark: string, grain: number, moss = 0.35): Bark {
  const [pale, deep, green] = [new Color(light), new Color(dark), new Color("#6f7f45")];
  return (point, angle) => {
    const [x, z] = [Math.cos(angle) * 3 * grain + 20, Math.sin(angle) * 3 * grain + 20];
    const crack = noise(x, point.y * 1.6 * grain, z) * 0.65 + noise(x * 2.1, point.y * 4 * grain, z * 2.1) * 0.35;
    const color = pale.clone().lerp(deep, smoothstep(0.42, 0.62, crack));
    return color.lerp(green, moss * smoothstep(1.1, 0, point.y) * smoothstep(0.4, 0.7, noise(x * 0.5, point.y * 3, z * 0.5)));
  };
}

/** Bark without cracks, only faint clouds and rings. */
export function smoothBark(light: string, dark: string): Bark {
  const [pale, deep] = [new Color(light), new Color(dark)];
  return (point, angle) => {
    const cloud = noise(Math.cos(angle) * 1.6 + 9, point.y * 2.2, Math.sin(angle) * 1.6 + 9);
    const ring = noise(Math.cos(angle) + 5, point.y * 16, Math.sin(angle) + 5);
    return pale.clone().lerp(deep, smoothstep(0.35, 0.8, cloud) * 0.6 + smoothstep(0.62, 0.8, ring) * 0.35);
  };
}

/** Where a trunk begins, a little below the ground. */
const FOOT = -0.05;
/**
 * The middle of a trunk that grew towards the light: it bows to one side, back again, and has a kink here and there.
 * It ends above its foot, so the crown stays in the middle. The points are equally high above each other.
 */
export function crooked(top: number, bend: number, seed: number): Vector3[] {
  const random = randomizer(seed * 101 + 7);
  const [bow, wave] = [random() * Math.PI * 2, random() * Math.PI * 2];
  const steps = 9;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const share = step / steps;
    // It leaves the ground upright, or its wide roots would tilt with it.
    const free = Math.min(1, (share * 2.4) ** 2);
    const [wide, narrow] = [Math.sin(share * Math.PI) * bend * free, Math.sin(share * Math.PI * 2) * bend * 0.6 * free];
    const kink = step === steps ? 0 : bend * 0.42 * free;
    return new Vector3(
      Math.cos(bow) * wide + Math.cos(wave) * narrow + (random() - 0.5) * kink,
      FOOT + share * (top - FOOT),
      Math.sin(bow) * wide + Math.sin(wave) * narrow + (random() - 0.5) * kink
    );
  });
}
/** The middle of such a trunk at this height. */
export function trunkAt(points: Vector3[], y: number): Vector3 {
  const share = Math.min(1, Math.max(0, (y - FOOT) / (points[points.length - 1].y - FOOT)));
  return new CatmullRomCurve3(points).getPoint(share).setY(y);
}

/** The trunk, with roots that spread at the foot, and the two bare branches that dwellers perch on. */
export function trunkAndPerch(points: Vector3[], thickness: number, bark: Bark, grain: number, detail: Detail, tip = 0.12): BufferGeometry[] {
  const near = detail === "near";
  const radius = (along: number, angle: number) =>
    thickness * (1 - along * (1 - tip)) * (0.8 + 0.4 * noise(Math.cos(angle) * 1.1 + 9, along * 11, Math.sin(angle) * 1.1 + 9)) + thickness * (0.55 + 0.4 * Math.cos(angle * 5 + 0.6)) * smoothstep(0.09, 0, along);
  const from = trunkAt(points, 1.58);
  // Where somebody sits they are equally high; their ends differ.
  const perch = [from, new Vector3(from.x * 0.6, 1.76, 0.5), new Vector3(0.02, 1.9, 0.95), new Vector3(0.1, 2.02, 1.4)];
  const second = [trunkAt(points, 1.5), ...[[0.05, 1.72, 0.48], [0, 1.9, 0.96], [-0.16, 2.14, 1.28]].map(([x, y, z]) => new Vector3(x, y, z).applyAxisAngle(UP, SECOND_BRANCH))];
  return [
    wooden(limb(points, radius, near ? 170 : 44, near ? 24 : 9, bark), grain),
    ...[perch, second].map((branch) => wooden(limb(branch, (along) => 0.075 * (1 - along * 0.68), near ? 24 : 6, near ? 9 : 5, bark), grain))
  ];
}

// --- Leaves ------------------------------------------------------------------

/** The outline of a leaf from its stem at [0, 0] to its tip near [0, 1], as [across, along]. */
export type LeafShape = ReadonlyArray<readonly [across: number, along: number]>;

const symmetric = (right: LeafShape): LeafShape => [...right, ...right.slice(1, -1).reverse().map(([across, along]) => [-across, along] as const)];

export const leafShapes = {
  /** Used for small plants in the distance. */
  simple: symmetric([[0, 0], [0.42, 0.45], [0, 1]]),
  oval: symmetric([[0, 0], [0.27, 0.2], [0.34, 0.5], [0.2, 0.8], [0, 1]]),
  heart: symmetric([[0, 0.08], [0.24, -0.04], [0.45, 0.2], [0.38, 0.52], [0.14, 0.82], [0, 1.05]]),
  oak: symmetric([[0, 0], [0.12, 0.2], [0.27, 0.27], [0.17, 0.4], [0.37, 0.52], [0.22, 0.65], [0.31, 0.8], [0, 1]]),
  maple: symmetric([[0, 0], [0.42, -0.02], [0.3, 0.2], [0.62, 0.48], [0.28, 0.52], [0.24, 0.72], [0, 1.05]]),
  /** Five leaflets that spread like fingers. */
  fingers: symmetric([[0, 0], [0.5, 0.05], [0.2, 0.22], [0.62, 0.55], [0.2, 0.42], [0.2, 0.8], [0, 1.1]]),
  /** A narrow conifer twig from afar. */
  sprig: symmetric([[0, 0], [0.17, 0.4], [0, 1]]),
  /** A conifer twig with needles on both sides. */
  spray: symmetric([[0, 0], [0.14, 0.2], [0.05, 0.22], [0.17, 0.46], [0.05, 0.48], [0.14, 0.72], [0.03, 0.74], [0, 1]])
} satisfies Record<string, LeafShape>;

/** The leaves of a distant tree: few corners, but still a leaf and not a square. All of them bulge outwards everywhere. */
export const lightShapes = {
  oval: symmetric([[0, 0], [0.31, 0.3], [0.28, 0.64], [0, 1]]),
  heart: symmetric([[0, 0], [0.42, 0.2], [0.33, 0.58], [0, 1.05]]),
  oak: symmetric([[0, 0], [0.24, 0.3], [0.34, 0.64], [0, 1]]),
  maple: symmetric([[0, 0], [0.42, 0.06], [0.54, 0.48], [0, 1.05]])
} satisfies Record<string, LeafShape>;

/** With `veins` the leaves show the texture of real ones. */
export function foliage(veins?: Veins) {
  let corners: LeafShape = [];
  const [positions, normals, colors, faces]: number[][] = [[], [], [], []];
  return {
    /** `outward` lights the leaf as part of the whole crown, so it does not look like loose flakes. */
    add(stem: Vector3, direction: Vector3, facing: Vector3, outward: Vector3, size: number, color: Color, shape: LeafShape) {
      const along = direction.clone().normalize();
      const across = new Vector3().crossVectors(along, facing).normalize();
      const lift = new Vector3().crossVectors(across, along);
      const sign = lift.dot(outward) < 0 ? -1 : 1;
      const first = positions.length / 3;
      const at = (u: number, v: number, raise: number) => stem.clone().addScaledVector(across, u * size).addScaledVector(along, v * size).addScaledVector(lift, raise * size * sign);
      const put = (point: Vector3, shade: number) => {
        positions.push(...point.toArray());
        normals.push(...outward.toArray());
        colors.push(color.r * shade, color.g * shade, color.b * shade);
      };
      if (shape.length === leafShapes.simple.length || lights.has(shape)) {
        corners = shape;
        shape.forEach(([u, v]) => put(at(u, v, 0), 0.88 + v * 0.2));
        for (let corner = 1; corner < shape.length - 1; corner += 1) {
          faces.push(first, ...(sign > 0 ? [first + corner, first + corner + 1] : [first + corner + 1, first + corner]));
        }
        return;
      }
      corners = [[0, 0.42], ...shape];
      // The middle vein stands a little higher than the edges.
      put(at(0, 0.42, 0.09), 0.86);
      shape.forEach(([u, v]) => put(at(u, v, 0), 0.88 + v * 0.2));
      shape.forEach((_, index) => {
        const [a, b] = [first + 1 + index, first + 1 + ((index + 1) % shape.length)];
        // Turned towards the outside, where the light and the viewer are.
        faces.push(first, ...(sign > 0 ? [a, b] : [b, a]));
      });
    },
    /** `light` is what these leaves turn into when they are seen from afar. */
    geometry(light: LeafShape | null = null): BufferGeometry {
      const geometry = meshOf(positions, normals, colors, faces);
      if (veins && corners.length > 0) {
        const goals = light ? goalsOf(corners, light) : corners;
        geometry.userData.blades = { leaves: positions.length / 3 / corners.length, veins, corners: corners.map((corner, index) => [...corner, ...goals[index]] as const) } satisfies Omit<Blades, "first">;
      }
      return geometry;
    },
    /** The corners of each leaf, in the order in which they are stored. */
    corners: () => corners
  };
}
const lights = new Set<LeafShape>(Object.values(lightShapes));

/**
 * The leaves of a tree in both of its models. Seen from afar only the leaves that are `kept` are left, each a little
 * larger. The detailed model knows how to turn into that, so nobody sees when one replaces the other.
 */
export function crownLeaves(detail: Detail, shape: LeafShape, light: LeafShape, grow: number, veins?: Veins) {
  const [kept, others] = [foliage(veins), foliage(veins)];
  type Leaf = Parameters<typeof kept.add>;
  return {
    add(isKept: boolean, ...[stem, direction, facing, outward, size, color]: [Leaf[0], Leaf[1], Leaf[2], Leaf[3], Leaf[4], Leaf[5]]) {
      if (detail === "near") {
        (isKept ? kept : others).add(stem, direction, facing, outward, size, color, shape);
      } else if (isKept) {
        kept.add(stem, direction, facing, outward, size * grow, color, light);
      }
    },
    geometries(): BufferGeometry[] {
      if (detail === "far") {
        return [kept.geometry()];
      }
      return [{ leaves: kept, to: light }, { leaves: others, to: null }].map(({ leaves, to }) => {
        const geometry = leaves.geometry(to);
        geometry.userData.morph = { leaves: geometry.getAttribute("position").count / leaves.corners().length, ...morphOf(leaves.corners(), to, grow) };
        return geometry;
      });
    }
  };
}

/** A dark filling, so that the sky does not shine through a crown. */
export function shadeCore(center: Vector3, size: Vector3, color: Color, detail: Detail): BufferGeometry {
  const ball = new IcosahedronGeometry(1, detail === "near" ? 2 : 1);
  ball.deleteAttribute("uv");
  ball.scale(...size.toArray());
  ball.translate(...center.toArray());
  ball.setAttribute("color", new Float32BufferAttribute(Array.from({ length: ball.getAttribute("position").count }, () => color.toArray()).flat(), 3));
  return ball;
}

const randomDirection = (random: () => number) => {
  const y = random() * 2 - 1;
  const angle = random() * Math.PI * 2;
  const flat = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
};

// --- Whole trees -------------------------------------------------------------

export type Broadleaf = {
  seed: number;
  trunk: { height: number; /** How far it leaves the straight line. */ bend: number; thickness: number; bark: Bark; /** How deep its furrows are, up to 1. */ grain: number };
  /** How far it reaches to each side of its middle, how many limbs carry it, and how uneven it is. */
  crown: { middle: number; width: number; height: number; limbs: number; uneven: number };
  leaves: { shape: LeafShape; afar: LeafShape; veins: Veins; size: number; count: number; dark: string; light: string; accent: string; accentShare: number };
  /** Upright white flower candles on the outside of the crown. */
  candles?: number;
};

/** The leaves of a crown hang on so many twigs. */
const LEAVES_ON_TWIG = 20;
/** No leaf hangs lower than this, and above the bare branches not even as low. */
const [LOWEST, LOWEST_AT_BRANCH] = [2.4, 2.8];

/**
 * The outside of a crown: one round shape with bulges and hollows of every size, as if many twigs had grown to the light at their own pace.
 * Nowhere does it consist of separate balls.
 */
function crownShape({ middle, width, height, uneven }: Broadleaf["crown"], seed: number) {
  const swell = (way: Vector3, fine: number, salt: number) => noise(way.x * fine + salt, way.y * fine + salt, way.z * fine + salt) - 0.5;
  /** How far a bulge stands out here, about from -1 to 1. */
  const bulge = (way: Vector3) => (swell(way, 1.6, 20 + seed) * 1.5 + swell(way, 3.4, 40 + seed) + swell(way, 7.5, 70 + seed) * 0.45) * 1.5;
  const surface = (way: Vector3, depth: number) => {
    const at = new Vector3(way.x * width, way.y * height, way.z * width).multiplyScalar(depth * (1 + bulge(way) * uneven)).add(new Vector3(0, middle, 0));
    const floor = (isAtBranch(at, 1.2, 0) ? LOWEST_AT_BRANCH : LOWEST) + (swell(way, 3.4, 90 + seed) + 0.5) * 0.5;
    // Its underside is nearly flat, because down there it is too dark for leaves.
    at.y = at.y < floor ? floor + (at.y - floor) * 0.12 : at.y;
    return at;
  };
  /** Where the outside looks to: mostly that of the whole crown, and a little that of the bulge. */
  const outward = (way: Vector3) => {
    const whole = new Vector3(way.x / width, way.y / height, way.z / width).normalize();
    const aside = new Vector3().crossVectors(whole, Math.abs(whole.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize();
    const upward = new Vector3().crossVectors(aside, whole);
    const slope = (to: Vector3) => (bulge(way.clone().addScaledVector(to, 0.12).normalize()) - bulge(way)) / 0.12;
    return whole.addScaledVector(aside, -slope(aside) * uneven * 0.55).addScaledVector(upward, -slope(upward) * uneven * 0.55).normalize();
  };
  return { bulge, surface, outward };
}

/** What is behind the leaves: dark, and just as uneven as the crown. */
function crownCore(shape: ReturnType<typeof crownShape>, color: Color, detail: Detail): BufferGeometry {
  const core = new IcosahedronGeometry(1, detail === "near" ? 7 : 4);
  core.deleteAttribute("uv");
  const [place, normal] = [core.getAttribute("position"), core.getAttribute("normal")];
  for (let corner = 0; corner < place.count; corner += 1) {
    const way = new Vector3().fromBufferAttribute(place, corner).normalize();
    const at = shape.surface(way, 0.74);
    place.setXYZ(corner, at.x, at.y + (way.y < 0 ? 0.22 : 0), at.z);
    normal.setXYZ(corner, ...shape.outward(way).toArray());
  }
  core.setAttribute("color", new Float32BufferAttribute(Array.from({ length: place.count }, () => color.toArray()).flat(), 3));
  return core;
}

export function broadleaf({ seed, trunk, crown, leaves, candles = 0 }: Broadleaf, detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(seed);
  const trunkPoints = crooked(trunk.height, trunk.bend, seed);
  const pieces = trunkAndPerch(trunkPoints, trunk.thickness, trunk.bark, trunk.grain, detail, 0.2);
  const [dark, light, accent] = [new Color(leaves.dark), new Color(leaves.light), new Color(leaves.accent)];
  const leafage = crownLeaves(detail, leaves.shape, leaves.afar, 1.42, leaves.veins);
  const shape = crownShape(crown, seed);
  pieces.push(crownCore(shape, dark.clone().multiplyScalar(0.62), detail));

  /** Spread over the crown like seeds on a sunflower, leaving the underside open. */
  const wayOf = (index: number, count: number, loose: number) => {
    const level = 1 - ((index + 0.5) / count) * 1.62;
    const angle = index * 2.39996 + seed + (random() - 0.5) * loose;
    const flat = Math.sqrt(1 - Math.min(1, level * level));
    return new Vector3(Math.cos(angle) * flat, level, Math.sin(angle) * flat);
  };

  for (let index = 0; index < crown.limbs; index += 1) {
    const way = wayOf(index, crown.limbs, 0.5);
    const end = shape.surface(way, 0.8);
    const start = trunkAt(trunkPoints, Math.min(trunk.height * 0.93, Math.max(1.75, end.y - 0.5 - Math.hypot(way.x, way.z) * 0.9)));
    const bend = start.clone().lerp(end, 0.5).add(new Vector3(0, -0.12 + random() * 0.2, 0));
    pieces.push(wooden(limb([start, bend, end], (along) => trunk.thickness * 0.36 * (1 - along * 0.8), near ? 12 : 4, near ? 8 : 4, trunk.bark), trunk.grain));
  }

  const twigs = Math.round(leaves.count / LEAVES_ON_TWIG);
  for (let index = 0; index < twigs; index += 1) {
    const way = wayOf(index, twigs, 0.9);
    // Most twigs reach the light, some end further inside.
    const depth = 0.98 - 0.24 * random() ** 1.7;
    const [root, outward, bulge] = [shape.surface(way, depth), shape.outward(way), shape.bulge(way)];
    const along = outward.clone().multiplyScalar(0.55).addScaledVector(randomDirection(random), 0.62).addScaledVector(UP, -0.1).normalize();
    const across = new Vector3().crossVectors(along, UP).normalize();
    const reach = leaves.size * (1.5 + random() * 0.9);
    const shaded = random();
    for (let leaf = 0; leaf < LEAVES_ON_TWIG; leaf += 1) {
      const [far, tint, fancy, spin, scale] = [random(), random(), random(), randomDirection(random), 0.75 + random() * 0.5];
      const side = leaf % 4 < 2 ? -1 : 1;
      // Left and right of its twig, a little above each other, so that a twig is a loose fan and no ball.
      const at = root.clone().addScaledVector(along, (far - 0.45) * reach * 1.5).addScaledVector(across, side * (0.15 + random() * 0.85) * reach * (1 - far * 0.45)).addScaledVector(spin, leaves.size * 0.45);
      if (inPerchSpace(at)) {
        continue;
      }
      const facing = outward.clone().addScaledVector(UP, 0.35).addScaledVector(spin, 0.6).normalize();
      const hang = along.clone().multiplyScalar(0.55).addScaledVector(across, side * 0.6).addScaledVector(spin, 0.45).addScaledVector(UP, -0.5);
      const sunlit = smoothstep(-0.75, 0.8, outward.y + bulge * 0.45) * smoothstep(0.7, 0.96, depth + (far - 0.5) * 0.1);
      const color = dark.clone().lerp(light, sunlit * 0.62 + tint * 0.22 + shaded * 0.16);
      if (fancy < leaves.accentShare) {
        color.lerp(accent, 0.6);
      }
      leafage.add(leaf % 2 === 0, at, hang, facing, outward.clone().addScaledVector(spin, 0.18).addScaledVector(UP, 0.15).normalize(), leaves.size * scale, color.multiplyScalar(0.66 + sunlit * 0.38));
    }
  }

  const cream = new Color("#f7ecd8");
  const flowers = crownLeaves(detail, leafShapes.simple, leafShapes.simple, 2);
  for (let index = 0; index < candles; index += 1) {
    const level = 0.95 - (index / candles) * 1.05;
    const angle = index * 2.39996 + 0.4;
    const flat = Math.sqrt(1 - level * level);
    const base = shape.surface(new Vector3(Math.cos(angle) * flat, level, Math.sin(angle) * flat), 0.94);
    if (inPerchSpace(base)) {
      continue;
    }
    for (let flower = 0; flower < 46; flower += 1) {
      const rise = random();
      const turn = random() * Math.PI * 2;
      const out = new Vector3(Math.cos(turn), 0.25, Math.sin(turn)).normalize();
      const at = base.clone().addScaledVector(UP, rise * 0.42).addScaledVector(out, 0.085 * (1 - rise * 0.8));
      flowers.add(flower % 5 === 0, at, UP.clone().addScaledVector(out, 0.5), out, out, 0.12, cream.clone().lerp(new Color("#e98f86"), random() * 0.3));
    }
  }
  return finish([...pieces, ...leafage.geometries(), ...(candles > 0 ? flowers.geometries() : [])]);
}

export type Conifer = {
  seed: number;
  height: number;
  bend: number;
  thickness: number;
  bark: Bark;
  grain: number;
  /** Where the green branches start, how wide they reach and how many levels there are. */
  crown: { base: number; width: number; levels: number; droop: number };
  needles: { dark: string; light: string; tip: string };
  cones: { color: string; count: number; upright: boolean };
};

export function conifer({ seed, height, bend, thickness, bark, grain, crown, needles, cones }: Conifer, detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(seed);
  const trunkPoints = crooked(height, bend, seed);
  const pieces = trunkAndPerch(trunkPoints, thickness, bark, grain, detail, 0.08);
  const [dark, light, tip, coneColor] = [needles.dark, needles.light, needles.tip, cones.color].map((color) => new Color(color));
  const twigs = crownLeaves(detail, leafShapes.spray, leafShapes.sprig, 1.3, "needled");

  const core = [crown.base + 0.25, (crown.base + height) / 2, height - 0.25].map((y) => trunkAt(trunkPoints, y));
  pieces.push(limb(core, (along) => crown.width * 0.17 * (1 - along * 0.9), near ? 10 : 4, near ? 12 : 7, () => dark.clone().multiplyScalar(0.6)));

  for (let level = 0; level < crown.levels; level += 1) {
    const share = level / (crown.levels - 1);
    const levelY = crown.base + share * (height - crown.base - 0.12);
    const around = Math.round(9 - share * 4);
    for (let branch = 0; branch < around; branch += 1) {
      const angle = (branch / around) * Math.PI * 2 + level * 1.13 + random() * 0.35;
      const length = (crown.width * (1 - share) ** 0.85 + 0.16) * (0.68 + random() * 0.44);
      // Branches of one level start at different heights, or the crown looks like stacked plates.
      const y = levelY + (random() - 0.5) * 0.2 * (1 - share);
      const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      const across = new Vector3().crossVectors(UP, outward);
      const droop = crown.droop * (1 - share * 1.5);
      const stem = trunkAt(trunkPoints, y);
      const at = (reach: number, fall: number) => stem.clone().addScaledVector(outward, length * reach).addScaledVector(UP, -length * fall);
      const points = [at(0, 0), at(0.4, droop * 0.35), at(0.78, droop * 0.85), at(1, droop * 0.9)];
      const curve = new CatmullRomCurve3(points);
      if (!inPerchSpace(points[2])) {
        pieces.push(wooden(limb(points, (along) => 0.026 * (1 - along * 0.8), near ? 8 : 3, near ? 5 : 3, bark), grain));
      }
      const pairs = Math.max(4, Math.round(length * 9));
      for (let twig = 0; twig <= pairs; twig += 1) {
        const along = 0.16 + (twig / pairs) * 0.84;
        const from = curve.getPoint(along);
        const isKept = twig % 3 !== 1 || twig === pairs;
        for (const side of twig === pairs ? [0] : [-1, 1]) {
          const tint = random();
          const reach = 0.36 * (0.6 + 0.4 * (1 - along)) * (0.4 + Math.min(0.8, length * 0.62)) * (0.85 + random() * 0.3);
          const direction = outward.clone().multiplyScalar(0.75).addScaledVector(across, side * 0.9).addScaledVector(UP, -crown.droop * 0.9 - random() * 0.3 + 0.14);
          if (inPerchSpace(from.clone().addScaledVector(direction.clone().normalize(), reach * 0.7))) {
            continue;
          }
          const normal = outward.clone().multiplyScalar(0.7).addScaledVector(UP, 0.75).normalize();
          // Every twig is rolled by another angle, so from any side some of them show their face.
          const roll = (side === 0 ? 0.5 : side) * (0.35 + random() * 0.95);
          const facing = UP.clone().addScaledVector(outward, 0.35).normalize().applyAxisAngle(direction.clone().normalize(), roll);
          const color = dark.clone().lerp(light, along * 0.55 + tint * 0.4).lerp(tip, smoothstep(0.7, 1, along) * 0.5).multiplyScalar(0.8 + along * 0.4);
          twigs.add(isKept, from, direction, facing, normal, reach * 1.25, color);
          // A smaller twig hangs below every other one and closes the gap to the next level.
          if (side !== 0 && twig % 2 === 0) {
            const hang = outward.clone().multiplyScalar(0.45).addScaledVector(across, side * 0.35).addScaledVector(UP, -0.75).normalize();
            if (!inPerchSpace(from.clone().addScaledVector(hang, reach * 0.7))) {
              twigs.add(isKept, from, hang, outward, normal, reach * 0.95, color.clone().multiplyScalar(0.75));
            }
          }
        }
      }
    }
  }

  // The young shoot at the very top.
  for (let shoot = 0; shoot < 5; shoot += 1) {
    const out = new Vector3(Math.cos(shoot * 1.26), 0, Math.sin(shoot * 1.26));
    twigs.add(true, new Vector3(0, height - 0.32, 0), UP.clone().addScaledVector(out, 0.12), out, out, 0.5, light);
  }

  for (let index = 0; index < cones.count; index += 1) {
    const share = cones.upright ? 0.55 + random() * 0.27 : 0.15 + random() * 0.65;
    const angle = random() * Math.PI * 2;
    const reach = crown.width * (1 - share) ** 0.85 * 0.75;
    const at = new Vector3(Math.cos(angle) * reach, crown.base + share * (height - crown.base) + (cones.upright ? 0.12 : -reach * crown.droop - 0.14), Math.sin(angle) * reach);
    if (!inPerchSpace(at)) {
      pieces.push(shadeCore(at, new Vector3(0.05, 0.125, 0.05), coneColor, "far"));
    }
  }
  return finish([...pieces, ...twigs.geometries()]);
}
