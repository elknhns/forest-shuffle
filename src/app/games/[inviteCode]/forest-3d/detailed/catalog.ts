import type { SpeciesId } from "../../../../../game/engine/cards";

/** Near is for close-ups; far has a fraction of the triangles and is what a whole forest uses. */
export type Detail = "near" | "far";

/** The baked model files of each species that has them. Several names are poses of the same animal. */
export const detailedModels = {
  linden: ["linden"],
  oak: ["oak"],
  "silver-fir": ["silver-fir"],
  birch: ["birch"],
  beech: ["beech"],
  sycamore: ["sycamore"],
  "douglas-fir": ["douglas-fir"],
  "horse-chestnut": ["horse-chestnut"],
  "european-hare": ["hare-sitting", "hare-alert", "hare-grazing"],
  "fallow-deer": ["fallow-deer"],
  wolf: ["wolf"],
  "red-fox": ["red-fox"],
  lynx: ["lynx"],
  "brown-bear": ["brown-bear"],
  "european-badger": ["european-badger"],
  raccoon: ["raccoon"],
  "beech-marten": ["beech-marten"],
  "wild-boar": ["wild-boar"],
  squeaker: ["squeaker"],
  "roe-deer": ["roe-deer"],
  "red-deer": ["red-deer"],
  "european-fat-dormouse": ["european-fat-dormouse"],
  "red-squirrel": ["red-squirrel"],
  mole: ["mole"],
  hedgehog: ["hedgehog"],
  "great-spotted-woodpecker": ["great-spotted-woodpecker"],
  chaffinch: ["chaffinch"],
  bullfinch: ["bullfinch"],
  "tawny-owl": ["tawny-owl"],
  "eurasian-jay": ["eurasian-jay"],
  goshawk: ["goshawk"],
  "greater-horseshoe-bat": ["greater-horseshoe-bat"],
  "brown-long-eared-bat": ["brown-long-eared-bat"],
  "barbastelle-bat": ["barbastelle-bat"],
  "bechsteins-bat": ["bechsteins-bat"],
  "large-tortoiseshell": ["large-tortoiseshell"],
  "camberwell-beauty": ["camberwell-beauty"],
  "purple-emperor": ["purple-emperor"],
  "silver-washed-fritillary": ["silver-washed-fritillary"],
  "peacock-butterfly": ["peacock-butterfly"],
  gnat: ["gnat"],
  "violet-carpenter-bee": ["violet-carpenter-bee"],
  "wood-ant": ["wood-ant"],
  "stag-beetle": ["stag-beetle"],
  fireflies: ["fireflies"],
  "common-toad": ["common-toad"],
  "tree-frog": ["tree-frog"],
  "fire-salamander": ["fire-salamander"],
  "pond-turtle": ["pond-turtle"],
  "penny-bun": ["penny-bun"],
  "parasol-mushroom": ["parasol-mushroom"],
  chanterelle: ["chanterelle"],
  "fly-agaric": ["fly-agaric"],
  blackberries: ["blackberries"],
  "wild-strawberries": ["wild-strawberries"],
  "tree-ferns": ["tree-ferns"],
  moss: ["moss"]
} as const satisfies Record<SpeciesId, readonly string[]>;

/** Birds have a second model with spread wings, for while they are in the air. */
const birds = ["great-spotted-woodpecker", "chaffinch", "bullfinch", "tawny-owl", "eurasian-jay", "goshawk"] as const satisfies SpeciesId[];
type FlyingBird = `${(typeof birds)[number]}-flying`;

/** Models that do not belong to one species. */
export const otherModels = ["cave", "sapling", "ant", ...birds.map((bird) => `${bird}-flying` as const)] as const satisfies string[];

export type ModelName = (typeof detailedModels)[keyof typeof detailedModels][number] | "cave" | "sapling" | "ant" | FlyingBird;

export const flyingModelFor = (species: SpeciesId): ModelName | null => birds.find((bird) => bird === species) ? (`${species}-flying` as FlyingBird) : null;

export const modelUrl = (name: ModelName, detail: Detail): string => `/models/${name}-${detail}.bin`;

/** Picks a model for one card. The same card always gets the same pose. */
export function modelFor(species: SpeciesId, cardKey: string): ModelName | null {
  const names: readonly ModelName[] | undefined = (detailedModels as Partial<Record<SpeciesId, readonly ModelName[]>>)[species];
  if (!names) {
    return null;
  }
  const sum = [...cardKey].reduce((total, character) => (total * 31 + character.charCodeAt(0)) >>> 0, 7);
  return names[sum % names.length];
}
