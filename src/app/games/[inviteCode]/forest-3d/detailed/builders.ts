import type { BufferGeometry } from "three";

import { amphibianBuilders } from "./amphibians";
import { batBuilders } from "./bats";
import { beastBuilders } from "./beasts";
import { birdBuilders } from "./birds";
import { birch } from "./birch";
import type { Detail, ModelName } from "./catalog";
import { fallowDeer } from "./fallow-deer";
import { hare } from "./hare";
import { insectBuilders } from "./insects";
import { treeBuilders } from "./trees";
import { undergrowthBuilders } from "./undergrowth";

/** Animals are larger than life next to the trees, so they stay recognisable from afar. */
const scaled = async (geometry: Promise<BufferGeometry>, scale: number) => (await geometry).scale(scale, scale, scale);

/** The recipes behind the files in public/models. After changing one, run `npm run models:bake`. */
export const modelBuilders: Record<ModelName, (detail: Detail) => BufferGeometry | Promise<BufferGeometry>> = {
  ...treeBuilders,
  ...beastBuilders,
  ...birdBuilders,
  ...batBuilders,
  ...insectBuilders,
  ...amphibianBuilders,
  ...undergrowthBuilders,
  birch,
  "hare-sitting": (detail) => scaled(hare("sitting", detail), 1.3),
  "hare-alert": (detail) => scaled(hare("alert", detail), 1.3),
  "hare-grazing": (detail) => scaled(hare("grazing", detail), 1.3),
  "fallow-deer": (detail) => scaled(fallowDeer(detail), 0.85)
};
