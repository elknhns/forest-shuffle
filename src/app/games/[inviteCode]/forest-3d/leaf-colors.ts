import type { TreeSpecies } from "../../../../game/engine/cards";

type Broadleaf = Exclude<TreeSpecies, "silver-fir" | "douglas-fir">;

/** The leaves of a tree, in its crown as well as on the ground. The models have them baked in: run `npm run models:bake` after a change. */
export const leafColors: Record<Broadleaf, { dark: string; light: string; accent: string }> = {
  linden: { dark: "#5c8428", light: "#a5c94c", accent: "#dcd873" },
  oak: { dark: "#7a5a22", light: "#c79a45", accent: "#8f9a3c" },
  beech: { dark: "#286a35", light: "#66ab56", accent: "#a4cf6c" },
  sycamore: { dark: "#8f2a22", light: "#dd6240", accent: "#eba94b" },
  "horse-chestnut": { dark: "#9a5a1c", light: "#dc9840", accent: "#a9a23f" },
  birch: { dark: "#477f2b", light: "#a3d158", accent: "#dccf4e" }
};
