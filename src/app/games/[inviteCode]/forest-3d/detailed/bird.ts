import { Vector3, type BufferGeometry, type Color } from "three";

import type { Detail } from "./catalog";
import { bead, eyes, finish, fur, mirrored, sculpt, simplified, skinFromSide, smoothstep, type Bone, type Paint, type Point } from "./sculpt";
import { mix, sheet, tint } from "./surface";
import { limb } from "./tree-kit";

type Ball = readonly [x: number, y: number, radius: number];
export type WingRow = "primary" | "secondary" | "covert" | "lesser";

/** The recipes put the feet at this height; the finished bird is lowered to stand at 0. */
const GROUND = 0.075;

/** A bird that faces +x. */
export type Bird = {
  scale: number;
  rump: Ball;
  chest: Ball;
  head: Ball;
  neck?: number;
  color: string;
  headColor: string;
  paint: Paint;
  wing: { shoulder: readonly [number, number]; tip: readonly [number, number]; width: number; color: (row: WingRow, index: number, along: number, across: number) => Color };
  tail: { length: number; width: number; drop: number; color: (index: number, along: number, across: number) => Color };
  beak: { length: number; depth: number; hook: number; color: string; tipColor?: string };
  legs: { color: string; thick: number; feathered?: string };
  /** Position from the head's middle, in head radii. */
  eye: { forward: number; up: number; size: number; iris?: string; at?: Point };
  extraBones?: Bone[];
  /** Length and width of the body feathers. */
  plumage?: readonly [length: number, width: number];
};

const vane = (along: number) => Math.min(1, Math.sqrt(along * 5 + 0.05)) * (along > 0.78 ? Math.sqrt(Math.max(0, 1 - ((along - 0.78) / 0.22) ** 2)) : 1);

/** In flight the body is level, the legs are tucked away and the wings are spread; the chest stays where it was. */
export async function bird(shape: Bird, detail: Detail, flying = false): Promise<BufferGeometry> {
  const { rump, chest, head, neck = 0.8, color, headColor, wing, tail, beak, legs, eye } = shape;
  const near = detail === "near";
  const [columns, rows] = near ? [4, 9] : [2, 3];
  const trunk: Bone[] = [
    { from: [rump[0], rump[1], 0], to: [chest[0], chest[1], 0], radius: [rump[2], chest[2]], color, blend: 0.07 },
    { from: [chest[0], chest[1], 0], to: [head[0], head[1], 0], radius: [chest[2] * 0.85, head[2] * neck], color, endColor: headColor, blend: 0.07 },
    { from: [head[0], head[1], 0], to: [head[0] + head[2] * 0.25, head[1] - head[2] * 0.08, 0], radius: [head[2], head[2] * 0.86], color: headColor, blend: 0.04 },
    ...(shape.extraBones ?? [])
  ];
  const { thick } = legs;
  const hip: Point = [(rump[0] + chest[0]) / 2 + 0.03, rump[1] - rump[2] * 0.1, chest[2] * 0.42];
  const ankle: Point = [0, GROUND + thick * 2.2, chest[2] * 0.45];
  const [toeColor, shank] = [legs.color, legs.feathered ?? legs.color];
  const toe = (forward: number, sideways: number): Bone => ({ from: ankle, to: [forward, GROUND + thick * 0.6, ankle[2] + sideways], radius: [thick * 0.95, thick * 0.6], color: toeColor, blend: 0.005 });
  const bones: Bone[] = [
    ...trunk,
    ...mirrored(flying ? [] : [
      { from: hip, to: [hip[0] + 0.01, (hip[1] + ankle[1]) * 0.47, hip[2]], radius: [rump[2] * 0.62, legs.feathered ? thick * 2.4 : thick * 1.7], color, endColor: shank, blend: 0.05 },
      { from: [hip[0] + 0.01, (hip[1] + ankle[1]) * 0.5, hip[2]], to: ankle, radius: [legs.feathered ? thick * 2.4 : thick * 1.1, legs.feathered ? thick * 1.5 : thick], color: shank, blend: 0.01 },
      toe(0.07, 0),
      toe(0.055, 0.035),
      toe(0.055, -0.035),
      toe(-0.055, 0)
    ])
  ];
  const body = sculpt(bones, near ? 0.0088 : 0.011, (skin, point, normal) => {
    // The markings are for the body, not for the legs.
    if (point[1] > rump[1] - rump[2] * 0.95) {
      shape.paint(skin, point, normal);
    }
  });
  const pieces: BufferGeometry[] = [];

  // --- Folded wings: rows of feathers that overlap like roof tiles, pressed onto the body. ---
  const [ax, ay] = wing.shoulder;
  const [dx, dy] = [wing.tip[0] - ax, wing.tip[1] - ay];
  const span = Math.hypot(dx, dy);
  const [px, py] = [-dy / span, dx / span];
  const onWing = (along: number, across: number): readonly [number, number] => [ax + dx * along + px * wing.width * across, ay + dy * along + py * wing.width * across];
  const lay = (row: WingRow, index: number, root: readonly [number, number], tip: readonly [number, number], half: number, lift: number) => {
    const [fx, fy] = [tip[0] - root[0], tip[1] - root[1]];
    const length = Math.hypot(fx, fy);
    const [sx, sy] = [-fy / length, fx / length];
    for (const side of [1, -1]) {
      pieces.push(
        sheet(
          columns,
          rows,
          (u, v) => {
            const across = (u * 2 - 1) * half * vane(v);
            const [x, y] = [root[0] + fx * v + sx * across, root[1] + fy * v + sy * across];
            const skin = skinFromSide(trunk, x, y)[2];
            return [x, y, side * (Math.max(skin, 0.03 + rump[2] * 0.25) + lift + (1 - Math.abs(u * 2 - 1)) * half * 0.18)];
          },
          (u, v) => wing.color(row, index, v, u * 2 - 1)
        )
      );
    }
  };
  const count = near ? 7 : 5;
  for (let index = 0; index < count && !flying; index += 1) {
    const t = index / (count - 1);
    lay("primary", index, onWing(0.42, 0.25 + t * 0.4), onWing(1 - t * 0.2, 0.12 + t * 0.42), wing.width * 0.13, 0.004 + (1 - t) * 0.005);
    lay("secondary", index, onWing(0.2, 0.05 + t * 0.75), onWing(0.76 - t * 0.14, 0.02 + t * 0.95), wing.width * 0.15, 0.011 + (1 - t) * 0.005);
    lay("covert", index, onWing(0.06, 0.02 + t * 0.85), onWing(0.46 - t * 0.05, 0.0 + t * 1.02), wing.width * 0.14, 0.018 + (1 - t) * 0.004);
    lay("lesser", index, onWing(-0.08, 0.1 + t * 0.7), onWing(0.24 + (index % 2) * 0.03, 0.02 + t * 0.95), wing.width * 0.14, 0.024 + (index % 2) * 0.003);
  }

  // --- Tail: a narrow fan, the middle feathers on top. ---
  const [tx, ty] = [rump[0] - rump[2] * 0.55, rump[1] - rump[2] * 0.05];
  const angle = tail.drop;
  const quills = near ? 9 : 5;
  for (let index = 0; index < quills; index += 1) {
    const spread = (index / (quills - 1)) * 2 - 1;
    const length = tail.length * (1 - Math.abs(spread) * 0.08);
    pieces.push(
      sheet(
        columns,
        rows,
        (u, v) => {
          const z = spread * tail.width * (0.25 + v * 0.75) + (u * 2 - 1) * tail.width * 0.28 * vane(v);
          const raise = (1 - Math.abs(spread)) * 0.014 + (1 - Math.abs(u * 2 - 1)) * 0.004;
          return [tx - Math.cos(angle) * length * v + Math.sin(angle) * raise, ty - Math.sin(angle) * length * v + Math.cos(angle) * raise, z];
        },
        (u, v) => tail.color(index / (quills - 1), v, u * 2 - 1)
      )
    );
  }

  // --- Beak and eyes ---
  const [hx, hy, hr] = head;
  const base = new Vector3(hx + hr * 0.98, hy - hr * 0.12, 0);
  const point = base.clone().add(new Vector3(beak.length, -beak.length * 0.12 - beak.hook, 0));
  const middle = base.clone().add(new Vector3(beak.length * (beak.hook ? 0.75 : 0.5), beak.hook ? beak.depth * 0.08 : -beak.length * 0.02, 0));
  const beakColor = (along: number) => tint(beak.color).clone().lerp(tint(beak.tipColor ?? beak.color), along);
  pieces.push(
    limb([base.clone().add(new Vector3(-hr * 0.2, 0, 0)), middle, point], (along) => beak.depth * 0.5 * Math.max(0.05, 1 - along ** 1.4), near ? 10 : 4, near ? 10 : 5, (_, __, along) => beakColor(along)),
    limb(
      [base.clone().add(new Vector3(-hr * 0.2, -beak.depth * 0.42, 0)), base.clone().add(new Vector3(beak.length * 0.4, -beak.depth * 0.42, 0)), base.clone().add(new Vector3(beak.length * 0.82, -beak.length * 0.12 - beak.depth * 0.12, 0))],
      (along) => beak.depth * 0.34 * Math.max(0.05, 1 - along ** 1.6),
      near ? 8 : 3,
      near ? 8 : 4,
      () => beakColor(0.1).multiplyScalar(0.82)
    )
  );
  const [ex, ey, ez] = eye.at ?? skinFromSide(trunk, hx + hr * eye.forward, hy + hr * eye.up);
  if (eye.iris) {
    const { iris } = eye;
    pieces.push(...[1, -1].map((side) => bead([ex, ey, (ez - eye.size * 0.5) * side], [eye.size * 1.45, eye.size * 1.45, eye.size * 0.62], iris, detail)));
  }
  pieces.push(...eyes([ex, ey, ez - eye.size * 0.2], eye.size, detail));

  const [length, width] = shape.plumage ?? [0.036, 0.0075];
  const model = finish([
    ...(near ? [body, fur(body, 6500, ([x, y]) => (y < rump[1] - rump[2] ? 0 : y > hy - hr * 0.9 ? (x > hx + hr * 0.3 ? 0 : length * 0.45) : length), { lift: 0.05, width, tip: 1.04, vary: 0.13 })] : [await simplified(body, 0.2)]),
    ...pieces
  ]);
  if (flying) {
    return finish([levelled(model, shape), ...spreadWings(shape, near)]).translate(0, -GROUND, 0).scale(shape.scale, shape.scale, shape.scale);
  }
  return model.translate(0, -GROUND, 0).scale(shape.scale, shape.scale, shape.scale);
}


/** Turns the body around its chest until it lies flat; the head moves along but keeps looking ahead. */
function levelled(model: BufferGeometry, { rump, chest, head }: Bird): BufferGeometry {
  const angle = -Math.atan2(chest[1] - rump[1], chest[0] - rump[0]) * 0.85;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turn = (x: number, y: number) => [chest[0] + x * cos - y * sin, chest[1] + x * sin + y * cos];
  const [towardsHead, headUp] = [head[0] - chest[0], head[1] - chest[1]];
  const neck = Math.hypot(towardsHead, headUp);
  const [headX, headY] = turn(towardsHead, headUp);
  const [position, normal] = [model.getAttribute("position"), model.getAttribute("normal")];
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const [x, y] = [position.getX(vertex), position.getY(vertex)];
    const isHead = smoothstep(0.35, 0.95, ((x - chest[0]) * towardsHead + (y - chest[1]) * headUp) / neck ** 2);
    const [turnedX, turnedY] = turn(x - chest[0], y - chest[1]);
    position.setXY(vertex, turnedX + (headX + x - head[0] - turnedX) * isHead, turnedY + (headY + y - head[1] - turnedY) * isHead);
    const [nx, ny] = [normal.getX(vertex), normal.getY(vertex)];
    normal.setXY(vertex, (nx * cos - ny * sin) * (1 - isHead) + nx * isHead, (nx * sin + ny * cos) * (1 - isHead) + ny * isHead);
  }
  return model;
}

/** Wings stretched out to both sides, with the same feathers as the folded ones. */
function spreadWings({ chest, wing }: Bird, near: boolean): BufferGeometry[] {
  const [columns, rows] = near ? [4, 9] : [2, 3];
  const length = Math.hypot(wing.tip[0] - wing.shoulder[0], wing.tip[1] - wing.shoulder[1]) * 1.35;
  const chord = wing.width * 1.6;
  const shoulder: Point = [chest[0] + 0.05, chest[1] + chest[2] * 0.5, chest[2] * 0.45];
  const wrist: Point = [shoulder[0] + 0.06, shoulder[1] + 0.03, shoulder[2] + length * 0.42];
  const hand: Point = [wrist[0] - 0.02, wrist[1] + 0.01, wrist[2] + length * 0.16];
  const pieces: BufferGeometry[] = [];
  const count = near ? 9 : 6;
  for (const side of [1, -1]) {
    /** `angle` is 0 straight outwards and a quarter turn straight back. */
    const feather = (row: WingRow, index: number, root: Point, angle: number, reach: number, half: number, lift: number) => {
      const [back, out] = [-Math.sin(angle), Math.cos(angle)];
      pieces.push(
        sheet(
          columns,
          rows,
          (u, v) => {
            const across = (u * 2 - 1) * half * vane(v);
            return [root[0] + back * reach * v + out * across, root[1] + lift + (1 - Math.abs(u * 2 - 1)) * half * 0.15 - v * v * reach * 0.06, (root[2] + out * reach * v - back * across) * side];
          },
          (u, v) => wing.color(row, index % 7, v, u * 2 - 1)
        )
      );
    };
    for (let index = 0; index < count; index += 1) {
      const t = index / (count - 1);
      feather("primary", index, mix(hand, wrist, t), 0.2 + t * 1.15, length * (0.5 - t * 0.13), chord * 0.17, (1 - t) * 0.006);
      feather("secondary", index, mix(wrist, shoulder, t), 1.38 + t * 0.2, chord * 1.1, length * 0.055, 0.008 + t * 0.005);
      feather("covert", index, mix(hand, shoulder, t), 1.2 + t * 0.35, chord * 0.62, length * 0.06, 0.017 + t * 0.004);
      feather("lesser", index, mix(hand, shoulder, t), 1.2 + t * 0.35, chord * 0.36, length * 0.06, 0.025 + t * 0.003);
    }
    pieces.push(limb([shoulder, wrist, hand].map(([x, y, z]) => new Vector3(x, y + 0.012, z * side)), (along) => 0.024 * (1 - along * 0.6), near ? 12 : 4, near ? 8 : 4, () => wing.color("lesser", 4, 0.3, 0)));
  }
  return pieces;
}
