import { BufferGeometry, Color } from "three";

import type { Detail } from "./catalog";
import { bead, eyes, finish, fur, mirrored, noise, sculpt, simplified, skinFromSide, smoothstep, type Bone, type Paint, type Point } from "./sculpt";

type Ball = readonly [x: number, y: number, radius: number];

/** A four-legged animal that faces +x, described by its joints. The skeleton in between is the same for all. */
export type Beast = {
  scale: number;
  /** Size of the skin's mesh cells: smaller is finer. */
  grid: number;
  coat: string;
  belly: string;
  rump: Ball;
  middle: Ball;
  chest: Ball;
  /** Above 1 for narrow bodies. */
  narrow?: number;
  neck: { to: Point; radius: readonly [number, number]; color?: string };
  skull: { at: Point; radius: number; color?: string };
  muzzle: { to: Point; radius: readonly [number, number]; color?: string; endColor?: string };
  legs?: { thigh: number; shin: number; apart: number; foot: "hoof" | "paw" | "sole"; color?: string; shinColor?: string; footColor: string };
  /** Tail, ears, antlers and other parts of its own. Paired parts go in `pairs`. */
  single?: Bone[];
  pairs?: Bone[];
  eye: { x: number; y: number; size: number };
  nose: { size: Point; color: string };
  /** Dark flecks in the coat. */
  fleck?: { color: string; amount: number };
  markings?: Paint;
  hair: { count: number; length: (point: Point) => number };
  /** Separately made parts, such as whiskers or spines. */
  extras?: (detail: Detail, body: BufferGeometry) => BufferGeometry[];
  /** Share of the skin that the light version keeps. */
  light?: number;
};

export const chain = (points: Point[], radii: number[], colors: string[], rest: Partial<Bone> = {}): Bone[] =>
  points.slice(1).map((to, index) => ({
    from: points[index],
    to,
    radius: [radii[index], radii[index + 1]] as const,
    color: colors[Math.min(index, colors.length - 1)],
    endColor: colors[Math.min(index + 1, colors.length - 1)],
    blend: 0.03,
    ...rest
  }));

function legBones({ rump, chest, legs, coat }: Beast): Bone[] {
  if (!legs) {
    return [];
  }
  const { thigh, shin, apart, foot, color = coat, shinColor = color, footColor } = legs;
  const height = chest[1];
  const sole = shin * { hoof: 1.12, paw: 1.3, sole: 1.25 }[foot];
  const reach = shin * { hoof: 0.8, paw: 1.3, sole: 1.35 }[foot];
  // Hooves are plain; other feet are flat, with four toes in front.
  const footAt = (x: number, z: number): Bone[] => {
    if (foot === "hoof") {
      return [{ from: [x, sole, z], to: [x + reach, sole * 0.98, z], radius: [sole, sole * 0.92], color: footColor, blend: 0.01 }];
    }
    const heel = foot === "sole" ? shin * 0.5 : 0;
    return [
      { from: [x - heel, sole * 0.72, z], to: [x + reach, sole * 0.62, z], radius: [sole, sole * 0.95], color: footColor, blend: 0.012, flattenY: 1.45 },
      ...[-0.75, -0.26, 0.26, 0.75].map((spread): Bone => {
        const toe = x + reach + sole * (1.05 - Math.abs(spread) * 0.35);
        return { from: [toe - sole * 0.5, sole * 0.5, z + spread * sole], to: [toe, sole * 0.4, z + spread * sole * 1.12], radius: [sole * 0.38, sole * 0.34], color: footColor, blend: 0.006 };
      })
    ];
  };
  // Every leg is at a different point of its step, so nothing stands like a table.
  return ([[1, 0.055, -0.06], [-1, -0.07, 0.1]] as const).flatMap(([side, frontStep, hindStep]) => {
    const z = apart * side;
    const front = chest[0] + frontStep * height;
    const hind = rump[0] + 0.01 + hindStep * height;
    return [
      { from: [chest[0], chest[1] - chest[2] * 0.2, z * 0.85], to: [chest[0] - 0.02, height * 0.6, z], radius: [thigh, thigh * 0.55], color: coat, endColor: color, blend: 0.07 },
      { from: [chest[0] - 0.02, height * 0.6, z], to: [(chest[0] + front) / 2 + 0.015, height * 0.33, z], radius: [thigh * 0.52, shin * 1.15], color, endColor: shinColor, blend: 0.03 },
      { from: [(chest[0] + front) / 2 + 0.015, height * 0.33, z], to: [front, sole * 1.6, z], radius: [shin * 1.15, shin * 0.95], color: shinColor, blend: 0.012 },
      ...footAt(front, z),
      { from: [rump[0] + 0.03, rump[1] - rump[2] * 0.15, z * 0.8], to: [rump[0] + 0.1, rump[1] * 0.62, z * 1.08], radius: [thigh * 1.3, thigh * 0.72], color: coat, endColor: color, blend: 0.07 },
      { from: [rump[0] + 0.1, rump[1] * 0.62, z * 1.08], to: [hind - 0.06, rump[1] * 0.4, z], radius: [thigh * 0.65, shin * 1.2], color, endColor: shinColor, blend: 0.03 },
      { from: [hind - 0.06, rump[1] * 0.4, z], to: [hind, sole * 1.6, z], radius: [shin * 1.2, shin], color: shinColor, blend: 0.012 },
      ...footAt(hind, z)
    ] satisfies Bone[];
  });
}

export async function beast(animal: Beast, detail: Detail): Promise<BufferGeometry> {
  const { coat, belly, rump, middle, chest, narrow = 1.12, neck, skull, muzzle, eye, nose, fleck, hair } = animal;
  const at = ([x, y]: Ball): Point => [x, y, 0];
  const headColor = skull.color ?? coat;
  const bones: Bone[] = [
    { from: at(rump), to: at(middle), radius: [rump[2], middle[2]], color: coat, blend: 0.08, flattenZ: narrow },
    { from: at(middle), to: at(chest), radius: [middle[2], chest[2]], color: coat, blend: 0.08, flattenZ: narrow },
    { from: at(chest), to: neck.to, radius: neck.radius, color: coat, endColor: neck.color ?? coat, blend: 0.08, flattenZ: narrow },
    { from: neck.to, to: skull.at, radius: [neck.radius[1], skull.radius], color: neck.color ?? coat, endColor: headColor, blend: 0.04 },
    { from: skull.at, to: muzzle.to, radius: muzzle.radius, color: muzzle.color ?? headColor, endColor: muzzle.endColor ?? muzzle.color ?? headColor, blend: 0.04 },
    ...legBones(animal),
    ...(animal.single ?? []),
    ...mirrored(animal.pairs ?? [])
  ];

  const [under, dark] = [new Color(belly), new Color(fleck?.color ?? "#000000")];
  const underside = Math.min(rump[1] - rump[2], middle[1] - middle[2], chest[1] - chest[2]);
  const body = sculpt(bones, animal.grid, (color, point, normal) => {
    const [x, y, z] = point;
    if (fleck) {
      const pattern = noise(x * 20 + 50, y * 55, z * 55 + 50) * 0.6 + noise(x * 8 + 50, y * 18, z * 18 + 50) * 0.4;
      color.lerp(dark, smoothstep(0.42, 0.8, pattern) * fleck.amount);
    }
    if (x < chest[0] + chest[2] && x > rump[0] - rump[2] && y > underside - 0.02) {
      color.lerp(under, smoothstep(0.25, 0.85, -normal[1]) * 0.92);
    }
    animal.markings?.(color, point, normal);
  });

  const [dx, dy] = [muzzle.to[0] - skull.at[0], muzzle.to[1] - skull.at[1]];
  const length = Math.hypot(dx, dy);
  const tip: Point = [muzzle.to[0] + (dx / length) * muzzle.radius[1] * 0.86, muzzle.to[1] + (dy / length) * muzzle.radius[1] * 0.86 + nose.size[1] * 0.45, 0];
  const [eyeX, eyeY, eyeZ] = skinFromSide(bones, eye.x, eye.y);
  // Ears only get a very short coat.
  const coatLength = (point: Point) => {
    const onEar = point[1] > skull.at[1] + skull.radius * 0.8 && point[0] > skull.at[0] - 0.2 && Math.abs(point[2]) > 0.03;
    const length = onEar ? Math.min(0.006, hair.length(point)) : hair.length(point);
    // Bare legs still get a hint of fur, down to the feet.
    return animal.legs && length === 0 && point[1] > animal.legs.shin * 3 ? 0.008 : length;
  };
  const model = finish([
    ...(detail === "near" ? [body, fur(body, hair.count, coatLength)] : [await simplified(body, animal.light ?? 0.13)]),
    ...eyes([eyeX, eyeY, eyeZ - eye.size * 0.3], eye.size, detail),
    bead(tip, nose.size, nose.color, detail),
    ...(animal.extras?.(detail, body) ?? [])
  ]);
  return model.scale(animal.scale, animal.scale, animal.scale);
}
