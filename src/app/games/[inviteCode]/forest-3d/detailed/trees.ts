import { broadleaf, conifer, furrowed, leafShapes, lightShapes, smoothBark, type Broadleaf, type Conifer } from "./tree-kit";
import { leafColors } from "../leaf-colors";
import type { Detail } from "./catalog";

const linden: Broadleaf = {
  seed: 3,
  trunk: { points: [[0, -0.05, 0], [0.03, 1.3, 0], [-0.03, 2.8, 0.03], [0.02, 4.5, 0]], thickness: 0.21, bark: furrowed("#8d7a62", "#54432f", 1.5), grain: 1 },
  crown: { middle: 3.95, width: 1.12, height: 1.35, clumps: 20, clumpSize: 0.78 },
  leaves: { shape: leafShapes.heart, afar: lightShapes.heart, size: 0.19, count: 5200, ...leafColors.linden, accentShare: 0.16 }
};

const oak: Broadleaf = {
  seed: 11,
  trunk: { points: [[0, -0.05, 0], [-0.07, 1.1, 0.03], [0.08, 2.2, -0.04], [-0.02, 3.9, 0]], thickness: 0.33, bark: furrowed("#7d654c", "#35271b", 1.15, 0.55), grain: 1 },
  crown: { middle: 3.6, width: 1.65, height: 0.95, clumps: 21, clumpSize: 0.8 },
  leaves: { shape: leafShapes.oak, afar: lightShapes.oak, size: 0.25, count: 4900, ...leafColors.oak, accentShare: 0.24 }
};

const beech: Broadleaf = {
  seed: 23,
  trunk: { points: [[0, -0.05, 0], [0.03, 1.5, 0.02], [-0.02, 3, 0], [0.02, 4.8, 0]], thickness: 0.25, bark: smoothBark("#b3b3a8", "#7f8179"), grain: 0.5 },
  crown: { middle: 4.1, width: 1.3, height: 1.5, clumps: 24, clumpSize: 0.74 },
  leaves: { shape: leafShapes.oval, afar: lightShapes.oval, size: 0.18, count: 6300, ...leafColors.beech, accentShare: 0.12 }
};

const sycamore: Broadleaf = {
  seed: 37,
  trunk: { points: [[0, -0.05, 0], [-0.03, 1.3, 0], [0.04, 2.7, 0.02], [0, 4.4, 0]], thickness: 0.25, bark: furrowed("#94816c", "#64513f", 0.85, 0.2), grain: 1 },
  crown: { middle: 3.85, width: 1.3, height: 1.25, clumps: 20, clumpSize: 0.8 },
  leaves: { shape: leafShapes.maple, afar: lightShapes.maple, size: 0.22, count: 4600, ...leafColors.sycamore, accentShare: 0.18 }
};

const horseChestnut: Broadleaf = {
  seed: 41,
  trunk: { points: [[0, -0.05, 0], [0.04, 1.2, 0], [-0.05, 2.4, 0.03], [0, 4.1, 0]], thickness: 0.28, bark: furrowed("#7b6450", "#43332a", 1.0), grain: 1 },
  crown: { middle: 3.75, width: 1.5, height: 1.15, clumps: 20, clumpSize: 0.82 },
  leaves: { shape: leafShapes.fingers, afar: lightShapes.maple, size: 0.25, count: 4300, ...leafColors["horse-chestnut"], accentShare: 0.2 },
  candles: 17
};

const silverFir: Conifer = {
  seed: 5,
  height: 6,
  thickness: 0.2,
  bark: smoothBark("#a9a59a", "#77746b"),
  grain: 0.7,
  crown: { base: 2.55, width: 1.45, levels: 17, droop: 0.12 },
  needles: { dark: "#2f5f58", light: "#6fa39a", tip: "#a9cfc4" },
  cones: { color: "#7c6a4e", count: 12, upright: true }
};

const douglasFir: Conifer = {
  seed: 8,
  height: 6.6,
  thickness: 0.25,
  bark: furrowed("#8a563d", "#40261c", 1.25, 0.25),
  grain: 1,
  crown: { base: 2.85, width: 1.4, levels: 18, droop: 0.42 },
  needles: { dark: "#173f3a", light: "#38705f", tip: "#5f9676" },
  cones: { color: "#a06a3c", count: 16, upright: false }
};

export const treeBuilders = {
  linden: (detail: Detail) => broadleaf(linden, detail),
  oak: (detail: Detail) => broadleaf(oak, detail),
  beech: (detail: Detail) => broadleaf(beech, detail),
  sycamore: (detail: Detail) => broadleaf(sycamore, detail),
  "horse-chestnut": (detail: Detail) => broadleaf(horseChestnut, detail),
  "silver-fir": (detail: Detail) => conifer(silverFir, detail),
  "douglas-fir": (detail: Detail) => conifer(douglasFir, detail)
};
