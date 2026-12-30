import { Color, Vector3, type BufferGeometry } from "three";

import { beast, chain, type Beast } from "./beast";
import type { Detail } from "./catalog";
import { bead, cutAtGround, eyes, finish, fur, mirrored, noise, sculpt, simplified, skinFromSide, smoothstep, type Bone, type Paint, type Point } from "./sculpt";
import { limb } from "./tree-kit";

const tint = (hex: string) => new Color(hex);
/** 1 inside the band from `low` to `high`, fading over `soft` on both sides. */
const band = (value: number, low: number, high: number, soft: number) => smoothstep(low - soft, low + soft, value) * smoothstep(high + soft, high - soft, value);

/** A thin hair or whisker. */
const wire = (points: Point[], thickness: number, color: string): BufferGeometry => limb(points.map((point) => new Vector3(...point)), (along) => thickness * (1 - along * 0.7), 6, 4, () => tint(color));

const ear = (root: Point, middle: Point, tip: Point, wide: number, color: string, tipColor = color, thin = 2): Bone[] => [
  { from: root, to: middle, radius: [wide * 0.75, wide], color, blend: 0.02, flattenX: thin },
  { from: middle, to: tip, radius: [wide, wide * 0.25], color, endColor: tipColor, blend: 0.012, flattenX: thin }
];

// --- Dogs and cats -------------------------------------------------------------

const wolf: Beast = {
  scale: 1.32,
  grid: 0.0165,
  coat: "#8a857c",
  belly: "#ddd5c5",
  rump: [-0.42, 0.72, 0.15],
  middle: [-0.02, 0.7, 0.16],
  chest: [0.31, 0.7, 0.19],
  neck: { to: [0.55, 0.89, 0], radius: [0.17, 0.12] },
  skull: { at: [0.63, 0.95, 0], radius: 0.098 },
  muzzle: { to: [0.84, 0.885, 0], radius: [0.064, 0.041], color: "#a89d8b", endColor: "#cfc4b0" },
  legs: { thigh: 0.1, shin: 0.032, apart: 0.1, foot: "paw", color: "#b3a58c", footColor: "#c9bda6" },
  single: chain([[-0.54, 0.75, 0], [-0.68, 0.58, 0], [-0.75, 0.38, 0], [-0.76, 0.26, 0]], [0.045, 0.072, 0.06, 0.018], ["#8a857c", "#7a756d", "#59544d", "#2c2926"], { blend: 0.04 }),
  pairs: ear([0.58, 1.02, 0.052], [0.575, 1.08, 0.066], [0.57, 1.17, 0.07], 0.042, "#8d7f6c", "#4a443d"),
  eye: { x: 0.695, y: 0.968, size: 0.016 },
  nose: { size: [0.02, 0.019, 0.025], color: "#1b1715" },
  fleck: { color: "#3f3b37", amount: 0.45 },
  markings: (color, [x, y, z], [, ny]) => {
    // A dark saddle, and pale cheeks and throat.
    color.lerp(tint("#46423e"), smoothstep(0.1, 0.8, ny) * band(x, -0.6, 0.4, 0.1) * smoothstep(0.66, 0.8, y) * 0.6);
    color.lerp(tint("#e6dfd0"), band(x, 0.58, 0.95, 0.03) * smoothstep(0.945, 0.9, y) * 0.8 * (Math.abs(z) > 0.01 ? 1 : 0.6));
  },
  hair: { count: 17000, length: ([x, y]) => (y < 0.42 && x > -0.6 ? 0 : x > 0.6 ? 0.012 : x > 0.35 || x < -0.55 ? 0.05 : 0.034) }
};

const redFox: Beast = {
  scale: 1.18,
  grid: 0.015,
  coat: "#c8622a",
  belly: "#f0e4d3",
  rump: [-0.35, 0.42, 0.112],
  middle: [-0.02, 0.41, 0.115],
  chest: [0.27, 0.42, 0.132],
  neck: { to: [0.44, 0.57, 0], radius: [0.115, 0.088] },
  skull: { at: [0.51, 0.63, 0], radius: 0.082 },
  muzzle: { to: [0.7, 0.57, 0], radius: [0.05, 0.026], endColor: "#d98a55" },
  legs: { thigh: 0.072, shin: 0.023, apart: 0.07, foot: "paw", shinColor: "#2f211b", footColor: "#211916" },
  single: chain([[-0.44, 0.44, 0], [-0.64, 0.33, 0], [-0.88, 0.25, 0], [-0.98, 0.25, 0], [-1.09, 0.27, 0]], [0.04, 0.085, 0.09, 0.07, 0.02], ["#c8622a", "#b95a28", "#b06032", "#f4ecdf"], { blend: 0.04 }),
  pairs: ear([0.47, 0.69, 0.046], [0.465, 0.75, 0.06], [0.46, 0.85, 0.066], 0.042, "#c8622a", "#1f1815"),
  eye: { x: 0.57, y: 0.648, size: 0.0145 },
  nose: { size: [0.016, 0.015, 0.02], color: "#1b1514" },
  fleck: { color: "#7a3a1c", amount: 0.3 },
  markings: (color, [x, y, z], [nx, ny]) => {
    // White cheeks, throat and chest.
    const white = band(x, 0.5, 0.8, 0.02) * smoothstep(0.615, 0.585, y) + band(x, 0.3, 0.52, 0.05) * smoothstep(0.2, 0.75, nx * 0.6 - ny * 0.8) * smoothstep(0.35, 0.42, y);
    color.lerp(tint("#f5ecdf"), Math.min(1, white) * 0.95);
    if (y > 0.7 && x > 0.44) {
      color.lerp(tint("#241b17"), smoothstep(0.74, 0.8, y) * smoothstep(0.1, -0.5, nx) * (Math.abs(z) > 0.02 ? 1 : 0));
    }
  },
  hair: { count: 16000, length: ([x, y]) => (y < 0.27 && x > -0.45 ? 0 : x > 0.5 ? 0.01 : x < -0.45 ? 0.06 : 0.03) }
};

const lynx: Beast = {
  scale: 1.42,
  grid: 0.0145,
  coat: "#bd9465",
  belly: "#eee2cc",
  rump: [-0.35, 0.67, 0.145],
  middle: [-0.01, 0.63, 0.145],
  chest: [0.28, 0.64, 0.15],
  neck: { to: [0.45, 0.8, 0], radius: [0.13, 0.108] },
  skull: { at: [0.52, 0.86, 0], radius: 0.108 },
  muzzle: { to: [0.625, 0.822, 0], radius: [0.068, 0.046], color: "#cba67a", endColor: "#f0e6d5" },
  legs: { thigh: 0.095, shin: 0.038, apart: 0.09, foot: "paw", footColor: "#d8bb93" },
  single: chain([[-0.47, 0.72, 0], [-0.57, 0.68, 0], [-0.63, 0.61, 0]], [0.042, 0.04, 0.034], ["#bd9465", "#8d6b47", "#17120f"]),
  pairs: [
    ...ear([0.47, 0.94, 0.06], [0.465, 1.0, 0.076], [0.455, 1.1, 0.084], 0.044, "#a98055", "#1d1613"),
    { from: [0.5, 0.82, 0.075], to: [0.465, 0.72, 0.12], radius: [0.055, 0.02], color: "#e9dcc4", endColor: "#4a3a2c", blend: 0.03 }
  ],
  eye: { x: 0.592, y: 0.882, size: 0.0175 },
  nose: { size: [0.014, 0.012, 0.02], color: "#a8665a" },
  markings: (color, [x, y, z]) => {
    // Rosette-like spots, smaller on the legs, none on the face.
    if (x < 0.46 && y > 0.08) {
      const spot = noise(x * 17 + 30, y * 21 + z * 6, z * 17 + 30);
      color.lerp(tint("#4b3423"), smoothstep(0.63, 0.74, spot) * 0.85);
    } else if (x > 0.5) {
      color.lerp(tint("#f3ead9"), smoothstep(0.835, 0.8, y) * 0.9);
      color.lerp(tint("#2c211a"), band(y, 0.852, 0.862, 0.006) * band(x, 0.5, 0.57, 0.015) * 0.7);
    }
  },
  hair: { count: 15000, length: ([x, y]) => (y < 0.12 || y > 0.98 ? 0 : x > 0.5 ? 0.01 : 0.026) },
  extras: () =>
    [1, -1].flatMap((side) => [
      ...[0, 1, 2].map((hair) => wire([[0.455, 1.085, 0.084 * side], [0.45, 1.125, (0.088 + hair * 0.004) * side], [0.435 - hair * 0.01, 1.165, (0.094 + hair * 0.008) * side]], 0.006, "#120e0c")),
      ...[0, 1, 2].map((hair) => wire([[0.645, 0.815, 0.03 * side], [0.66, 0.81 + hair * 0.012, 0.1 * side], [0.64, 0.79 + hair * 0.025, 0.17 * side]], 0.0022, "#f8f4ea"))
    ])
};

// --- Bear and small predators ----------------------------------------------------

const brownBear: Beast = {
  scale: 1.42,
  grid: 0.0195,
  coat: "#6a4427",
  belly: "#50331f",
  rump: [-0.42, 0.61, 0.26],
  middle: [0, 0.59, 0.27],
  chest: [0.35, 0.62, 0.26],
  narrow: 1.06,
  neck: { to: [0.6, 0.73, 0], radius: [0.225, 0.175] },
  skull: { at: [0.7, 0.77, 0], radius: 0.15, color: "#7a5030" },
  muzzle: { to: [0.93, 0.685, 0], radius: [0.088, 0.062], color: "#93683f", endColor: "#a98154" },
  legs: { thigh: 0.155, shin: 0.075, apart: 0.155, foot: "sole", color: "#5a3820", shinColor: "#452b1a", footColor: "#3a2518" },
  single: [
    { from: [0.2, 0.8, 0], to: [0.36, 0.8, 0], radius: [0.1, 0.12], color: "#7d5330", blend: 0.12 },
    { from: [-0.66, 0.66, 0], to: [-0.72, 0.6, 0], radius: [0.05, 0.035], color: "#5a3820", blend: 0.03 }
  ],
  pairs: [{ from: [0.63, 0.895, 0.095], to: [0.62, 0.94, 0.115], radius: [0.05, 0.047], color: "#5f3d23", blend: 0.02, flattenX: 1.7 }],
  eye: { x: 0.81, y: 0.79, size: 0.0165 },
  nose: { size: [0.03, 0.028, 0.038], color: "#17110f" },
  fleck: { color: "#3b2414", amount: 0.5 },
  hair: { count: 20000, length: ([x, y]) => (y < 0.12 ? 0 : x > 0.72 ? 0.018 : 0.052) },
  extras: () =>
    // Long pale claws on every foot.
    ([[0.384, 0.155], [0.307, -0.155], [-0.447, 0.155], [-0.348, -0.155]] as const).flatMap(([x, z]) =>
      [-0.078, -0.027, 0.027, 0.078].map((offset) => {
        const toe = x + 0.209 - Math.abs(offset) * 0.35;
        return wire([[toe - 0.02, 0.05, z + offset], [toe + 0.03, 0.045, z + offset * 1.05], [toe + 0.06, 0.008, z + offset * 1.08]], 0.011, "#c9b68f");
      })
    )
};

const badger: Beast = {
  scale: 1.28,
  grid: 0.0135,
  coat: "#8d8a83",
  belly: "#262220",
  rump: [-0.34, 0.255, 0.15],
  middle: [0, 0.25, 0.155],
  chest: [0.26, 0.24, 0.135],
  narrow: 0.95,
  neck: { to: [0.42, 0.26, 0], radius: [0.115, 0.09], color: "#6f6b66" },
  skull: { at: [0.5, 0.27, 0], radius: 0.08, color: "#f1ece1" },
  muzzle: { to: [0.68, 0.205, 0], radius: [0.056, 0.031], color: "#f1ece1" },
  legs: { thigh: 0.078, shin: 0.036, apart: 0.105, foot: "sole", color: "#2a2523", footColor: "#1c1816" },
  single: chain([[-0.47, 0.27, 0], [-0.6, 0.22, 0], [-0.66, 0.19, 0]], [0.04, 0.045, 0.015], ["#a8a297", "#d8d0bf"]),
  pairs: [{ from: [0.465, 0.33, 0.055], to: [0.46, 0.35, 0.07], radius: [0.026, 0.022], color: "#201c1a", endColor: "#f4efe4", blend: 0.01, flattenX: 1.6 }],
  eye: { x: 0.578, y: 0.268, size: 0.0125 },
  nose: { size: [0.018, 0.016, 0.022], color: "#15110f" },
  fleck: { color: "#3c3835", amount: 0.55 },
  markings: (color, [x, y, z]) => {
    if (x > 0.42) {
      // The black stripes run through the eyes, from the nose over the ears.
      const across = Math.abs(z);
      const black = band(across, 0.026, 0.07, 0.006) * smoothstep(0.205, 0.235, y) * smoothstep(0.7, 0.64, x);
      color.lerp(tint("#f1ece1"), smoothstep(0.42, 0.47, x) * (1 - black)).lerp(tint("#1a1614"), black * smoothstep(0.42, 0.47, x));
      color.lerp(tint("#221d1b"), smoothstep(0.19, 0.17, y) * smoothstep(0.56, 0.5, x));
    }
  },
  hair: { count: 17000, length: ([x, y]) => (y < 0.09 ? 0 : x > 0.46 ? 0.008 : 0.042) }
};

const raccoon: Beast = {
  scale: 1.28,
  grid: 0.013,
  coat: "#827d75",
  belly: "#c5bdae",
  rump: [-0.27, 0.34, 0.165],
  middle: [-0.02, 0.345, 0.15],
  chest: [0.2, 0.3, 0.12],
  narrow: 1.04,
  neck: { to: [0.37, 0.37, 0], radius: [0.108, 0.088] },
  skull: { at: [0.44, 0.41, 0], radius: 0.094 },
  muzzle: { to: [0.6, 0.345, 0], radius: [0.05, 0.029], color: "#e8e2d5" },
  legs: { thigh: 0.074, shin: 0.029, apart: 0.09, foot: "sole", color: "#6e6962", footColor: "#3a3532" },
  single: chain([[-0.41, 0.33, 0], [-0.58, 0.22, 0], [-0.78, 0.19, 0], [-0.94, 0.24, 0]], [0.05, 0.075, 0.07, 0.03], ["#a59d8f"], { blend: 0.04 }),
  pairs: ear([0.4, 0.475, 0.06], [0.395, 0.51, 0.075], [0.39, 0.55, 0.08], 0.036, "#6c6760", "#efe9dc"),
  eye: { x: 0.51, y: 0.423, size: 0.0165 },
  nose: { size: [0.018, 0.016, 0.021], color: "#15110f" },
  fleck: { color: "#3b3733", amount: 0.5 },
  markings: (color, [x, y, z]) => {
    if (x < -0.44) {
      color.lerp(tint("#1f1b19"), smoothstep(0.1, 0.35, Math.sin(x * 52)) * 0.92);
    }
    if (x > 0.44) {
      // The burglar's mask between a white brow and a white muzzle.
      const mask = band(y - (0.52 - x) * 0.12, 0.392, 0.436, 0.008) * smoothstep(0.012, 0.03, Math.abs(z));
      color.lerp(tint("#f2ede2"), smoothstep(0.45, 0.49, x) * band(y, 0.3, 0.468, 0.01)).lerp(tint("#191513"), mask * smoothstep(0.45, 0.48, x));
      color.lerp(tint("#3b3531"), smoothstep(0.014, 0.004, Math.abs(z)) * smoothstep(0.39, 0.41, y));
    }
  },
  hair: { count: 17000, length: ([x, y]) => (y < 0.12 ? 0 : x > 0.44 ? 0.009 : x < -0.42 ? 0.05 : 0.036) }
};

const beechMarten: Beast = {
  scale: 1.32,
  grid: 0.0115,
  coat: "#6f523b",
  belly: "#8a6c52",
  rump: [-0.32, 0.225, 0.088],
  middle: [-0.02, 0.24, 0.08],
  chest: [0.24, 0.23, 0.085],
  neck: { to: [0.4, 0.33, 0], radius: [0.076, 0.062] },
  skull: { at: [0.46, 0.365, 0], radius: 0.061, color: "#7d604a" },
  muzzle: { to: [0.572, 0.328, 0], radius: [0.037, 0.021], color: "#8a6d55" },
  legs: { thigh: 0.055, shin: 0.02, apart: 0.058, foot: "paw", color: "#4f3828", footColor: "#3a281d" },
  single: chain([[-0.4, 0.24, 0], [-0.56, 0.19, 0], [-0.76, 0.2, 0], [-0.9, 0.27, 0]], [0.028, 0.05, 0.052, 0.015], ["#5c4230", "#4a3425", "#3c2a1e"], { blend: 0.03 }),
  pairs: [{ from: [0.43, 0.41, 0.04], to: [0.425, 0.435, 0.052], radius: [0.026, 0.025], color: "#6f523b", endColor: "#e8dcc6", blend: 0.01, flattenX: 1.8 }],
  eye: { x: 0.505, y: 0.374, size: 0.0115 },
  nose: { size: [0.011, 0.01, 0.014], color: "#a56a5d" },
  fleck: { color: "#3f2c1e", amount: 0.35 },
  markings: (color, [x, y], [nx, ny]) => {
    // The white bib on throat and chest, forked towards the front legs.
    color.lerp(tint("#f6f0e3"), band(x, 0.27, 0.46, 0.03) * smoothstep(0.05, 0.55, nx * 0.55 - ny * 0.85) * smoothstep(0.13, 0.17, y));
  },
  hair: { count: 15000, length: ([x, y]) => (y < 0.09 ? 0 : x > 0.43 ? 0.006 : x < -0.4 ? 0.048 : 0.022) }
};

// --- Hoofed animals ----------------------------------------------------------------

const wildBoar: Beast = {
  scale: 1.35,
  grid: 0.0175,
  coat: "#66564a",
  belly: "#493d35",
  rump: [-0.4, 0.53, 0.19],
  middle: [0, 0.55, 0.225],
  chest: [0.3, 0.57, 0.24],
  narrow: 1.3,
  neck: { to: [0.54, 0.56, 0], radius: [0.215, 0.165] },
  skull: { at: [0.62, 0.55, 0], radius: 0.135 },
  muzzle: { to: [0.98, 0.375, 0], radius: [0.09, 0.052], color: "#5b4c41", endColor: "#7b675a" },
  legs: { thigh: 0.1, shin: 0.032, apart: 0.095, foot: "hoof", color: "#372d27", footColor: "#1a1512" },
  single: chain([[-0.57, 0.6, 0], [-0.64, 0.5, 0], [-0.65, 0.36, 0], [-0.66, 0.3, 0]], [0.018, 0.013, 0.02, 0.006], ["#4d4037", "#2a221d"]),
  pairs: [
    ...ear([0.55, 0.67, 0.075], [0.52, 0.74, 0.1], [0.47, 0.84, 0.115], 0.045, "#40352d"),
    ...chain([[0.85, 0.4, 0.055], [0.885, 0.43, 0.1], [0.865, 0.51, 0.112]], [0.019, 0.017, 0.006], ["#f0e6cc"], { blend: 0.006 })
  ],
  eye: { x: 0.72, y: 0.575, size: 0.0145 },
  nose: { size: [0.018, 0.046, 0.05], color: "#8d6f66" },
  fleck: { color: "#2a221d", amount: 0.5 },
  hair: { count: 21000, length: ([x, y, z]) => (y < 0.28 || x > 0.8 ? 0 : Math.abs(z) < 0.05 && y > 0.66 ? 0.11 : x > 0.62 ? 0.022 : 0.045) }
};

const squeaker: Beast = {
  scale: 1.32,
  grid: 0.0115,
  coat: "#a06f42",
  belly: "#d8b88c",
  rump: [-0.24, 0.32, 0.112],
  middle: [0, 0.325, 0.122],
  chest: [0.18, 0.325, 0.115],
  neck: { to: [0.31, 0.365, 0], radius: [0.105, 0.088] },
  skull: { at: [0.37, 0.38, 0], radius: 0.084 },
  muzzle: { to: [0.57, 0.305, 0], radius: [0.055, 0.034], color: "#a8784c", endColor: "#b98c68" },
  legs: { thigh: 0.058, shin: 0.0185, apart: 0.058, foot: "hoof", color: "#a87b50", footColor: "#241b16" },
  single: chain([[-0.34, 0.36, 0], [-0.4, 0.31, 0], [-0.4, 0.23, 0]], [0.012, 0.01, 0.012], ["#a06f42", "#5a3d26"]),
  pairs: ear([0.33, 0.45, 0.05], [0.315, 0.49, 0.066], [0.29, 0.55, 0.076], 0.03, "#94663c"),
  eye: { x: 0.432, y: 0.4, size: 0.014 },
  nose: { size: [0.012, 0.029, 0.031], color: "#b07f70" },
  fleck: { color: "#6b4526", amount: 0.3 },
  markings: (color, [x, y, z]) => {
    // Cream stripes from shoulder to tail, counted around the body from the spine down.
    const around = Math.atan2(Math.abs(z) * 1.12, y - 0.32);
    const stripe = smoothstep(0.35, 0.75, Math.cos(around * 7.2 + 2.4 + Math.sin(x * 14) * 0.25)) * smoothstep(0.15, 0.32, around) * smoothstep(1.9, 1.7, around);
    color.lerp(tint("#f0dbb0"), stripe * band(x, -0.33, 0.24, 0.03) * 0.95);
    color.lerp(tint("#4f321d"), smoothstep(0.17, 0.05, around) * band(x, -0.34, 0.3, 0.04) * 0.8);
  },
  hair: { count: 13000, length: ([x, y]) => (y < 0.2 ? 0 : x > 0.36 ? 0.008 : 0.018) },
  light: 0.2
};

const rumpPatch = (x: number, y: number, size: number): Paint => (color, point, normal) => {
  if (point[0] < x && normal[0] < -0.35) {
    color.lerp(tint("#f4ecdc"), smoothstep(size, size * 0.8, Math.hypot(point[1] - y, point[2])));
  }
};

const roeDeer: Beast = {
  scale: 1.05,
  grid: 0.0145,
  coat: "#b06f3d",
  belly: "#e3cba6",
  rump: [-0.38, 0.8, 0.155],
  middle: [0, 0.77, 0.165],
  chest: [0.28, 0.78, 0.16],
  neck: { to: [0.51, 1.12, 0], radius: [0.135, 0.076] },
  skull: { at: [0.58, 1.2, 0], radius: 0.075, color: "#a5693d" },
  muzzle: { to: [0.75, 1.125, 0], radius: [0.052, 0.033], color: "#a8734b", endColor: "#cdb092" },
  legs: { thigh: 0.088, shin: 0.0205, apart: 0.08, foot: "hoof", shinColor: "#a9754a", footColor: "#211915" },
  pairs: [
    { from: [0.55, 1.26, 0.045], to: [0.51, 1.33, 0.13], radius: [0.02, 0.043], color: "#9c6238", blend: 0.02, flattenX: 1.9 },
    { from: [0.51, 1.33, 0.13], to: [0.475, 1.37, 0.215], radius: [0.043, 0.01], color: "#9c6238", endColor: "#33241a", blend: 0.012, flattenX: 1.9 },
    // Short antlers with three points each.
    ...chain([[0.575, 1.265, 0.034], [0.565, 1.4, 0.06], [0.535, 1.55, 0.075]], [0.024, 0.017, 0.008], ["#6f573d", "#7d6548", "#d9c9a8"], { blend: 0.01 }),
    ...chain([[0.565, 1.4, 0.06], [0.63, 1.48, 0.075]], [0.015, 0.007], ["#7d6548", "#d9c9a8"], { blend: 0.01 }),
    ...chain([[0.55, 1.47, 0.068], [0.485, 1.53, 0.08]], [0.013, 0.007], ["#7d6548", "#d9c9a8"], { blend: 0.01 })
  ],
  eye: { x: 0.635, y: 1.217, size: 0.0175 },
  nose: { size: [0.017, 0.018, 0.026], color: "#17120f" },
  fleck: { color: "#6f3f20", amount: 0.25 },
  markings: (color, point, normal) => {
    rumpPatch(-0.44, 0.84, 0.13)(color, point, normal);
    const [x, y] = point;
    color.lerp(tint("#f1e7d5"), band(x, 0.68, 0.8, 0.015) * smoothstep(1.115, 1.095, y) * 0.9);
  },
  hair: { count: 12000, length: ([x, y]) => (y < 0.5 || y > 1.2 ? 0 : x > 0.32 ? 0.022 : 0.016) }
};

const redDeer: Beast = {
  scale: 1.02,
  grid: 0.0185,
  coat: "#84492b",
  belly: "#a57a55",
  rump: [-0.46, 1.0, 0.2],
  middle: [0, 0.96, 0.22],
  chest: [0.35, 0.99, 0.215],
  neck: { to: [0.66, 1.4, 0], radius: [0.215, 0.13], color: "#5d3521" },
  skull: { at: [0.74, 1.49, 0], radius: 0.095, color: "#7b4a2f" },
  muzzle: { to: [0.99, 1.385, 0], radius: [0.067, 0.043], color: "#835438", endColor: "#a98a70" },
  legs: { thigh: 0.115, shin: 0.028, apart: 0.105, foot: "hoof", shinColor: "#75462c", footColor: "#1f1713" },
  single: [{ from: [-0.65, 1.08, 0], to: [-0.71, 0.95, 0], radius: [0.034, 0.022], color: "#c08d5e", blend: 0.02 }],
  pairs: [
    { from: [0.7, 1.56, 0.06], to: [0.64, 1.62, 0.17], radius: [0.024, 0.046], color: "#7b4a2f", blend: 0.02, flattenX: 1.9 },
    { from: [0.64, 1.62, 0.17], to: [0.6, 1.65, 0.27], radius: [0.046, 0.011], color: "#7b4a2f", endColor: "#4a2d1c", blend: 0.012, flattenX: 1.9 },
    // One long beam per side, with tines that point forwards and a crown of three on top.
    ...chain([[0.725, 1.57, 0.045], [0.64, 1.73, 0.17], [0.55, 1.95, 0.31], [0.53, 2.14, 0.36]], [0.034, 0.028, 0.025, 0.022], ["#5f4630", "#6d5239", "#7d6146"], { blend: 0.012 }),
    ...([
      [[0.71, 1.6, 0.07], [0.83, 1.66, 0.13], [0.92, 1.79, 0.16]],
      [[0.67, 1.68, 0.13], [0.78, 1.76, 0.2], [0.84, 1.88, 0.24]],
      [[0.57, 1.9, 0.28], [0.68, 1.97, 0.35], [0.73, 2.08, 0.38]],
      [[0.53, 2.12, 0.355], [0.6, 2.24, 0.38], [0.62, 2.32, 0.38]],
      [[0.53, 2.12, 0.355], [0.49, 2.26, 0.4], [0.46, 2.36, 0.42]],
      [[0.53, 2.1, 0.355], [0.43, 2.18, 0.37], [0.36, 2.23, 0.37]]
    ] as Point[][]).flatMap((tine) => chain(tine, [0.023, 0.018, 0.0095], ["#7d6146", "#9c8160", "#e4d7b8"], { blend: 0.012 }))
  ],
  eye: { x: 0.81, y: 1.505, size: 0.019 },
  nose: { size: [0.022, 0.023, 0.033], color: "#17120f" },
  fleck: { color: "#4a2616", amount: 0.32 },
  markings: rumpPatch(-0.52, 1.05, 0.16),
  hair: { count: 15000, length: ([x, y]) => (y < 0.66 || y > 1.5 ? 0 : x > 0.4 && x < 0.72 ? 0.075 : x > 0.72 ? 0.008 : 0.02) }
};

// --- Rodents -------------------------------------------------------------------------

const dormouse: Beast = {
  scale: 1.5,
  grid: 0.0085,
  coat: "#918f8b",
  belly: "#f2ede2",
  rump: [-0.13, 0.155, 0.125],
  middle: [0, 0.16, 0.11],
  chest: [0.1, 0.165, 0.085],
  narrow: 1,
  neck: { to: [0.17, 0.205, 0], radius: [0.085, 0.074] },
  skull: { at: [0.22, 0.225, 0], radius: 0.075 },
  muzzle: { to: [0.32, 0.19, 0], radius: [0.041, 0.021], color: "#a39f98", endColor: "#d9d2c6" },
  legs: { thigh: 0.042, shin: 0.015, apart: 0.062, foot: "sole", color: "#a19d96", footColor: "#d9b8a6" },
  single: chain([[-0.23, 0.1, 0], [-0.36, 0.08, 0], [-0.52, 0.12, 0], [-0.62, 0.21, 0]], [0.03, 0.055, 0.062, 0.025], ["#918f8b", "#86837e", "#97948d"], { blend: 0.03 }),
  pairs: [{ from: [0.185, 0.285, 0.05], to: [0.18, 0.31, 0.064], radius: [0.028, 0.032], color: "#a08e85", endColor: "#c9a79b", blend: 0.01, flattenX: 2 }],
  eye: { x: 0.262, y: 0.236, size: 0.0195 },
  nose: { size: [0.0095, 0.009, 0.012], color: "#c98e84" },
  fleck: { color: "#565450", amount: 0.4 },
  markings: (color, [x, y, z], [, ny]) => {
    // Dark rings around the eyes, white cheeks and throat.
    if (x > 0.14) {
      color.lerp(tint("#f4efe5"), smoothstep(0.205, 0.185, y) * smoothstep(0.35, -0.1, ny) * 0.95);
      color.lerp(tint("#2c2927"), smoothstep(0.036, 0.024, Math.hypot(x - 0.262, y - 0.236)) * (Math.abs(z) > 0.03 ? 0.85 : 0));
    }
  },
  hair: { count: 15000, length: ([x, y]) => (y < 0.05 ? 0 : x > 0.18 ? 0.007 : x < -0.25 ? 0.055 : 0.02) },
  extras: () => whiskers([0.33, 0.187, 0.014])
};

const whiskers = ([x, y, z]: Point): BufferGeometry[] =>
  [1, -1].flatMap((side) => [0, 1, 2].map((hair) => wire([[x, y, z * side], [x + 0.02, y + hair * 0.01, (z + 0.05) * side], [x + 0.005, y - 0.015 + hair * 0.025, (z + 0.1) * side]], 0.0013, "#3a3532")));

/** Sits up with a hazelnut in its paws. */
const redSquirrel: Beast = {
  scale: 1.32,
  grid: 0.0098,
  coat: "#b04c21",
  belly: "#f5ebdc",
  rump: [-0.09, 0.15, 0.135],
  middle: [-0.02, 0.26, 0.115],
  chest: [0.04, 0.35, 0.09],
  narrow: 1.05,
  neck: { to: [0.1, 0.45, 0], radius: [0.085, 0.068] },
  skull: { at: [0.145, 0.49, 0], radius: 0.071 },
  muzzle: { to: [0.24, 0.455, 0], radius: [0.042, 0.022], color: "#bd6033", endColor: "#d9a07a" },
  single: chain([[-0.2, 0.08, 0], [-0.33, 0.15, 0], [-0.36, 0.34, 0], [-0.31, 0.54, 0], [-0.4, 0.68, 0], [-0.49, 0.67, 0]], [0.035, 0.075, 0.09, 0.09, 0.07, 0.025], ["#8f3b19", "#a6451e", "#b85628", "#c4673a"], { blend: 0.04, flattenZ: 1.25 }),
  pairs: [
    { from: [-0.08, 0.14, 0.085], to: [0.06, 0.12, 0.115], radius: [0.1, 0.05], color: "#b04c21", blend: 0.04 },
    { from: [0.05, 0.08, 0.115], to: [-0.03, 0.03, 0.115], radius: [0.03, 0.024], color: "#a6451e", blend: 0.02 },
    { from: [-0.03, 0.022, 0.115], to: [0.11, 0.018, 0.122], radius: [0.026, 0.022], color: "#9a3f1c", blend: 0.02, flattenY: 1.5 },
    ...chain([[0.06, 0.36, 0.07], [0.09, 0.27, 0.085], [0.17, 0.31, 0.04], [0.19, 0.325, 0.022]], [0.034, 0.021, 0.015, 0.014], ["#b04c21", "#a6451e", "#8f3b19"], { blend: 0.015 }),
    ...ear([0.115, 0.55, 0.035], [0.105, 0.58, 0.044], [0.095, 0.63, 0.048], 0.024, "#a6451e", "#5a2712")
  ],
  eye: { x: 0.187, y: 0.503, size: 0.0155 },
  nose: { size: [0.009, 0.009, 0.012], color: "#3a2119" },
  fleck: { color: "#6b2a10", amount: 0.28 },
  markings: (color, [x, y], [nx]) => {
    // The white front from chin to thighs.
    color.lerp(tint("#f8f0e2"), smoothstep(0.35, 0.75, nx) * band(y, 0.11, 0.43, 0.02) * band(x, 0, 0.16, 0.02) * 0.97);
  },
  hair: { count: 17000, length: ([x, y]) => (y < 0.05 ? 0 : x > 0.12 ? 0.006 : x < -0.22 ? 0.06 : 0.018) },
  extras: (detail) => [
    bead([0.215, 0.33, 0], [0.032, 0.036, 0.032], "#a8703a", detail),
    bead([0.215, 0.358, 0], [0.02, 0.013, 0.02], "#d8b98a", detail),
    ...whiskers([0.25, 0.45, 0.014]),
    // Tufts that stand up from the ears.
    ...[1, -1].flatMap((side) => [0, 1, 2, 3].map((hair) => wire([[0.095, 0.62, 0.048 * side], [0.085, 0.655, (0.05 + hair * 0.003) * side], [0.07 - hair * 0.008, 0.69, (0.052 + hair * 0.006) * side]], 0.004, "#6b2f16")))
  ]
};

// --- Animals with a shape of their own ---------------------------------------------------

/** The heap of loose earth above a hole of the mole. */
async function molehill(detail: Detail): Promise<BufferGeometry> {
  const soil: Bone[] = Array.from({ length: 15 }, (_, index) => {
    const angle = index * 2.4;
    const reach = Math.sqrt(index / 15) * 0.42;
    const at: Point = [Math.cos(angle) * reach - 0.06, 0.05 - reach * 0.14, Math.sin(angle) * reach];
    return { from: at, to: at, radius: [0.2 - reach * 0.24, 0.2 - reach * 0.24], color: index % 3 ? "#5e432d" : "#6f5238", blend: 0.05 };
  });
  const heap = cutAtGround(sculpt(soil, 0.021, (color, [x, y, z]) => {
    color.lerp(tint("#33231a"), smoothstep(0.4, 0.75, noise(x * 16 + 9, y * 16 + 9, z * 16 + 9)) * 0.75);
  }));
  const clods = Array.from({ length: detail === "near" ? 46 : 14 }, (_, index) => {
    const angle = index * 2.4;
    const reach = 0.2 + (((index * 7) % 13) / 13) * 0.29;
    const size = 0.018 + ((index * 5) % 7) * 0.0055;
    return bead([Math.cos(angle) * reach - 0.06, Math.max(size * 0.5, 0.2 - reach * 0.36), Math.sin(angle) * reach], [size, size * 0.8, size * 1.1], index % 2 ? "#4c3524" : "#76583d", "far");
  });
  return finish([detail === "near" ? heap : await simplified(heap, 0.16), ...clods]).scale(1.35, 1.35, 1.35);
}

async function mole(detail: Detail): Promise<BufferGeometry> {
  const velvet = "#2e2b2e";
  const pink = "#dfa395";
  const bones: Bone[] = [
    { from: [-0.12, 0.12, 0], to: [0.12, 0.29, 0], radius: [0.17, 0.155], color: velvet, blend: 0.05 },
    { from: [0.12, 0.29, 0], to: [0.27, 0.35, 0], radius: [0.145, 0.09], color: velvet, blend: 0.05 },
    { from: [0.27, 0.35, 0], to: [0.41, 0.35, 0], radius: [0.07, 0.024], color: velvet, endColor: pink, blend: 0.03 },
    ...mirrored([
      { from: [0.16, 0.24, 0.11], to: [0.23, 0.19, 0.18], radius: [0.06, 0.04], color: velvet, endColor: pink, blend: 0.03 },
      // Broad digging hands, turned outwards.
      { from: [0.24, 0.185, 0.19], to: [0.31, 0.175, 0.225], radius: [0.05, 0.055], color: pink, blend: 0.015, flattenY: 2.2 },
      ...[-0.07, -0.035, 0, 0.035, 0.07].map((spread): Bone => ({ from: [0.32, 0.17, 0.23 + spread * 0.6], to: [0.4 - Math.abs(spread) * 0.4, 0.15, 0.245 + spread], radius: [0.016, 0.008], color: pink, endColor: "#f3e6d6", blend: 0.008 }))
    ])
  ];
  const body = sculpt(bones, 0.0105, (color, [x, y, z]) => {
    if (x < 0.25) {
      color.lerp(tint("#4a464b"), noise(x * 30 + 9, y * 30, z * 30 + 9) * 0.35);
    }
  });
  const model = finish([
    ...(detail === "near" ? [body, fur(body, 13000, ([x, , z]) => (x > 0.33 || Math.abs(z) > 0.165 ? 0 : 0.016))] : [await simplified(body, 0.18)]),
    bead([0.434, 0.352, 0], [0.016, 0.018, 0.02], "#e8a99b", detail),
    ...whiskers([0.4, 0.34, 0.018])
  ]);
  return model.scale(1.35, 1.35, 1.35);
}

async function hedgehog(detail: Detail): Promise<BufferGeometry> {
  const [face, foot] = ["#b8946b", "#6d5341"];
  const bones: Bone[] = [
    { from: [-0.13, 0.19, 0], to: [0.05, 0.2, 0], radius: [0.17, 0.18], color: "#5c4735", blend: 0.05, flattenZ: 0.95 },
    { from: [0.08, 0.17, 0], to: [0.2, 0.15, 0], radius: [0.14, 0.092], color: "#8a6d50", endColor: face, blend: 0.05 },
    { from: [0.2, 0.15, 0], to: [0.345, 0.115, 0], radius: [0.076, 0.022], color: face, endColor: "#8f6f52", blend: 0.04 },
    ...mirrored([
      { from: [0.17, 0.225, 0.07], to: [0.165, 0.24, 0.085], radius: [0.026, 0.026], color: "#7d5f47", blend: 0.01, flattenX: 1.8 },
      { from: [0.12, 0.09, 0.09], to: [0.14, 0.03, 0.1], radius: [0.035, 0.024], color: face, endColor: foot, blend: 0.02 },
      { from: [0.13, 0.02, 0.1], to: [0.19, 0.018, 0.105], radius: [0.02, 0.017], color: foot, blend: 0.01 },
      { from: [-0.14, 0.08, 0.1], to: [-0.13, 0.03, 0.11], radius: [0.045, 0.026], color: face, endColor: foot, blend: 0.02 },
      { from: [-0.14, 0.02, 0.11], to: [-0.07, 0.018, 0.115], radius: [0.022, 0.018], color: foot, blend: 0.01 }
    ])
  ];
  const body = sculpt(bones, 0.0098, (color, [x, y, z], [, ny]) => {
    color.lerp(tint("#e0c9a4"), smoothstep(0.2, 0.8, -ny) * (x < 0.2 ? 0.7 : 0.2));
    if (x > 0.2) {
      color.lerp(tint("#4f3929"), smoothstep(0.04, 0.02, Math.hypot(x - 0.248, y - 0.165)) * (Math.abs(z) > 0.02 ? 0.6 : 0));
    }
  });
  // Spines cover everything above the hairy skirt and behind the forehead.
  const spines = ([x, y]: Point) => (y > 0.12 + Math.max(0, x) * 0.55 && x < 0.155 ? 0.095 : 0);
  const [eyeX, eyeY, eyeZ] = skinFromSide(bones, 0.248, 0.165);
  const near = detail === "near";
  const model = finish([
    ...(near ? [body, fur(body, 6000, ([x, y]) => (y < 0.05 || spines([x, y, 0]) > 0 ? 0 : x > 0.2 ? 0.01 : 0.03))] : [await simplified(body, 0.14)]),
    fur(body, near ? 5200 : 1300, spines, { lift: 0.95, width: near ? 0.0042 : 0.0085, tip: 3.4 }),
    ...eyes([eyeX, eyeY, eyeZ - 0.004], 0.0135, detail),
    bead([0.366, 0.118, 0], [0.018, 0.017, 0.019], "#17110f", detail)
  ]);
  return model.scale(1.62, 1.62, 1.62);
}

const rigged = (animal: Beast) => (detail: Detail) => beast(animal, detail);

export const beastBuilders = {
  wolf: rigged(wolf),
  "red-fox": rigged(redFox),
  lynx: rigged(lynx),
  "brown-bear": rigged(brownBear),
  "european-badger": rigged(badger),
  raccoon: rigged(raccoon),
  "beech-marten": rigged(beechMarten),
  "wild-boar": rigged(wildBoar),
  squeaker: rigged(squeaker),
  "roe-deer": rigged(roeDeer),
  "red-deer": rigged(redDeer),
  "european-fat-dormouse": rigged(dormouse),
  "red-squirrel": rigged(redSquirrel),
  mole,
  molehill,
  hedgehog
};
