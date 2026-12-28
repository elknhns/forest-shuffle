import type { BufferGeometry } from "three";

import { bird, type Bird } from "./bird";
import type { Detail } from "./catalog";
import { noise, smoothstep } from "./sculpt";
import { blend, tint } from "./surface";

const band = (value: number, low: number, high: number, soft: number) => smoothstep(low - soft, low + soft, value) * smoothstep(high + soft, high - soft, value);
/** 1 on stripes that repeat `times` over the length of a feather. */
const bars = (along: number, times: number, share = 0) => smoothstep(share, share + 0.35, Math.sin(along * times * Math.PI * 2));

const woodpecker: Bird = {
  scale: 1.22,
  rump: [-0.11, 0.27, 0.1],
  chest: [0.02, 0.42, 0.135],
  head: [0.1, 0.63, 0.098],
  color: "#efe6d6",
  headColor: "#1b1a1c",
  paint: (color, [x, y, z], [nx, ny]) => {
    // Black back, red vent, and white cheeks inside a black outline. The red nape marks a male.
    const behind = smoothstep(0.05, 0.4, -nx * 0.85 + ny * 0.45);
    if (y < 0.55) {
      color.lerp(tint("#19181b"), behind).lerp(tint("#c9281f"), smoothstep(0.3, 0.22, y) * smoothstep(0.02, -0.06, x) * (1 - behind));
    }
    const cheek = Math.hypot((x - 0.115) / 0.075, (y - 0.6) / 0.042);
    color.lerp(tint("#f4eee2"), smoothstep(1.1, 0.85, cheek) * smoothstep(0.03, 0.05, Math.abs(z)));
    color.lerp(tint("#f4eee2"), band(x, 0.165, 0.24, 0.01) * band(y, 0.6, 0.655, 0.008) * 0.9);
    color.lerp(tint("#cc2a20"), band(y, 0.61, 0.7, 0.012) * smoothstep(0.045, 0.02, x));
  },
  wing: {
    shoulder: [0.05, 0.49],
    tip: [-0.28, 0.1],
    width: 0.14,
    color: (row, index, along, across) => {
      if (row === "lesser" || row === "covert") {
        return index < 3 ? tint("#f3ede0") : tint("#1b1a1d");
      }
      return blend("#1c1b1f", "#f3ede0", bars(along, row === "primary" ? 4.5 : 3.5, 0.45) * smoothstep(0.25, 0.45, Math.abs(across)));
    }
  },
  tail: { length: 0.31, width: 0.07, drop: 0.85, color: (index, along) => (index < 0.2 || index > 0.8 ? blend("#1b1a1d", "#f0e9db", bars(along, 3, 0)) : tint("#1b1a1d")) },
  beak: { length: 0.135, depth: 0.045, hook: 0, color: "#4d4a4c", tipColor: "#2b292b" },
  legs: { color: "#6d6a64", thick: 0.0125 },
  eye: { forward: 0.42, up: 0.22, size: 0.0135, iris: "#7a2c22" }
};

const chaffinch: Bird = {
  scale: 0.98,
  rump: [-0.16, 0.27, 0.095],
  chest: [0.03, 0.34, 0.14],
  head: [0.13, 0.53, 0.094],
  color: "#cf8468",
  headColor: "#6f8798",
  paint: (color, [x, y], [nx, ny]) => {
    const above = smoothstep(0.1, 0.5, ny * 0.8 - nx * 0.6);
    if (y < 0.47) {
      color.lerp(tint("#8d5237"), above).lerp(tint("#7e8f4e"), above * smoothstep(-0.12, -0.2, x)).lerp(tint("#f3e9df"), smoothstep(-0.02, -0.15, x) * (1 - above) * 0.9);
    }
    // The pink face below a blue-grey cap.
    color.lerp(tint("#cb7a5b"), smoothstep(0.565, 0.535, y - (x - 0.1) * 0.35) * smoothstep(0.43, 0.48, y) * smoothstep(0.045, 0.08, x));
  },
  wing: {
    shoulder: [0.08, 0.42],
    tip: [-0.4, 0.21],
    width: 0.128,
    color: (row, _, along, across) => {
      if (row === "lesser") {
        return blend("#6f7d86", "#ffffff", smoothstep(0.35, 0.6, along));
      }
      if (row === "covert") {
        return blend("#26211f", "#fbf7ee", smoothstep(0.72, 0.84, along));
      }
      return blend("#2b2623", "#cdbf8a", smoothstep(0.6, 0.95, Math.abs(across)) * 0.8);
    }
  },
  tail: { length: 0.31, width: 0.062, drop: 0.32, color: (index) => (index < 0.15 || index > 0.85 ? tint("#f2ede4") : index > 0.4 && index < 0.6 ? tint("#5e6a72") : tint("#28231f")) },
  beak: { length: 0.075, depth: 0.056, hook: 0, color: "#8593a0", tipColor: "#3b444c" },
  legs: { color: "#8a6a55", thick: 0.0105 },
  eye: { forward: 0.4, up: 0.18, size: 0.013 }
};

const bullfinch: Bird = {
  scale: 1.02,
  rump: [-0.16, 0.27, 0.1],
  chest: [0.03, 0.34, 0.165],
  head: [0.12, 0.53, 0.108],
  neck: 0.95,
  color: "#d9513e",
  headColor: "#d9513e",
  paint: (color, [x, y], [nx, ny]) => {
    const above = smoothstep(0.05, 0.4, ny * 0.75 - nx * 0.7);
    if (y < 0.56) {
      color.lerp(tint("#7f8d98"), above).lerp(tint("#f6f2ea"), smoothstep(-0.13, -0.19, x));
    }
    // The black cap also covers the face around the beak.
    const cap = Math.max(smoothstep(0.55, 0.575, y + (x - 0.12) * 0.1), smoothstep(0.185, 0.205, x) * smoothstep(0.46, 0.485, y));
    color.lerp(tint("#17161a"), cap);
  },
  wing: {
    shoulder: [0.07, 0.42],
    tip: [-0.39, 0.215],
    width: 0.132,
    color: (row, _, along) => (row === "lesser" ? tint("#76848f") : row === "covert" ? blend("#1b1a1e", "#d9d8d4", smoothstep(0.62, 0.75, along)) : blend("#1b1a1f", "#2e3550", along * 0.6))
  },
  tail: { length: 0.28, width: 0.065, drop: 0.34, color: () => tint("#1a191d") },
  beak: { length: 0.062, depth: 0.076, hook: 0.01, color: "#1e1c1e" },
  legs: { color: "#6a5247", thick: 0.0105 },
  eye: { forward: 0.45, up: 0.2, size: 0.0135 }
};

const tawnyOwl: Bird = {
  scale: 1.38,
  rump: [-0.07, 0.24, 0.14],
  chest: [0.02, 0.39, 0.175],
  head: [0.05, 0.64, 0.15],
  neck: 1,
  color: "#a87f55",
  headColor: "#97704a",
  extraBones: [1, -1].map((side) => ({ from: [0.125, 0.645, 0.062 * side], to: [0.128, 0.64, 0.062 * side], radius: [0.093, 0.09] as const, color: "#c9a67c", blend: 0.02, flattenX: 1.5 })),
  paint: (color, [x, y, z], [nx, ny]) => {
    // Dark streaks that run down the breast and mottle the back.
    const streak = noise(x * 14 + 9, y * 9 + 3, z * 46 + 40);
    const front = smoothstep(-0.1, 0.5, nx);
    if (nx < 0.35 || y < 0.54) {
      color.lerp(tint("#e6d3b2"), front * smoothstep(0.55, 0.3, y) * 0.65).lerp(tint("#4a321f"), smoothstep(0.52, 0.66, streak) * 0.85);
    }
    if (nx > 0.2 && y > 0.5) {
      // Two pale face discs with fine rings, a dark rim, and light brows that meet above the beak.
      const eye = Math.hypot(y - 0.645, Math.abs(z) - 0.06);
      const disc = smoothstep(0.112, 0.1, eye);
      color.lerp(tint("#d8bd94"), disc).lerp(tint("#8a6644"), disc * smoothstep(0.2, 0.9, Math.sin(eye * 210)) * 0.3).lerp(tint("#8a6243"), disc * smoothstep(0.05, 0.02, eye) * 0.6);
      color.lerp(tint("#3a2718"), band(eye, 0.098, 0.116, 0.005) * smoothstep(0.02, 0.045, Math.abs(z)) * 0.9);
      color.lerp(tint("#f4e8d2"), smoothstep(0.024, 0.01, Math.abs(Math.abs(z) - (y - 0.6) * 0.32)) * band(y, 0.6, 0.75, 0.01) * 0.9);
    }
  },
  wing: {
    shoulder: [0.05, 0.47],
    tip: [-0.24, 0.12],
    width: 0.17,
    color: (row, index, along, across) => {
      if (row === "primary" || row === "secondary") {
        return blend("#6e4d30", "#c8a67a", bars(along, 4, 0.1) * 0.85);
      }
      const spot = row === "covert" && index < 4 ? band(along, 0.72, 0.92, 0.05) * smoothstep(0.75, 0.4, Math.abs(across)) : 0;
      return blend(index % 2 ? "#7f5c3b" : "#8f6a46", "#3e2a1a", smoothstep(0.3, 0.08, Math.abs(across)) * 0.8).lerp(tint("#f4e9d3"), spot);
    }
  },
  tail: { length: 0.24, width: 0.095, drop: 1.0, color: (_, along) => blend("#6e4d30", "#b8946a", bars(along, 4, 0.1) * 0.8) },
  beak: { length: 0.052, depth: 0.05, hook: 0.045, color: "#d6bf7c", tipColor: "#b79a55" },
  legs: { color: "#b9a27c", thick: 0.017, feathered: "#c2a57e" },
  eye: { forward: 0, up: 0, size: 0.025, at: [0.186, 0.648, 0.066] },
  plumage: [0.045, 0.01]
};

const jay: Bird = {
  scale: 1.32,
  rump: [-0.16, 0.27, 0.1],
  chest: [0.04, 0.35, 0.138],
  head: [0.15, 0.55, 0.096],
  color: "#bd8d78",
  headColor: "#bd8d78",
  paint: (color, [x, y, z], [nx, ny]) => {
    color.lerp(tint("#f6f1e8"), smoothstep(-0.13, -0.18, x)).lerp(tint("#d8b3a0"), smoothstep(0.1, 0.7, -ny) * 0.5);
    // A streaked crown, a white throat and a thick black moustache.
    const crown = smoothstep(0.59, 0.61, y) * smoothstep(0.02, 0.08, x);
    color.lerp(tint("#ece2d6"), crown * 0.8).lerp(tint("#1d1a1b"), crown * smoothstep(0.2, 0.6, Math.sin(z * 260)) * 0.9);
    color.lerp(tint("#f5efe6"), band(y, 0.45, 0.515, 0.015) * smoothstep(0.35, 0.75, nx));
    color.lerp(tint("#19171a"), smoothstep(1.1, 0.85, Math.hypot((x - 0.205 - (y - 0.5) * 0.35) / 0.04, (y - 0.5) / 0.05)) * smoothstep(0.02, 0.035, Math.abs(z)));
  },
  wing: {
    shoulder: [0.09, 0.43],
    tip: [-0.41, 0.21],
    width: 0.138,
    color: (row, index, along) => {
      if (row === "lesser") {
        return tint("#a87662");
      }
      if (row === "covert") {
        // The famous blue feathers with fine black bars.
        return index > 2 ? blend("#5aa5e0", "#16202e", bars(along, 7, 0.25)).lerp(tint("#eef5fa"), bars(along + 0.05, 7, 0.6) * 0.6) : tint("#1c1a1d");
      }
      return row === "secondary" ? blend("#f5f0e6", "#1a181b", index < 3 ? 1 : smoothstep(0.62, 0.7, along)) : blend("#2a2627", "#b9b2a8", index % 2 ? 0.35 : 0);
    }
  },
  tail: { length: 0.36, width: 0.075, drop: 0.28, color: () => tint("#1b191c") },
  beak: { length: 0.095, depth: 0.052, hook: 0.008, color: "#2a2728" },
  legs: { color: "#a67f6b", thick: 0.0125 },
  eye: { forward: 0.45, up: 0.2, size: 0.0125, iris: "#b9d3e2" }
};

const goshawk: Bird = {
  scale: 1.5,
  rump: [-0.12, 0.29, 0.115],
  chest: [0.03, 0.42, 0.155],
  head: [0.11, 0.64, 0.094],
  neck: 0.9,
  color: "#e9e6df",
  headColor: "#4b5661",
  paint: (color, [x, y, z], [nx, ny]) => {
    const above = smoothstep(0.02, 0.35, ny * 0.6 - nx * 0.8);
    if (y < 0.6) {
      // Fine grey waves across the pale front.
      const wave = smoothstep(0.1, 0.6, Math.sin(y * 200 + noise(x * 12, y * 12, z * 12 + 20) * 3));
      color.lerp(tint("#e9e6df"), 0.85).lerp(tint("#5c656d"), wave * 0.75).lerp(tint("#53606b"), above);
      color.lerp(tint("#f7f5ef"), smoothstep(0.31, 0.22, y) * (1 - above));
    }
    if (y > 0.57) {
      color.lerp(tint("#dcdad4"), smoothstep(0.615, 0.59, y) * smoothstep(0.1, 0.16, x));
      // The pale brow that makes it look stern.
      color.lerp(tint("#f3f1ea"), band(y - (0.12 - x) * 0.12, 0.673, 0.69, 0.005) * band(x, 0.05, 0.19, 0.01) * smoothstep(0.025, 0.04, Math.abs(z)));
    }
  },
  wing: {
    shoulder: [0.06, 0.5],
    tip: [-0.36, 0.13],
    width: 0.158,
    color: (row, index, along) => (row === "primary" || row === "secondary" ? blend("#56626d", "#353e47", bars(along, 3.5, 0.2) * 0.8) : blend(index % 2 ? "#596672" : "#647280", "#3d4750", smoothstep(0.8, 0.98, along) * 0.7))
  },
  tail: { length: 0.42, width: 0.085, drop: 0.72, color: (_, along) => blend("#78838c", "#2f3840", bars(along, 3.4, 0.1)).lerp(tint("#f1efe8"), smoothstep(0.94, 0.98, along)) },
  beak: { length: 0.062, depth: 0.056, hook: 0.036, color: "#d9b23c", tipColor: "#20242a" },
  legs: { color: "#dcae34", thick: 0.0165, feathered: "#d5d3cc" },
  eye: { forward: 0.42, up: 0.2, size: 0.0125, iris: "#ee8a1f" },
  plumage: [0.04, 0.0085]
};

const birds = {
  "great-spotted-woodpecker": woodpecker,
  chaffinch,
  bullfinch,
  "tawny-owl": tawnyOwl,
  "eurasian-jay": jay,
  goshawk
};
type Builder = (detail: Detail) => Promise<BufferGeometry>;

export const birdBuilders = Object.fromEntries(
  Object.entries(birds).flatMap(([name, shape]) => [
    [name, (detail: Detail) => bird(shape, detail)],
    [`${name}-flying`, (detail: Detail) => bird(shape, detail, true)]
  ])
) as Record<keyof typeof birds | `${keyof typeof birds}-flying`, Builder>;
