import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three";

import type { Point } from "./sculpt";
import { limb } from "./tree-kit";

/** A thin sheet, such as a wing or a petal. `at` and `paint` get two positions from 0 to 1. */
export function sheet(columns: number, rows: number, at: (u: number, v: number) => Point, paint: (u: number, v: number) => Color): BufferGeometry {
  const [positions, colors, faces]: number[][] = [[], [], []];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const [u, v] = [column / columns, row / rows];
      positions.push(...at(u, v));
      colors.push(...paint(u, v).toArray());
      if (row < rows && column < columns) {
        const here = row * (columns + 1) + column;
        const above = here + columns + 1;
        faces.push(here, here + 1, above, above, here + 1, above + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A point on the smooth curve from `a` to `c` that is pulled towards `b`. */
export const bend = (a: Point, b: Point, c: Point, t: number): Point => mix(mix(a, b, t), mix(b, c, t), t);

const colors = new Map<string, Color>();
/** The same colour object for the same code; clone it before changing it. */
export const tint = (hex: string): Color => {
  const known = colors.get(hex) ?? new Color(hex);
  colors.set(hex, known);
  return known;
};
export const blend = (from: string, to: string, amount: number): Color => tint(from).clone().lerp(tint(to), Math.min(1, Math.max(0, amount)));

/** A shape that is round from above, such as a mushroom cap: its outline from the middle or foot, as [radius, height]. */
export function turned(outline: ReadonlyArray<readonly [radius: number, height: number]>, sides: number, steps: number, paint: (angle: number, along: number) => Color, ripple: (angle: number, along: number) => readonly [radius: number, height: number] = () => [1, 0]): BufferGeometry {
  const curve = new CatmullRomCurve3(outline.map(([radius, height]) => new Vector3(radius, height, 0)));
  const points = curve.getPoints(steps);
  return sheet(
    sides,
    steps,
    (u, v) => {
      const angle = (u % 1) * Math.PI * 2;
      const { x: radius, y: height } = points[Math.round(v * steps)];
      const [wide, raise] = ripple(angle, v);
      return [Math.cos(angle) * Math.max(0, radius) * wide, height + raise, Math.sin(angle) * Math.max(0, radius) * wide];
    },
    (u, v) => paint((u % 1) * Math.PI * 2, v)
  );
}

/** A small smooth ball. */
export function ball(at: Point, size: Point | number, color: Color, level: number): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, level);
  geometry.deleteAttribute("uv");
  const [x, y, z] = typeof size === "number" ? [size, size, size] : size;
  geometry.scale(x, y, z);
  geometry.translate(...at);
  geometry.setAttribute("color", new Float32BufferAttribute(Array.from({ length: geometry.getAttribute("position").count }, () => color.toArray()).flat(), 3));
  return geometry;
}

/** A thin rod through these points: a stalk, a leg, a feeler. */
export const rod = (points: Point[], thickness: number, color: Color, near: boolean, taper = 0.5): BufferGeometry =>
  limb(points.map((point) => new Vector3(...point)), (along) => thickness * (1 - along * taper), near ? 8 : 3, near ? 6 : 3, () => color);
