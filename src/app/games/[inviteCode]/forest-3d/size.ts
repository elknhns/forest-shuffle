import type { BufferGeometry } from "three";

import type { SpeciesId, TreeSpecies } from "../../../../game/engine/cards";

type Dweller = Exclude<SpeciesId, TreeSpecies>;

/**
 * How large each model is in nature, in metres along its longest side: with antlers, tail or
 * spread wings, and for groups such as mushrooms or the hill of the ants the whole group.
 */
export const naturalSize: Record<Dweller, number> = {
  "red-deer": 2.2,
  "brown-bear": 2.1,
  wolf: 1.6,
  "fallow-deer": 1.6,
  "wild-boar": 1.5,
  "roe-deer": 1.15,
  lynx: 1.1,
  "red-fox": 1.05,
  "european-badger": 0.85,
  raccoon: 0.85,
  "beech-marten": 0.7,
  squeaker: 0.55,
  "european-hare": 0.55,
  "red-squirrel": 0.3,
  "european-fat-dormouse": 0.28,
  mole: 0.17,
  hedgehog: 0.25,
  goshawk: 0.55,
  "tawny-owl": 0.38,
  "eurasian-jay": 0.34,
  "great-spotted-woodpecker": 0.23,
  bullfinch: 0.16,
  chaffinch: 0.15,
  "greater-horseshoe-bat": 0.38,
  "barbastelle-bat": 0.27,
  "bechsteins-bat": 0.27,
  "brown-long-eared-bat": 0.26,
  "purple-emperor": 0.075,
  "camberwell-beauty": 0.07,
  "silver-washed-fritillary": 0.068,
  "large-tortoiseshell": 0.062,
  "peacock-butterfly": 0.058,
  "stag-beetle": 0.07,
  "violet-carpenter-bee": 0.045,
  "wood-ant": 0.9,
  gnat: 0.022,
  fireflies: 0.4,
  "pond-turtle": 0.2,
  "fire-salamander": 0.18,
  "common-toad": 0.12,
  "tree-frog": 0.05,
  blackberries: 1,
  "tree-ferns": 1.2,
  moss: 0.4,
  "parasol-mushroom": 0.35,
  "wild-strawberries": 0.3,
  "penny-bun": 0.25,
  "fly-agaric": 0.22,
  chanterelle: 0.15
};

/**
 * The length of a dweller in the forest. At its true size an ant would be invisible below a tree,
 * so this power narrows the range; whatever is larger in nature stays larger here.
 */
export const shownSize = (metres: number): number => 1.22 * metres ** 0.6;

const longestSide = new WeakMap<BufferGeometry, number>();

/** How much to scale a model for the forest. Trees are built at the size they are shown. */
export function scaleFor(species: SpeciesId | null, geometry: BufferGeometry): number {
  if (!species || !(species in naturalSize)) {
    return 1;
  }
  let length = longestSide.get(geometry);
  if (!length) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    length = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    longestSide.set(geometry, length);
  }
  return shownSize(naturalSize[species as Dweller]) / length;
}
