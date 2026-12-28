import { BufferGeometry, Color } from "three";

import type { Detail } from "./catalog";
import { bead, eyes, finish, fur, mirrored, noise, sculpt, simplified, smoothstep, type Bone, type Point } from "./sculpt";

const coat = "#a8683a";
const pale = "#ecdcc0";
const horn = "#8d7354";
const hornTip = "#d8c7a4";

/** One front and one hind leg; `stride` moves the foot so the deer does not stand like a table. */
function legs(side: 1 | -1, front: number, hind: number): Bone[] {
  const z = 0.095 * side;
  return [
    { from: [0.32, 0.84, z], to: [0.33, 0.56, z], radius: [0.115, 0.053], color: coat, blend: 0.08 },
    { from: [0.33, 0.56, z], to: [0.34 + front * 0.5, 0.31, z], radius: [0.05, 0.029], color: coat, endColor: "#b98654", blend: 0.03 },
    { from: [0.34 + front * 0.5, 0.31, z], to: [0.33 + front, 0.075, z], radius: [0.03, 0.021], color: "#b98654", endColor: "#c9a57a", blend: 0.012 },
    { from: [0.33 + front, 0.06, z], to: [0.365 + front, 0.02, z], radius: [0.025, 0.027], color: "#2a211c", blend: 0.008 },
    { from: [-0.42, 0.86, z * 0.9], to: [-0.33, 0.59, z * 1.1], radius: [0.165, 0.075], color: coat, blend: 0.08 },
    { from: [-0.33, 0.59, z * 1.1], to: [-0.5 + hind * 0.6, 0.375, z], radius: [0.066, 0.031], color: coat, endColor: "#b98654", blend: 0.03 },
    { from: [-0.5 + hind * 0.6, 0.375, z], to: [-0.45 + hind, 0.075, z], radius: [0.032, 0.022], color: "#b98654", endColor: "#c9a57a", blend: 0.012 },
    { from: [-0.45 + hind, 0.06, z], to: [-0.415 + hind, 0.02, z], radius: [0.025, 0.027], color: "#2a211c", blend: 0.008 }
  ];
}

/** Broad antlers: a round beam with two forward tines that widens into a flat blade with short points. */
const antler = mirrored([
  { from: [0.63, 1.43, 0.045], to: [0.53, 1.6, 0.17], radius: [0.029, 0.024], color: horn, blend: 0.012 },
  { from: [0.53, 1.6, 0.17], to: [0.46, 1.78, 0.27], radius: [0.024, 0.034], color: horn, blend: 0.02 },
  { from: [0.62, 1.47, 0.07], to: [0.76, 1.58, 0.12], radius: [0.021, 0.012], color: horn, endColor: hornTip, blend: 0.012 },
  { from: [0.52, 1.64, 0.19], to: [0.64, 1.75, 0.23], radius: [0.02, 0.012], color: horn, endColor: hornTip, blend: 0.012 },
  { from: [0.46, 1.78, 0.27], to: [0.36, 1.98, 0.35], radius: [0.036, 0.074], color: horn, endColor: "#a98f6b", blend: 0.05, flattenZ: 3 },
  { from: [0.36, 1.98, 0.35], to: [0.31, 2.2, 0.39], radius: [0.074, 0.062], color: "#a98f6b", blend: 0.05, flattenZ: 3 },
  // Uneven points along the back edge and the top, each a different length.
  ...([
    [[0.33, 2.2], [0.41, 2.37], 0.036],
    [[0.31, 2.2], [0.29, 2.4], 0.034],
    [[0.3, 2.18], [0.16, 2.31], 0.034],
    [[0.32, 2.1], [0.13, 2.17], 0.03],
    [[0.34, 2.02], [0.19, 2.02], 0.028],
    [[0.38, 1.94], [0.21, 1.86], 0.03]
  ] as const).map(([[fromX, fromY], [x, y], width]): Bone => ({ from: [fromX, fromY, 0.38], to: [x, y, 0.4], radius: [width, 0.011], color: "#a98f6b", endColor: hornTip, blend: 0.035, flattenZ: 1.5 }))
]);

const bones: Bone[] = [
  { from: [-0.42, 0.9, 0], to: [0, 0.87, 0], radius: [0.195, 0.215], color: coat, blend: 0.08, flattenZ: 1.18 },
  { from: [0, 0.87, 0], to: [0.33, 0.89, 0], radius: [0.215, 0.2], color: coat, blend: 0.08, flattenZ: 1.18 },
  { from: [0.34, 0.92, 0], to: [0.52, 1.14, 0], radius: [0.17, 0.105], color: coat, blend: 0.09, flattenZ: 1.15 },
  { from: [0.52, 1.14, 0], to: [0.63, 1.32, 0], radius: [0.1, 0.075], color: "#b0744a", blend: 0.06 },
  { from: [0.63, 1.35, 0], to: [0.73, 1.33, 0], radius: [0.08, 0.066], color: "#a06a40", blend: 0.04 },
  { from: [0.73, 1.325, 0], to: [0.89, 1.255, 0], radius: [0.057, 0.037], color: "#a87850", endColor: "#c4a27c", blend: 0.03 },
  { from: [-0.6, 0.97, 0], to: [-0.67, 0.72, 0], radius: [0.034, 0.02], color: "#1f1814", blend: 0.02 },
  ...legs(1, 0.05, -0.05),
  ...legs(-1, -0.06, 0.09),
  ...mirrored([
    { from: [0.6, 1.39, 0.055], to: [0.555, 1.44, 0.15], radius: [0.022, 0.042], color: coat, blend: 0.02, flattenX: 1.9 },
    { from: [0.555, 1.44, 0.15], to: [0.52, 1.47, 0.235], radius: [0.042, 0.01], color: coat, endColor: "#5a3b25", blend: 0.012, flattenX: 1.9 }
  ]),
  ...antler
];

/** White spots: loose rows on the flanks and a tidy line along the back. */
const spots: Array<readonly [x: number, y: number, size: number]> = [
  ...Array.from({ length: 34 }, (_, index) => {
    const row = index % 4;
    const column = Math.floor(index / 4);
    const wobble = (seed: number) => noise(index * 3.7, seed, 0.5) - 0.5;
    return [-0.54 + column * 0.108 + (row % 2) * 0.054 + wobble(1.5) * 0.05, 0.8 + row * 0.068 + wobble(7.5) * 0.035, 0.017 + noise(index * 1.9, 3.5, 0.5) * 0.009] as const;
  })
];

export async function fallowDeer(detail: Detail): Promise<BufferGeometry> {
  const white = new Color("#f6ecd9");
  const cream = new Color(pale);
  const dark = new Color("#4a2c1a");
  const black = new Color("#1f1814");

  const body = sculpt(bones, 0.0155, (color, [x, y, z]: Point, [nx, ny]) => {
    const onTorso = x < 0.44 && y > 0.64 && y < 1.16;
    const fleck = noise(x * 38, y * 70, z * 70);
    if (y < 1.45) {
      color.lerp(dark, smoothstep(0.5, 0.95, fleck) * 0.22);
    }
    if (onTorso) {
      color.lerp(dark, smoothstep(0.035, 0.012, Math.abs(z)) * smoothstep(0.6, 0.9, ny) * 0.85);
      color.lerp(cream, smoothstep(0.3, 0.8, -ny) * 0.95);
      for (const [spotX, spotY, size] of spots) {
        color.lerp(white, smoothstep(size * 1.25, size * 0.7, Math.hypot(x - spotX, y - spotY)) * (Math.abs(z) > 0.05 ? 0.95 : 0));
      }
      // The light rump patch, edged in black, on either side of the tail.
      const rump = Math.hypot((y - 0.86) / 1.25, z);
      if (nx < -0.45 && x < -0.5) {
        color.lerp(black, smoothstep(0.155, 0.13, rump)).lerp(white, smoothstep(0.128, 0.112, rump) * (Math.abs(z) > 0.022 ? 1 : 0));
      }
    }
    if (x > 0.36 && y > 0.95 && y < 1.4) {
      color.lerp(cream, smoothstep(0.25, 0.85, nx - ny * 0.6) * (x < 0.68 ? 0.45 : 0.75) * smoothstep(0.1, -0.5, ny));
    }
  });

  const coat = ([x, y]: Point) => (y < 0.62 || y > 1.3 ? 0 : x > 0.36 ? 0.03 : 0.015);
  return finish([
    ...(detail === "near" ? [body, fur(body, 9000, coat)] : [await simplified(body, 0.14)]),
    ...eyes([0.715, 1.362, 0.057], 0.0175, detail),
    bead([0.922, 1.262, 0], [0.018, 0.019, 0.027], "#201814", detail)
  ]);
}
