import type { BufferGeometry } from "three";

import { chain } from "./beast";
import type { Detail } from "./catalog";
import { bead, finish, mirrored, noise, sculpt, simplified, skinFromSide, smoothstep, type Bone, type Paint, type Point } from "./sculpt";
import { ball, blend, tint } from "./surface";

type Frog = {
  scale: number;
  skin: string;
  belly: string;
  /** 1 is a stout toad; lower is slimmer. */
  stout: number;
  /** Round discs at the ends of the toes. */
  pads: boolean;
  iris: string;
  warts?: readonly [count: number, color: string];
  paint?: Paint;
};

async function frog({ scale, skin, belly, stout, pads, iris, warts, paint }: Frog, detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const thick = 0.62 + stout * 0.38;
  const toes = (from: Point, reach: number, turns: number[]): Bone[] =>
    turns.flatMap((turn) => {
      const tip: Point = [from[0] + Math.cos(turn) * reach, 0.012, from[2] + Math.sin(turn) * reach];
      return [
        { from, to: tip, radius: [0.014, 0.009], color: skin, blend: 0.008 },
        ...(pads ? [{ from: tip, to: tip, radius: [0.018, 0.018] as const, color: skin, blend: 0.004, flattenY: 1.6 }] : [])
      ] satisfies Bone[];
    });
  const bones: Bone[] = [
    { from: [-0.2, 0.13, 0], to: [0.05, 0.2, 0], radius: [0.105 * thick, 0.15 * thick], color: skin, blend: 0.05, flattenZ: 0.9 },
    { from: [0.05, 0.2, 0], to: [0.19, 0.235, 0], radius: [0.14 * thick, 0.105], color: skin, blend: 0.05, flattenZ: 0.86 },
    { from: [0.19, 0.225, 0], to: [0.285, 0.21, 0], radius: [0.095, 0.052], color: skin, blend: 0.04, flattenZ: 0.72 },
    ...mirrored([
      { from: [0.185, 0.3, 0.075], to: [0.19, 0.305, 0.08], radius: [0.042, 0.042], color: skin, blend: 0.015 },
      // Folded hind legs, ready to jump.
      { from: [-0.2, 0.13, 0.08], to: [0.0, 0.12, 0.215], radius: [0.075 * thick, 0.058 * thick], color: skin, blend: 0.03 },
      { from: [0.0, 0.1, 0.22], to: [-0.2, 0.05, 0.17], radius: [0.046 * thick, 0.032], color: skin, blend: 0.02 },
      { from: [-0.2, 0.034, 0.17], to: [-0.02, 0.02, 0.235], radius: [0.028, 0.02], color: skin, blend: 0.015 },
      ...toes([-0.02, 0.018, 0.235], 0.12, [-0.1, 0.25, 0.6, 0.95]),
      { from: [0.11, 0.15, 0.11], to: [0.08, 0.085, 0.19], radius: [0.05 * thick, 0.033], color: skin, blend: 0.03 },
      { from: [0.08, 0.085, 0.19], to: [0.17, 0.024, 0.165], radius: [0.031, 0.021], color: skin, blend: 0.015 },
      ...toes([0.17, 0.02, 0.165], 0.075, [-0.7, -0.1, 0.5, 1.1])
    ])
  ];
  const body = sculpt(bones, near ? 0.0092 : 0.0115, (color, point, normal) => {
    const [x, y, z] = point;
    color.lerp(tint(belly), smoothstep(0.05, -0.55, normal[1] - normal[0] * 0.25) * (Math.abs(z) < 0.16 && y > 0.04 ? 0.95 : 0.3));
    paint?.(color, point, normal);
    // The line of the wide mouth.
    color.lerp(tint("#2b2417"), smoothstep(0.007, 0.002, Math.abs(y - 0.192 - (0.28 - x) * 0.12)) * smoothstep(0.13, 0.17, x) * 0.7);
  });
  const pieces: BufferGeometry[] = [];
  if (warts && near) {
    const [count, color] = warts;
    for (let index = 0; index < count; index += 1) {
      const x = -0.27 + noise(index * 3.1, 2, 7) * 0.5;
      const y = 0.15 + noise(index * 5.7, 9, 1) * 0.17;
      const at = skinFromSide(bones, x, y);
      const size = 0.004 + noise(index * 2.3, 4, 4) * 0.009;
      if (at[2] > 0.02) {
        pieces.push(...[1, -1].map((side) => ball([at[0], at[1], at[2] * side], [size, size, size * 0.7], blend(skin, color, noise(index * 1.7, 8, 8) * 0.6), 1)));
      }
    }
  }
  const model = finish([
    near ? body : await simplified(body, 0.3),
    ...pieces,
    ...[1, -1].flatMap((side) => [
      bead([0.198, 0.311, 0.098 * side], [0.031, 0.031, 0.024], iris, detail),
      bead([0.202, 0.311, 0.108 * side], [0.021, 0.011, 0.016], "#120d09", detail),
      bead([0.212, 0.324, 0.119 * side], [0.005, 0.005, 0.004], "#ffffff", detail),
      bead([0.325, 0.228, 0.017 * side], [0.006, 0.005, 0.004], "#2b2417", detail)
    ])
  ]);
  return model.scale(scale, scale, scale);
}

const toad: Frog = {
  scale: 1.45,
  skin: "#85704a",
  belly: "#cdbd97",
  stout: 1.12,
  pads: false,
  iris: "#d08a35",
  warts: [190, "#5a4528"],
  paint: (color, [x, y, z]) => {
    color.lerp(tint("#574428"), smoothstep(0.52, 0.72, noise(x * 17 + 30, y * 17, z * 17 + 30)) * 0.65);
    // The swollen gland behind each eye.
    color.lerp(tint("#a0875c"), smoothstep(0.06, 0.03, Math.hypot(x - 0.1, y - 0.29)) * 0.6);
  }
};

const treeFrog: Frog = {
  scale: 1.3,
  skin: "#6cb92f",
  belly: "#eef0d6",
  stout: 0.72,
  pads: true,
  iris: "#d9a441",
  paint: (color, [x, y, z]) => {
    // A dark stripe with a pale upper edge, from the nostril through the eye to the flank.
    const line = y - (0.225 + (x < 0.1 ? (x - 0.1) * 0.32 : 0.02));
    const stripe = smoothstep(0.022, 0.012, Math.abs(line)) * smoothstep(-0.2, -0.12, x) * (Math.abs(z) > 0.035 && Math.abs(z) < 0.17 ? 1 : 0);
    color.lerp(tint("#e8edbb"), smoothstep(0.008, 0.003, Math.abs(line - 0.024)) * smoothstep(-0.2, -0.12, x) * (Math.abs(z) > 0.035 && Math.abs(z) < 0.17 ? 0.85 : 0)).lerp(tint("#4a3a1c"), stripe * 0.92);
  }
};

async function salamander(detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const black = "#1c1a1b";
  const spine: Point[] = [[0.36, 0.105, 0.04], [0.2, 0.1, 0.03], [0.02, 0.1, -0.035], [-0.16, 0.095, -0.03], [-0.34, 0.075, 0.05], [-0.52, 0.055, 0.1], [-0.68, 0.035, 0.05], [-0.78, 0.024, -0.04]];
  const leg = (x: number, z: number, side: number, forward: number): Bone[] => {
    const foot: Point = [x + forward, 0.022, z + side * 0.2];
    return [
      ...chain([[x, 0.09, z + side * 0.05], [x + forward * 0.35, 0.085, z + side * 0.15], foot], [0.034, 0.026, 0.02], [black], { blend: 0.015 }),
      ...[-0.7, -0.2, 0.3, 0.8].map((turn): Bone => ({ from: foot, to: [foot[0] + Math.cos(turn) * 0.055, 0.012, foot[2] + Math.sin(turn) * 0.055 + side * 0.014], radius: [0.014, 0.009], color: black, blend: 0.006 }))
    ];
  };
  const bones: Bone[] = [
    ...chain(spine, [0.062, 0.078, 0.084, 0.076, 0.056, 0.042, 0.027, 0.011], [black], { blend: 0.03 }),
    { from: [0.4, 0.108, 0.04], to: [0.5, 0.098, 0.035], radius: [0.078, 0.052], color: black, blend: 0.03, flattenY: 1.25 },
    ...leg(0.22, 0.03, 1, 0.1),
    ...leg(0.22, 0.03, -1, -0.04),
    ...leg(-0.18, -0.03, 1, -0.06),
    ...leg(-0.18, -0.03, -1, 0.09)
  ];
  const body = sculpt(bones, near ? 0.0092 : 0.012, (color, [x, y, z], [, ny]) => {
    // Two broken rows of yellow blotches, and yellow glands behind the eyes.
    const middle = x > 0.36 ? 0.04 : 0.03 * Math.cos((x - 0.25) * 8);
    const row = smoothstep(0.015, 0.03, Math.abs(z - middle)) * smoothstep(-0.05, 0.25, ny);
    const patch = smoothstep(0.52, 0.57, noise(x * 15 + 20, (z > middle ? 5 : 15) + y * 3, 4));
    const gland = smoothstep(0.045, 0.034, Math.hypot(x - 0.385, (Math.abs(z - 0.04) - 0.05) * 1.3)) * smoothstep(-0.1, 0.2, ny);
    color.lerp(tint("#f3c21c"), Math.max(row * patch, gland));
    color.lerp(tint("#8d8a92"), smoothstep(0.93, 1, ny) * 0.3);
  });
  return finish([
    near ? body : await simplified(body, 0.3),
    ...[1, -1].flatMap((side) => [
      bead([0.455, 0.142, 0.038 + 0.056 * side], [0.02, 0.019, 0.017], "#0b0909", detail),
      bead([0.463, 0.151, 0.038 + 0.068 * side], [0.005, 0.005, 0.004], "#ffffff", detail)
    ])
  ]).scale(1.35, 1.35, 1.35);
}

async function turtle(detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const [shell, skin] = ["#33382a", "#3a3d2c"];
  const bones: Bone[] = [
    { from: [-0.09, 0.15, 0], to: [0.07, 0.15, 0], radius: [0.215, 0.21], color: shell, blend: 0.03, flattenY: 1.45, flattenZ: 0.98 },
    { from: [-0.1, 0.11, 0], to: [0.09, 0.11, 0], radius: [0.225, 0.22], color: shell, blend: 0.02, flattenY: 4.2, flattenZ: 0.96 },
    { from: [0.24, 0.13, 0], to: [0.37, 0.19, 0], radius: [0.055, 0.05], color: skin, blend: 0.02 },
    { from: [0.39, 0.205, 0], to: [0.455, 0.195, 0], radius: [0.06, 0.036], color: skin, blend: 0.025 },
    ...chain([[-0.28, 0.09, 0], [-0.4, 0.05, 0.02], [-0.5, 0.03, 0.05]], [0.034, 0.02, 0.007], [skin], { blend: 0.02 }),
    ...mirrored([
      ...chain([[0.16, 0.1, 0.15], [0.235, 0.075, 0.24], [0.275, 0.026, 0.27]], [0.055, 0.044, 0.034], [skin], { blend: 0.02 }),
      ...chain([[-0.19, 0.1, 0.14], [-0.26, 0.07, 0.22], [-0.3, 0.026, 0.25]], [0.058, 0.048, 0.036], [skin], { blend: 0.02 }),
      ...[-0.4, 0, 0.4].flatMap((turn): Bone[] => [
        { from: [0.28, 0.022, 0.27], to: [0.28 + Math.cos(turn) * 0.055, 0.012, 0.275 + Math.sin(turn) * 0.05], radius: [0.013, 0.006], color: "#8c8560", blend: 0.006 },
        { from: [-0.3, 0.022, 0.25], to: [-0.29 + Math.cos(turn) * 0.055, 0.012, 0.265 + Math.sin(turn) * 0.05], radius: [0.013, 0.006], color: "#8c8560", blend: 0.006 }
      ])
    ])
  ];
  // The middles of the shell plates: five along the back and four on each side.
  const plates: Array<readonly [number, number]> = [...[-0.27, -0.14, 0, 0.14, 0.26].map((x) => [x, 0] as const), ...[1, -1].flatMap((side) => [-0.21, -0.07, 0.08, 0.21].map((x) => [x, 0.15 * side] as const))];
  const body = sculpt(bones, near ? 0.0088 : 0.012, (color, [x, y, z], [, ny]) => {
    const onShell = Math.hypot(x / 0.315, z / 0.235) < 1.02 && y > 0.085;
    if (!onShell) {
      // Bright yellow dots on head, legs and tail.
      color.lerp(tint("#e3cd45"), smoothstep(0.66, 0.74, noise(x * 40 + 60, y * 40, z * 40 + 60)) * 0.95);
      return;
    }
    const byDistance = plates.map(([px, pz]) => ({ px, pz, far: Math.hypot(x - px, (z - pz) * 0.95) })).sort((a, b) => a.far - b.far);
    const [first, second] = byDistance;
    if (y > 0.135) {
      const turn = Math.atan2(z - first.pz, x - first.px);
      const rays = smoothstep(0.55, 0.85, Math.sin(turn * 11)) * smoothstep(0.015, 0.03, first.far) * smoothstep(0.35, 0.6, noise(x * 45 + 9, z * 45 + 30, 1) + 0.1);
      color.lerp(tint("#dcc848"), rays * 0.9).lerp(tint("#14160f"), smoothstep(0.009, 0.003, second.far - first.far) * 0.9);
    } else {
      color.lerp(tint("#c9b75a"), smoothstep(0.1, -0.6, ny) * 0.8).lerp(tint("#14160f"), smoothstep(0.85, 0.96, Math.sin(Math.atan2(z, x) * 22)) * 0.8);
    }
  });
  return finish([
    near ? body : await simplified(body, 0.3),
    ...[1, -1].flatMap((side) => [
      bead([0.43, 0.222, 0.041 * side], [0.014, 0.014, 0.011], "#d8b13c", detail),
      bead([0.434, 0.223, 0.048 * side], [0.009, 0.009, 0.006], "#0f0d08", detail)
    ])
  ]).scale(1.35, 1.35, 1.35);
}

export const amphibianBuilders = {
  "common-toad": (detail: Detail) => frog(toad, detail),
  "tree-frog": (detail: Detail) => frog(treeFrog, detail),
  "fire-salamander": salamander,
  "pond-turtle": turtle
};
