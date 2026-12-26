import { Vector3, type BufferGeometry, type Color } from "three";

import type { Detail } from "./catalog";
import { cutAtGround, finish, fur, noise, sculpt, simplified, smoothstep, type Bone, type Point } from "./sculpt";
import { ball, bend, blend, rod, tint, turned } from "./surface";
import { foliage, leafShapes, limb, randomizer, UP, type LeafShape } from "./tree-kit";

type Outline = ReadonlyArray<readonly [radius: number, height: number]>;
type Painter = (angle: number, along: number) => Color;

const vector = ([x, y, z]: Point) => new Vector3(x, y, z);

// --- Mushrooms -----------------------------------------------------------------

const gills = (light: string, dark: string, count: number): Painter => (angle, along) => blend(light, dark, smoothstep(0, 0.9, Math.sin(angle * count)) * 0.55 + (1 - along) * 0.25);

/** Three of a kind, each with its own size and lean. */
const cluster = (make: (index: number) => BufferGeometry, places: ReadonlyArray<readonly [x: number, z: number, size: number, lean: number]>): BufferGeometry =>
  finish(places.map(([x, z, size, lean], index) => make(index).scale(size, size, size).rotateY(index * 2.1).rotateZ(lean).translate(x, 0, z)));

/** Blades of grass and fallen leaves around a foot, so that it grows from the forest floor. */
function litter(seed: number, near: boolean, reach: number): BufferGeometry {
  const random = randomizer(seed);
  const leaves = foliage();
  for (let index = 0; index < (near ? 46 : 14); index += 1) {
    const [angle, out] = [random() * Math.PI * 2, reach * (0.35 + random() * 0.65)];
    const at = new Vector3(Math.cos(angle) * out, 0.006 + random() * 0.012, Math.sin(angle) * out);
    if (index % 3 === 0) {
      leaves.add(at, new Vector3(random() - 0.5, 0.12, random() - 0.5), UP, UP, 0.12 + random() * 0.07, blend("#8a5a2f", "#b98a48", random()), near ? leafShapes.oval : leafShapes.simple);
    } else {
      leaves.add(at, new Vector3((random() - 0.5) * 0.6, 1, (random() - 0.5) * 0.6), new Vector3(Math.cos(angle), 0, Math.sin(angle)), UP, 0.1 + random() * 0.12, blend("#5d7f38", "#8fae4c", random()), blade);
    }
  }
  return leaves.geometry();
}
const blade: LeafShape = [[0, 0], [0.05, 0.3], [0.03, 0.7], [0, 1], [-0.03, 0.7], [-0.05, 0.3]];

function pennyBun(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const [sides, steps] = near ? [64, 26] : [16, 8];
  const stem: Outline = [[0.0, 0], [0.13, 0.0], [0.165, 0.07], [0.15, 0.2], [0.115, 0.34], [0.1, 0.47]];
  const cap: Outline = [[0, 0.72], [0.12, 0.71], [0.24, 0.655], [0.315, 0.56], [0.325, 0.49], [0.295, 0.455]];
  const under: Outline = [[0.295, 0.455], [0.24, 0.44], [0.15, 0.45], [0.08, 0.465]];
  const one = () =>
    finish([
      // A fine white net covers the upper stem.
      turned(stem, sides, steps, (angle, along) => blend("#e6d6b4", "#c9ae80", smoothstep(0.35, 0.1, along) * 0.5 + noise(Math.cos(angle) * 4 + 9, along * 12, Math.sin(angle) * 4 + 9) * 0.3).lerp(tint("#fbf5e6"), smoothstep(0.75, 0.95, Math.max(Math.sin(angle * 14 + along * 40), Math.sin(angle * 14 - along * 40))) * smoothstep(0.35, 0.6, along) * 0.7)),
      turned(cap, sides, steps, (angle, along) => blend("#6f4021", "#8f5a2e", noise(Math.cos(angle) * along * 5 + 9, 3, Math.sin(angle) * along * 5 + 9)).lerp(tint("#c9975a"), smoothstep(0.72, 0.98, along) * 0.75).lerp(tint("#c99c70"), smoothstep(0.35, 0.05, along) * 0.25), (angle, along) => [1 + Math.sin(angle * 3) * 0.02 * along, 0]),
      turned(under, sides, near ? 8 : 3, (angle, along) => blend("#d9cf92", "#b5a766", noise(Math.cos(angle) * 40 * (1 - along * 0.6) + 60, 1, Math.sin(angle) * 40 * (1 - along * 0.6) + 60) * 0.8))
    ]);
  return finish([cluster(one, [[0, -0.02, 1.35, 0.03], [0.44, 0.24, 0.82, -0.1], [-0.36, 0.3, 0.66, 0.12]]), litter(3, near, 0.62)]);
}

function flyAgaric(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const [sides, steps] = near ? [64, 22] : [16, 7];
  const one = (index: number) => {
    const young = index === 2;
    const top = young ? 0.42 : 0.62;
    const stem: Outline = [[0, 0], [0.095, 0], [0.105, 0.06], [0.07, 0.13], [0.055, 0.3], [0.048, top - 0.04]];
    const cap: Outline = young
      ? [[0, top + 0.16], [0.1, top + 0.145], [0.165, top + 0.07], [0.17, top - 0.01], [0.13, top - 0.07]]
      : [[0, top + 0.1], [0.12, top + 0.09], [0.24, top + 0.05], [0.31, top - 0.02], [0.325, top - 0.045]];
    const under: Outline = young ? [[0.13, top - 0.07], [0.09, top - 0.06], [0.045, top - 0.04]] : [[0.325, top - 0.045], [0.2, top - 0.012], [0.045, top - 0.03]];
    const skirt: Outline = [[0.05, top - 0.13], [0.085, top - 0.16], [0.115, top - 0.215]];
    // White flakes: larger in the middle, smaller towards the edge.
    const flakes = Array.from({ length: near ? 40 : 14 }, (_, flake) => {
      const out = Math.sqrt((flake + 0.5) / (near ? 40 : 14));
      const angle = flake * 2.4 + index;
      const place = Math.min(cap.length - 1.001, out * (cap.length - 1.6));
      const [[r0, y0], [r1, y1]] = [cap[Math.floor(place)], cap[Math.floor(place) + 1]];
      const [radius, height] = [r0 + (r1 - r0) * (place % 1), y0 + (y1 - y0) * (place % 1)];
      const size = (0.024 - out * 0.01) * (0.7 + ((flake * 7) % 5) * 0.15);
      return ball([Math.cos(angle) * radius * 1.005, height + 0.005, Math.sin(angle) * radius * 1.005], [size, size * 0.62, size], tint("#fbf6ea"), near ? 1 : 0);
    });
    return finish([
      turned(stem, sides / 2, steps, (angle, along) => blend("#f7f1e2", "#d9cdb2", smoothstep(0.7, 1, Math.sin(along * 60)) * smoothstep(0.35, 0.15, along) + noise(Math.cos(angle) * 6 + 9, along * 5, 9) * 0.3)),
      turned(cap, sides, steps, (_, along) => blend("#c9241a", "#e2572a", smoothstep(0.6, 1, along) * 0.75)),
      turned(under, sides * 2, near ? 6 : 2, gills("#fbf6ea", "#cfc3a6", near ? 32 : 8)),
      ...(young ? [] : [turned(skirt, sides, near ? 6 : 2, (angle) => blend("#f9f4e6", "#dcd1b8", smoothstep(0, 1, Math.sin(angle * 20)) * 0.5), (angle, along) => [1, Math.sin(angle * 9) * 0.01 * along])]),
      ...flakes
    ]);
  };
  return finish([cluster(one, [[0, -0.04, 1.32, 0.04], [0.42, 0.24, 0.86, -0.13], [-0.32, 0.32, 0.85, 0.08]]), litter(11, near, 0.62)]);
}

function parasol(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const [sides, steps] = near ? [72, 24] : [16, 8];
  const one = (index: number) => {
    const closed = index === 1;
    const top = closed ? 0.6 : 0.86;
    const stem: Outline = [[0, 0], [0.06, 0], [0.065, 0.05], [0.033, 0.12], [0.027, 0.5], [0.024, top]];
    const cap: Outline = closed
      ? [[0, top + 0.17], [0.07, top + 0.15], [0.125, top + 0.07], [0.125, top - 0.03], [0.07, top - 0.09]]
      : [[0, top + 0.115], [0.045, top + 0.105], [0.1, top + 0.075], [0.25, top + 0.045], [0.37, top - 0.03], [0.385, top - 0.05]];
    const under: Outline = closed ? [[0.07, top - 0.09], [0.026, top - 0.06]] : [[0.385, top - 0.05], [0.22, top + 0.005], [0.03, top - 0.005]];
    const ring: Outline = [[0.03, top - 0.2], [0.065, top - 0.205], [0.068, top - 0.23], [0.032, top - 0.235]];
    return finish([
      // Brown zigzag bands like snake skin.
      turned(stem, near ? 24 : 6, near ? 60 : 8, (angle, along) => blend("#eadfc8", "#8b6845", smoothstep(0.2, 0.6, Math.sin(along * 75 + Math.sin(angle * 5) * 1.3)) * 0.85)),
      turned(cap, sides, steps, (angle, along) => {
        // The skin breaks into brown scales that get rarer towards the edge.
        const scales = noise(Math.cos(angle) * along * 13 + 30, 4, Math.sin(angle) * along * 13 + 30);
        return blend("#e9dcc1", "#7d5a39", along < 0.2 ? 1 : smoothstep(0.42 + along * 0.17, 0.5 + along * 0.17, scales) * 0.95);
      }, (angle, along) => [1 + Math.sin(angle * 26) * 0.012 * smoothstep(0.85, 1, along), 0]),
      turned(under, sides * 2, near ? 6 : 2, gills("#f6eeda", "#c9b893", near ? 36 : 8)),
      turned(ring, sides / 2, near ? 8 : 3, () => tint("#efe4cb"))
    ]);
  };
  return finish([cluster(one, [[0, 0, 1.18, 0.03], [0.36, 0.26, 0.92, -0.08], [-0.34, 0.28, 0.74, 0.1]]), litter(21, near, 0.6)]);
}

function chanterelle(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const [sides, steps] = near ? [84, 20] : [20, 7];
  const one = (index: number) => {
    // One continuous funnel: the ridges outside run from the stem up to the wavy edge.
    const outside: Outline = [[0.0, 0], [0.055, 0.0], [0.06, 0.08], [0.075, 0.24], [0.13, 0.37], [0.24, 0.45], [0.3, 0.465]];
    const inside: Outline = [[0.3, 0.465], [0.25, 0.478], [0.14, 0.445], [0.05, 0.38], [0, 0.35]];
    const wave = (edge: (along: number) => number) => (angle: number, along: number) => {
      const amount = edge(along);
      return [1 + (Math.sin(angle * 3 + index) * 0.1 + Math.sin(angle * 7 + index * 2) * 0.045) * amount, (Math.sin(angle * 4 + index * 1.7) * 0.035 + Math.sin(angle * 9) * 0.012) * amount] as const;
    };
    const ridge = (angle: number, along: number) => smoothstep(-0.2, 0.8, Math.sin(angle * 18 + Math.sin(along * 9 + angle * 3) * 0.7));
    return finish([
      turned(outside, sides * 2, steps, (angle, along) => blend("#f3b63a", "#c9811c", ridge(angle, along) * smoothstep(0.25, 0.5, along) * 0.75 + smoothstep(0.25, 0, along) * 0.25), (angle, along) => {
        const [wide, raise] = wave((t) => smoothstep(0.5, 1, t))(angle, along);
        return [wide * (1 - ridge(angle, along) * 0.035 * smoothstep(0.25, 0.5, along)), raise];
      }),
      turned(inside, sides, near ? 14 : 5, (angle, along) => blend("#f2a92a", "#d8891c", along * 0.6 + noise(Math.cos(angle) * 5 + 9, along * 6, Math.sin(angle) * 5 + 9) * 0.3), wave((t) => smoothstep(0.5, 0, t)))
    ]);
  };
  return finish([cluster(one, [[0.02, -0.08, 1.5, 0.05], [0.42, 0.22, 1.05, -0.14], [-0.36, 0.2, 1.15, 0.13], [0.02, 0.4, 0.7, 0.03]]), litter(31, near, 0.66)]);
}

// --- Plants ----------------------------------------------------------------------

/** Three leaflets on one stalk, as bramble and strawberry have. */
function trefoil(leaves: ReturnType<typeof foliage>, at: Vector3, out: Vector3, size: number, color: Color, shape: LeafShape) {
  for (const turn of [-1.15, 0, 1.15]) {
    const direction = out.clone().setY(0).normalize().applyAxisAngle(UP, turn).setY(turn === 0 ? 0.12 : 0.05);
    leaves.add(at, direction, UP, new Vector3(direction.x * 0.45, 1, direction.z * 0.45).normalize(), size * (turn === 0 ? 1.1 : 0.92), color.clone().multiplyScalar(turn === 0 ? 1 : 0.93), shape);
  }
}
/** A leaf with a toothed edge. */
const toothed: LeafShape = (() => {
  const half: Array<readonly [number, number]> = Array.from({ length: 13 }, (_, index) => {
    const along = index / 13;
    const width = 0.36 * Math.sin(Math.PI * Math.min(1, 0.06 + along ** 0.8 * 0.95));
    return [width * (index % 2 ? 1 : 0.84), along] as const;
  });
  return [...half, [0, 1.02] as const, ...half.slice(1).reverse().map(([across, along]) => [-across, along] as const)];
})();

/** A white flower with five petals and a yellow middle. */
const blossom = (at: Vector3, size: number, petal: string, near: boolean): BufferGeometry[] => {
  const leaves = foliage();
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2;
    leaves.add(at, new Vector3(Math.cos(angle), 0.18, Math.sin(angle)), UP, UP, size, tint(petal), near ? petalShape : leafShapes.simple);
  }
  return [leaves.geometry(), ball([at.x, at.y + size * 0.12, at.z], [size * 0.26, size * 0.17, size * 0.26], tint("#e8c23a"), near ? 2 : 0)];
};
const petalShape: LeafShape = [[0, 0.1], [0.3, 0.35], [0.42, 0.7], [0.25, 0.98], [0, 1.02], [-0.25, 0.98], [-0.42, 0.7], [-0.3, 0.35]];

function blackberries(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(42);
  const leaves = foliage();
  const pieces: BufferGeometry[] = [];
  const canes = 7;
  for (let cane = 0; cane < canes; cane += 1) {
    const turn = (cane / canes) * Math.PI * 2 + random() * 0.4;
    const [reach, height] = [0.62 + random() * 0.16, 0.62 + random() * 0.22];
    const out = new Vector3(Math.cos(turn), 0, Math.sin(turn));
    const at = (t: number): Point => bend([out.x * 0.05, 0, out.z * 0.05], [out.x * reach * 0.45, height * 1.65, out.z * reach * 0.45], [out.x * reach, 0.12, out.z * reach], t);
    pieces.push(limb([0, 0.25, 0.5, 0.75, 1].map((t) => vector(at(t))), (along) => 0.016 * (1 - along * 0.55), near ? 16 : 5, near ? 6 : 3, (_, __, along) => blend("#7a4a3c", "#6f7f3f", along)));
    if (near) {
      pieces.push(...Array.from({ length: 9 }, (_, thorn) => {
        const [x, y, z] = at(0.1 + thorn * 0.095);
        const angle = thorn * 2.2;
        return rod([[x, y, z], [x + Math.cos(angle) * 0.026, y + 0.012, z + Math.sin(angle) * 0.026]], 0.005, tint("#a8624a"), false, 0.9);
      }));
    }
    for (let leaf = 0; leaf < (near ? 9 : 6); leaf += 1) {
      const t = 0.22 + (leaf / (near ? 9 : 6)) * 0.75;
      const side = leaf % 2 ? 1 : -1;
      const stem = vector(at(t));
      const direction = out.clone().applyAxisAngle(UP, side * (0.9 + random() * 0.5));
      const end = stem.clone().addScaledVector(direction, 0.07).add(new Vector3(0, 0.035, 0));
      trefoil(leaves, end, direction, 0.17 + random() * 0.05, blend("#33642f", "#6a9a44", random()), near ? toothed : leafShapes.simple);
    }
    // Berries hang in small groups at the end: ripe ones are black, others still red.
    for (let berry = 0; berry < 3; berry += 1) {
      const [x, y, z] = at(0.72 + berry * 0.11);
      const center: Point = [x + (random() - 0.5) * 0.12, y + 0.06 - berry * 0.02, z + (random() - 0.5) * 0.12];
      const color = random() < 0.28 ? "#b8283a" : "#241531";
      const size = 0.04 + random() * 0.008;
      pieces.push(rod([[x, y, z], [center[0], center[1] + size, center[2]]], 0.005, tint("#6f7f3f"), false));
      const drupelets = near ? 26 : 1;
      for (let index = 0; index < drupelets; index += 1) {
        const level = near ? 1 - ((index + 0.5) / drupelets) * 2 : 0;
        const [angle, flat] = [index * 2.4, Math.sqrt(1 - level * level)];
        const offset = near ? size * 0.72 : 0;
        pieces.push(ball([center[0] + Math.cos(angle) * flat * offset, center[1] + level * offset * 1.25, center[2] + Math.sin(angle) * flat * offset], near ? size * 0.36 : [size, size * 1.2, size], blend(color, "#7a5a9a", level > 0 ? 0.16 : 0), near ? 1 : 0));
      }
    }
    if (cane % 2 === 0) {
      pieces.push(...blossom(vector(at(0.5)).add(new Vector3(0, 0.09, 0)), 0.062, "#f7eef2", near));
    }
  }
  return finish([...pieces, leaves.geometry()]);
}

function strawberries(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(8);
  const leaves = foliage();
  const pieces: BufferGeometry[] = [];
  for (let stalk = 0; stalk < 15; stalk += 1) {
    const turn = stalk * 2.4;
    const reach = 0.16 + (stalk / 15) * 0.34;
    const out = new Vector3(Math.cos(turn), 0, Math.sin(turn));
    const height = 0.36 - reach * 0.38 + random() * 0.07;
    const end: Point = [out.x * reach, height, out.z * reach];
    pieces.push(rod([[out.x * 0.03, 0, out.z * 0.03], [out.x * reach * 0.6, height * 0.72, out.z * reach * 0.6], end], 0.0085, tint("#8a9a4e"), near, 0.3));
    trefoil(leaves, vector(end), out, 0.2 + random() * 0.045, blend("#3f7f33", "#79b04a", random()), near ? toothed : leafShapes.simple);
  }
  // Fruits hang from thin arched stalks, with golden seeds and a green star on top.
  const fruit: Outline = [[0, 0.02], [0.045, 0.012], [0.062, -0.025], [0.05, -0.075], [0.022, -0.118], [0, -0.126]];
  for (let index = 0; index < 7; index += 1) {
    const turn = index * 0.92 + 0.3;
    const reach = 0.42 + (index % 3) * 0.075;
    const [x, z] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
    const hang = 0.2 + (index % 2) * 0.05;
    const ripe = index % 4 !== 3;
    pieces.push(rod([[x * 0.1, 0.02, z * 0.1], [x * 0.7, 0.42, z * 0.7], [x, hang + 0.02, z]], 0.006, tint("#8a9a4e"), near, 0.3));
    pieces.push(
      turned(fruit, near ? 28 : 7, near ? 26 : 5, (angle, along) => {
        const row = along * 11;
        const seed = near ? smoothstep(0.25, 0.14, Math.hypot(((angle / (Math.PI * 2)) * 9 + (Math.floor(row) % 2) * 0.5) % 1 - 0.5, (row % 1) - 0.5)) : 0;
        return blend(ripe ? "#d11f2c" : "#e9d7a4", ripe ? "#ea4a3e" : "#e58a70", along * 0.5).lerp(tint("#f3d064"), seed * 0.85);
      }).scale(1.08, 1.08, 1.08).translate(x, hang, z)
    );
    for (let sepal = 0; sepal < 6; sepal += 1) {
      const angle = (sepal / 6) * Math.PI * 2;
      leaves.add(new Vector3(x, hang + 0.022, z), new Vector3(Math.cos(angle), -0.15, Math.sin(angle)), UP, UP, 0.07, tint("#5b9a3c"), near ? leafShapes.oval : leafShapes.simple);
    }
  }
  for (const [x, y, z] of [[0.2, 0.42, 0.16], [-0.24, 0.44, -0.06], [0.05, 0.45, -0.26]] as const) {
    pieces.push(rod([[x * 0.2, 0, z * 0.2], [x, y, z]], 0.006, tint("#8a9a4e"), near, 0.3), ...blossom(new Vector3(x, y, z), 0.066, "#fdfbf3", near));
  }
  return finish([...pieces, leaves.geometry()]).scale(1.12, 1.12, 1.12);
}

function treeFerns(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(77);
  const leaves = foliage();
  // A short, shaggy trunk of old frond bases.
  const pieces: BufferGeometry[] = [limb([new Vector3(0, 0, 0), new Vector3(0.01, 0.2, 0), new Vector3(0, 0.42, 0.01)], (along, angle) => 0.1 * (1 - along * 0.25) * (1 + Math.sin(angle * 7 + along * 20) * 0.12), near ? 18 : 5, near ? 28 : 7, (point, angle) => blend("#4b3423", "#7d5a39", noise(Math.cos(angle) * 5 + 9, point.y * 26, Math.sin(angle) * 5 + 9)))];
  const fronds = near ? 15 : 13;
  for (let frond = 0; frond < fronds; frond += 1) {
    const turn = frond * 2.4;
    const inner = frond % 3 === 0;
    const reach = inner ? 0.66 : 0.92 + random() * 0.08;
    const out = new Vector3(Math.cos(turn), 0, Math.sin(turn));
    const side = new Vector3(-out.z, 0, out.x);
    const peak = inner ? 1.42 : 1.02 + random() * 0.18;
    const at = (t: number): Point => bend([out.x * 0.05, 0.4, out.z * 0.05], [out.x * reach * 0.5, peak, out.z * reach * 0.5], [out.x * reach, inner ? 0.72 : 0.36, out.z * reach], t);
    pieces.push(limb([0, 0.3, 0.65, 1].map((t) => vector(at(t))), (along) => 0.013 * (1 - along * 0.8), near ? 14 : 4, near ? 5 : 3, (_, __, along) => blend("#7a5a34", "#6f9a40", smoothstep(0, 0.4, along))));
    const pairs = near ? 24 : 10;
    for (let pair = 0; pair < pairs; pair += 1) {
      const t = 0.12 + (pair / pairs) * 0.87;
      const stem = vector(at(t));
      const forward = vector(at(Math.min(1, t + 0.02))).sub(vector(at(Math.max(0, t - 0.02)))).normalize();
      const size = 0.26 * Math.sin(Math.PI * Math.min(0.97, 0.2 + t * 0.78)) * (near ? 1 : 1.12);
      for (const way of [1, -1]) {
        const direction = side.clone().multiplyScalar(way).addScaledVector(forward, 0.35).add(new Vector3(0, -0.16, 0));
        leaves.add(stem, direction, new Vector3(0, 1, 0), new Vector3(out.x * 0.35, 1, out.z * 0.35).normalize(), size, blend("#38783a", "#7fbb4d", t * 0.55 + random() * 0.4), near ? frondlet : leafShapes.simple);
      }
    }
  }
  // Young fronds, still rolled up like the head of a violin.
  for (const [turn, height] of [[0.4, 0.72], [2.6, 0.62], [4.5, 0.66]] as const) {
    const [x, z] = [Math.cos(turn), Math.sin(turn)];
    const curl = Array.from({ length: 15 }, (_, index): Point => {
      const angle = Math.PI - index * 0.62;
      const size = 0.062 * (1 - index / 17);
      return [x * (0.13 + Math.cos(angle) * size), height + Math.sin(angle) * size, z * (0.13 + Math.cos(angle) * size)];
    });
    pieces.push(limb([[x * 0.03, 0.38, z * 0.03] as Point, [x * 0.055, height * 0.8, z * 0.055] as Point, ...curl].map(vector), (along) => 0.017 * (1 - along * 0.55), near ? 60 : 14, near ? 7 : 3, (_, __, along) => blend("#8a6a3c", "#8fbf55", smoothstep(0.1, 0.6, along))));
  }
  return finish([...pieces, leaves.geometry()]);
}
/** One side branch of a fern frond, itself cut into small lobes. */
const frondlet: LeafShape = (() => {
  const half: Array<readonly [number, number]> = Array.from({ length: 14 }, (_, index) => [(index % 2 ? 0.17 : 0.06) * (1 - (index / 14) ** 2 * 0.8), 0.03 + index / 14.5] as const);
  return [[0, 0], ...half, [0, 1.02], ...half.slice().reverse().map(([across, along]) => [-across, along] as const)];
})();

async function moss(detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const cushions: ReadonlyArray<readonly [x: number, z: number, size: number]> = [[0, 0, 0.3], [0.36, 0.16, 0.22], [-0.33, 0.2, 0.24], [0.08, -0.36, 0.23], [-0.3, -0.24, 0.17], [0.1, 0.42, 0.18], [0.42, -0.2, 0.15]];
  const bones: Bone[] = cushions.map(([x, z, size]) => ({ from: [x, 0.01, z], to: [x + 0.03, 0.01, z], radius: [size, size], color: "#5f8a30", blend: 0.045, flattenY: 1.45 }));
  // Two stones that the moss has not covered yet.
  bones.push({ from: [0.24, 0.02, -0.4], to: [0.3, 0.03, -0.44], radius: [0.12, 0.1], color: "#8d8b84", blend: 0.015 }, { from: [-0.52, 0.01, 0.02], to: [-0.56, 0.01, 0.05], radius: [0.1, 0.08], color: "#9a968c", blend: 0.015 });
  const isMoss = (x: number, z: number) => cushions.some(([cx, cz, size]) => Math.hypot(x - cx, z - cz) < size * 1.03);
  const skin = cutAtGround(sculpt(bones, near ? 0.0175 : 0.022, (color, [x, y, z], [, ny]) => {
    if (isMoss(x, z)) {
      color.lerp(tint("#9dc046"), smoothstep(0.35, 0.7, noise(x * 11 + 20, y * 11, z * 11 + 20)) * 0.6).lerp(tint("#33521f"), smoothstep(0.6, 0, ny) * 0.55);
    } else {
      color.multiplyScalar(0.75 + noise(x * 30 + 20, y * 30, z * 30 + 20) * 0.45);
    }
  }));
  const carpet = fur(skin, near ? 22000 : 2600, ([x, y, z]) => (y > 0.01 && isMoss(x, z) ? 0.036 : 0), { lift: 1.1, width: near ? 0.0055 : 0.012, tip: 1.45 });
  // Thin red stalks with spore capsules.
  const stalks = Array.from({ length: near ? 46 : 14 }, (_, index) => {
    const [cx, cz, size] = cushions[index % cushions.length];
    const [angle, out] = [index * 2.4, size * 0.75 * Math.sqrt(((index * 7) % 11) / 11)];
    const [x, z] = [cx + Math.cos(angle) * out, cz + Math.sin(angle) * out];
    const base = Math.sqrt(Math.max(0, size * size - out * out)) / 1.45;
    const height = base + 0.1 + ((index * 5) % 7) * 0.012;
    const tip: Point = [x + Math.cos(angle) * 0.03, height, z + Math.sin(angle) * 0.03];
    return [rod([[x, base, z], [x, height * 0.85, z], tip], 0.0045, tint("#a8552f"), near, 0.3), ball([tip[0], tip[1] + 0.004, tip[2]], [0.011, 0.018, 0.011], tint("#c98a3c"), near ? 1 : 0)];
  }).flat();
  return finish([near ? skin : await simplified(skin, 0.3), carpet, ...stalks]);
}

export const undergrowthBuilders = {
  "penny-bun": pennyBun,
  "parasol-mushroom": parasol,
  chanterelle,
  "fly-agaric": flyAgaric,
  blackberries,
  "wild-strawberries": strawberries,
  "tree-ferns": treeFerns,
  moss
};
