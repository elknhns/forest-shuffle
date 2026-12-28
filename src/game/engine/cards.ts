/**
 * Base-game card data, transcribed from the card sheets in public/assets/cards/base.
 * The order of the split-card lists is the order of the sliced images, so a card's
 * position in its list is also its artwork number.
 */

export const treeSpecies = [
  "linden",
  "oak",
  "silver-fir",
  "birch",
  "beech",
  "sycamore",
  "douglas-fir",
  "horse-chestnut"
] as const;
export type TreeSpecies = (typeof treeSpecies)[number];

export const sides = ["top", "bottom", "left", "right"] as const;
export type Side = (typeof sides)[number];

export type Tag =
  | "tree"
  | "paw"
  | "bat"
  | "bird"
  | "insect"
  | "butterfly"
  | "cloven"
  | "deer"
  | "plant"
  | "mushroom"
  | "amphibian";

export type Ability =
  | { type: "draw"; count: number }
  | { type: "draw-per"; per: "deer" | "european-hare" }
  | { type: "extra-turn" }
  | { type: "free-play"; tag: Tag; any: boolean }
  | { type: "bear" }
  | { type: "raccoon" }
  | { type: "mole" };

export type SpeciesDefinition = {
  name: string;
  cost: number;
  /** Copies in the base game, as printed on the card. */
  copies: number;
  tags: Tag[];
  effect?: Ability[];
  /** Only used when every payment card shows the played card's tree symbol. */
  bonus?: Ability[];
  text: string;
};

const draw = (count: number): Ability => ({ type: "draw", count });
const freePlay = (tag: Tag, any = false): Ability => ({ type: "free-play", tag, any });
const extraTurn: Ability = { type: "extra-turn" };

const batText = "5 points if you have at least 3 different bats.";
const butterflyText = "Sets of different butterflies: 0 / 3 / 6 / 12 / 20 points.";

export const species = {
  linden: { name: "Linden", cost: 1, copies: 9, tags: ["tree"], text: "1 point, or 3 if no other forest has more Lindens." },
  oak: { name: "Oak", cost: 2, copies: 7, tags: ["tree"], bonus: [extraTurn], text: "10 points if all 8 tree species are in your forest. Bonus: take another turn." },
  "silver-fir": { name: "Silver Fir", cost: 2, copies: 6, tags: ["tree"], bonus: [freePlay("paw")], text: "2 points per card attached to it. Bonus: play a pawed animal for free." },
  birch: { name: "Birch", cost: 0, copies: 10, tags: ["tree"], effect: [draw(1)], text: "1 point. Draw 1 card." },
  beech: { name: "Beech", cost: 1, copies: 10, tags: ["tree"], effect: [draw(1)], text: "5 points if you have at least 4 Beeches. Draw 1 card." },
  sycamore: { name: "Sycamore", cost: 2, copies: 6, tags: ["tree"], text: "1 point per tree in your forest." },
  "douglas-fir": { name: "Douglas Fir", cost: 2, copies: 7, tags: ["tree"], bonus: [extraTurn], text: "5 points. Bonus: take another turn." },
  "horse-chestnut": { name: "Horse Chestnut", cost: 1, copies: 11, tags: ["tree"], text: "Set: 1 / 4 / 9 / 16 / 25 / 36 / 49 points." },

  "european-hare": { name: "European Hare", cost: 0, copies: 11, tags: ["paw"], text: "1 point per European Hare. Any number may share this spot." },
  "european-badger": { name: "European Badger", cost: 1, copies: 4, tags: ["paw"], bonus: [freePlay("paw")], text: "2 points. Bonus: play a pawed animal for free." },
  "greater-horseshoe-bat": { name: "Greater Horseshoe Bat", cost: 1, copies: 3, tags: ["bat"], text: batText },
  "red-fox": { name: "Red Fox", cost: 2, copies: 5, tags: ["paw"], effect: [{ type: "draw-per", per: "european-hare" }], text: "2 points per European Hare. Draw 1 card per European Hare." },
  raccoon: { name: "Raccoon", cost: 1, copies: 4, tags: ["paw"], effect: [{ type: "raccoon" }], text: "Put any number of hand cards in your cave, then draw as many." },
  "wild-boar": { name: "Wild Boar", cost: 2, copies: 5, tags: ["cloven"], text: "10 points if you have at least 1 Squeaker." },
  "brown-long-eared-bat": { name: "Brown Long-Eared Bat", cost: 1, copies: 3, tags: ["bat"], text: batText },
  "roe-deer": { name: "Roe Deer", cost: 2, copies: 5, tags: ["cloven", "deer"], bonus: [draw(1)], text: "3 points per card with the same tree symbol. Bonus: draw 1 card." },
  "barbastelle-bat": { name: "Barbastelle Bat", cost: 1, copies: 3, tags: ["bat"], text: batText },
  "brown-bear": { name: "Brown Bear", cost: 3, copies: 3, tags: ["paw"], effect: [{ type: "bear" }], bonus: [draw(1), extraTurn], text: "Put all clearing cards in your cave. Bonus: draw 1 card and take another turn." },
  "beech-marten": { name: "Beech Marten", cost: 1, copies: 5, tags: ["paw"], effect: [draw(1)], text: "5 points per fully occupied tree. Draw 1 card." },
  "red-deer": { name: "Red Deer", cost: 2, copies: 5, tags: ["cloven", "deer"], bonus: [freePlay("deer")], text: "1 point per tree and per plant. Bonus: play a deer for free." },
  lynx: { name: "Lynx", cost: 1, copies: 6, tags: ["paw"], text: "10 points if you have at least 1 Roe Deer." },
  gnat: { name: "Gnat", cost: 0, copies: 3, tags: ["insect"], effect: [freePlay("bat", true)], text: "1 point per bat. Play any number of bats for free." },
  "violet-carpenter-bee": { name: "Violet Carpenter Bee", cost: 1, copies: 4, tags: ["insect"], text: "The tree it occupies counts as one more tree of its type." },
  "fallow-deer": { name: "Fallow Deer", cost: 2, copies: 4, tags: ["cloven", "deer"], bonus: [draw(2)], text: "3 points per cloven-hoofed animal. Bonus: draw 2 cards." },
  "european-fat-dormouse": { name: "European Fat Dormouse", cost: 1, copies: 4, tags: ["paw"], text: "15 points if a bat occupies the same tree." },
  wolf: { name: "Wolf", cost: 3, copies: 4, tags: ["paw"], effect: [{ type: "draw-per", per: "deer" }], bonus: [extraTurn], text: "5 points per deer. Draw 1 card per deer. Bonus: take another turn." },
  "bechsteins-bat": { name: "Bechstein's Bat", cost: 1, copies: 3, tags: ["bat"], text: batText },
  squeaker: { name: "Squeaker", cost: 0, copies: 4, tags: ["cloven"], text: "1 point." },

  "great-spotted-woodpecker": { name: "Great Spotted Woodpecker", cost: 1, copies: 4, tags: ["bird"], effect: [draw(1)], text: "10 points if no other forest has more trees. Draw 1 card." },
  chaffinch: { name: "Chaffinch", cost: 1, copies: 4, tags: ["bird"], text: "5 points if on a Beech." },
  "large-tortoiseshell": { name: "Large Tortoiseshell", cost: 0, copies: 4, tags: ["insect", "butterfly"], text: butterflyText },
  "camberwell-beauty": { name: "Camberwell Beauty", cost: 0, copies: 4, tags: ["insect", "butterfly"], text: butterflyText },
  "purple-emperor": { name: "Purple Emperor", cost: 0, copies: 4, tags: ["insect", "butterfly"], text: butterflyText },
  "silver-washed-fritillary": { name: "Silver-Washed Fritillary", cost: 0, copies: 4, tags: ["insect", "butterfly"], text: butterflyText },
  "peacock-butterfly": { name: "Peacock Butterfly", cost: 0, copies: 4, tags: ["insect", "butterfly"], text: butterflyText },
  "red-squirrel": { name: "Red Squirrel", cost: 0, copies: 4, tags: ["paw"], text: "5 points if on an Oak." },
  bullfinch: { name: "Bullfinch", cost: 1, copies: 4, tags: ["bird"], text: "2 points per insect." },
  "tawny-owl": { name: "Tawny Owl", cost: 2, copies: 4, tags: ["bird"], effect: [draw(1)], bonus: [draw(2)], text: "5 points. Draw 1 card. Bonus: draw 2 cards." },
  "eurasian-jay": { name: "Eurasian Jay", cost: 1, copies: 4, tags: ["bird"], effect: [extraTurn], text: "3 points. Take another turn." },
  goshawk: { name: "Goshawk", cost: 2, copies: 4, tags: ["bird"], text: "3 points per bird." },

  "penny-bun": { name: "Penny Bun", cost: 2, copies: 2, tags: ["mushroom"], text: "From your next turn: draw 1 card whenever you play a card atop a tree." },
  "parasol-mushroom": { name: "Parasol Mushroom", cost: 2, copies: 2, tags: ["mushroom"], text: "From your next turn: draw 1 card whenever you play a card below a tree." },
  chanterelle: { name: "Chanterelle", cost: 2, copies: 2, tags: ["mushroom"], text: "From your next turn: draw 1 card whenever you play a tree or sapling." },
  "fly-agaric": { name: "Fly Agaric", cost: 2, copies: 2, tags: ["mushroom"], text: "From your next turn: draw 1 card whenever you play a pawed animal." },
  mole: { name: "Mole", cost: 2, copies: 2, tags: ["paw"], effect: [{ type: "mole" }], text: "Immediately play any number of cards by paying their cost." },
  blackberries: { name: "Blackberries", cost: 0, copies: 3, tags: ["plant"], text: "2 points per plant." },
  "wild-strawberries": { name: "Wild Strawberries", cost: 0, copies: 3, tags: ["plant"], text: "10 points if all 8 tree species are in your forest." },
  "tree-ferns": { name: "Tree Ferns", cost: 1, copies: 3, tags: ["plant"], effect: [draw(1)], text: "6 points per amphibian. Draw 1 card." },
  "common-toad": { name: "Common Toad", cost: 0, copies: 6, tags: ["amphibian"], text: "5 points if 2 Common Toads share this spot. Up to 2 may share it." },
  "tree-frog": { name: "Tree Frog", cost: 0, copies: 3, tags: ["amphibian"], text: "5 points per Gnat." },
  "fire-salamander": { name: "Fire Salamander", cost: 1, copies: 3, tags: ["amphibian"], bonus: [freePlay("paw")], text: "Set: 5 / 15 / 25 points. Bonus: play a pawed animal for free." },
  hedgehog: { name: "Hedgehog", cost: 1, copies: 3, tags: ["paw"], bonus: [draw(1)], text: "2 points per butterfly. Bonus: draw 1 card." },
  fireflies: { name: "Fireflies", cost: 0, copies: 4, tags: ["insect"], text: "Set: 0 / 10 / 15 / 20 points." },
  moss: { name: "Moss", cost: 0, copies: 3, tags: ["plant"], text: "10 points if you have at least 10 trees." },
  "wood-ant": { name: "Wood Ant", cost: 1, copies: 3, tags: ["insect"], text: "2 points per card below a tree." },
  "stag-beetle": { name: "Stag Beetle", cost: 2, copies: 2, tags: ["insect"], bonus: [freePlay("bird")], text: "1 point per pawed animal. Bonus: play a bird for free." },
  "pond-turtle": { name: "Pond Turtle", cost: 2, copies: 2, tags: ["amphibian"], effect: [draw(1)], text: "5 points. Draw 1 card." }
} as const satisfies Record<string, SpeciesDefinition>;

export type SpeciesId = keyof typeof species;

export type CardFace = { species: SpeciesId; symbol: TreeSpecies; image: string };
export type Card =
  | { id: string; kind: "tree"; face: CardFace & { species: TreeSpecies } }
  | { id: string; kind: "split"; axis: "vertical" | "horizontal"; faces: Partial<Record<Side, CardFace>> }
  | { id: string; kind: "winter" };

type Half = readonly [SpeciesId, TreeSpecies];

// Left half, right half.
const leftRightCards: ReadonlyArray<readonly [Half, Half]> = [
  [["european-hare", "linden"], ["european-badger", "douglas-fir"]],
  [["european-hare", "oak"], ["greater-horseshoe-bat", "linden"]],
  [["european-hare", "silver-fir"], ["red-fox", "oak"]],
  [["raccoon", "douglas-fir"], ["european-hare", "sycamore"]],
  [["wild-boar", "sycamore"], ["european-hare", "silver-fir"]],
  [["brown-long-eared-bat", "sycamore"], ["european-hare", "linden"]],
  [["raccoon", "silver-fir"], ["roe-deer", "beech"]],
  [["brown-long-eared-bat", "sycamore"], ["european-badger", "douglas-fir"]],
  [["barbastelle-bat", "horse-chestnut"], ["wild-boar", "oak"]],
  [["brown-bear", "linden"], ["raccoon", "silver-fir"]],
  [["beech-marten", "sycamore"], ["brown-bear", "horse-chestnut"]],
  [["red-deer", "linden"], ["brown-bear", "beech"]],
  [["barbastelle-bat", "silver-fir"], ["beech-marten", "horse-chestnut"]],
  [["lynx", "douglas-fir"], ["european-hare", "birch"]],
  [["wild-boar", "birch"], ["beech-marten", "oak"]],
  [["european-badger", "horse-chestnut"], ["gnat", "oak"]],
  [["red-fox", "linden"], ["violet-carpenter-bee", "douglas-fir"]],
  [["wild-boar", "sycamore"], ["roe-deer", "horse-chestnut"]],
  [["fallow-deer", "linden"], ["wild-boar", "douglas-fir"]],
  [["fallow-deer", "linden"], ["roe-deer", "birch"]],
  [["red-deer", "silver-fir"], ["fallow-deer", "sycamore"]],
  [["violet-carpenter-bee", "douglas-fir"], ["lynx", "beech"]],
  [["european-fat-dormouse", "beech"], ["barbastelle-bat", "oak"]],
  [["greater-horseshoe-bat", "beech"], ["european-fat-dormouse", "douglas-fir"]],
  [["red-fox", "linden"], ["wolf", "silver-fir"]],
  [["european-fat-dormouse", "silver-fir"], ["brown-long-eared-bat", "beech"]],
  [["bechsteins-bat", "beech"], ["european-fat-dormouse", "oak"]],
  [["gnat", "birch"], ["violet-carpenter-bee", "douglas-fir"]],
  [["wolf", "douglas-fir"], ["gnat", "horse-chestnut"]],
  [["roe-deer", "linden"], ["squeaker", "sycamore"]],
  [["bechsteins-bat", "oak"], ["wolf", "silver-fir"]],
  [["roe-deer", "silver-fir"], ["lynx", "linden"]],
  [["beech-marten", "beech"], ["bechsteins-bat", "birch"]],
  [["european-hare", "beech"], ["red-deer", "horse-chestnut"]],
  [["wolf", "sycamore"], ["greater-horseshoe-bat", "linden"]],
  [["squeaker", "horse-chestnut"], ["red-deer", "oak"]],
  [["red-fox", "beech"], ["squeaker", "oak"]],
  [["lynx", "douglas-fir"], ["raccoon", "birch"]],
  [["squeaker", "oak"], ["lynx", "silver-fir"]],
  [["european-hare", "birch"], ["beech-marten", "horse-chestnut"]],
  [["lynx", "horse-chestnut"], ["red-fox", "douglas-fir"]],
  [["european-hare", "birch"], ["red-deer", "horse-chestnut"]],
  [["violet-carpenter-bee", "silver-fir"], ["european-hare", "sycamore"]],
  [["european-badger", "horse-chestnut"], ["fallow-deer", "birch"]]
];

// Top half, bottom half.
const topBottomCards: ReadonlyArray<readonly [Half, Half]> = [
  [["great-spotted-woodpecker", "linden"], ["penny-bun", "douglas-fir"]],
  [["chaffinch", "sycamore"], ["parasol-mushroom", "silver-fir"]],
  [["large-tortoiseshell", "beech"], ["mole", "sycamore"]],
  [["camberwell-beauty", "horse-chestnut"], ["chanterelle", "birch"]],
  [["purple-emperor", "linden"], ["fly-agaric", "oak"]],
  [["silver-washed-fritillary", "oak"], ["blackberries", "beech"]],
  [["red-squirrel", "oak"], ["wild-strawberries", "birch"]],
  [["bullfinch", "silver-fir"], ["tree-ferns", "linden"]],
  [["tawny-owl", "sycamore"], ["common-toad", "douglas-fir"]],
  [["eurasian-jay", "horse-chestnut"], ["tree-ferns", "silver-fir"]],
  [["goshawk", "oak"], ["common-toad", "sycamore"]],
  [["bullfinch", "douglas-fir"], ["parasol-mushroom", "horse-chestnut"]],
  [["camberwell-beauty", "birch"], ["tree-frog", "oak"]],
  [["peacock-butterfly", "linden"], ["common-toad", "beech"]],
  [["purple-emperor", "birch"], ["tree-frog", "oak"]],
  [["red-squirrel", "beech"], ["fire-salamander", "linden"]],
  [["tawny-owl", "birch"], ["penny-bun", "douglas-fir"]],
  [["eurasian-jay", "sycamore"], ["fly-agaric", "silver-fir"]],
  [["great-spotted-woodpecker", "douglas-fir"], ["wild-strawberries", "sycamore"]],
  [["goshawk", "silver-fir"], ["hedgehog", "horse-chestnut"]],
  [["large-tortoiseshell", "sycamore"], ["mole", "oak"]],
  [["peacock-butterfly", "horse-chestnut"], ["fireflies", "beech"]],
  [["peacock-butterfly", "oak"], ["chanterelle", "silver-fir"]],
  [["silver-washed-fritillary", "beech"], ["moss", "linden"]],
  [["eurasian-jay", "birch"], ["fireflies", "douglas-fir"]],
  [["chaffinch", "beech"], ["common-toad", "silver-fir"]],
  [["red-squirrel", "horse-chestnut"], ["fireflies", "sycamore"]],
  [["red-squirrel", "douglas-fir"], ["common-toad", "horse-chestnut"]],
  [["peacock-butterfly", "silver-fir"], ["hedgehog", "oak"]],
  [["bullfinch", "douglas-fir"], ["hedgehog", "beech"]],
  [["large-tortoiseshell", "silver-fir"], ["blackberries", "birch"]],
  [["camberwell-beauty", "sycamore"], ["fireflies", "linden"]],
  [["purple-emperor", "horse-chestnut"], ["moss", "douglas-fir"]],
  [["silver-washed-fritillary", "oak"], ["blackberries", "silver-fir"]],
  [["tawny-owl", "beech"], ["wild-strawberries", "sycamore"]],
  [["eurasian-jay", "birch"], ["tree-ferns", "horse-chestnut"]],
  [["great-spotted-woodpecker", "linden"], ["common-toad", "oak"]],
  [["goshawk", "silver-fir"], ["wood-ant", "beech"]],
  [["chaffinch", "sycamore"], ["stag-beetle", "birch"]],
  [["bullfinch", "douglas-fir"], ["tree-frog", "linden"]],
  [["large-tortoiseshell", "silver-fir"], ["fire-salamander", "douglas-fir"]],
  [["camberwell-beauty", "sycamore"], ["pond-turtle", "birch"]],
  [["purple-emperor", "horse-chestnut"], ["pond-turtle", "sycamore"]],
  [["silver-washed-fritillary", "oak"], ["fire-salamander", "horse-chestnut"]],
  [["tawny-owl", "beech"], ["stag-beetle", "sycamore"]],
  [["chaffinch", "birch"], ["wood-ant", "beech"]],
  [["great-spotted-woodpecker", "linden"], ["wood-ant", "birch"]],
  [["goshawk", "douglas-fir"], ["moss", "linden"]]
];

const imageRoot = "/assets/cards/cut";
const imageNumber = (value: number) => String(value).padStart(3, "0");
const face = ([speciesId, symbol]: Half, image: string): CardFace => ({ species: speciesId, symbol, image });

export const saplingImage = `${imageRoot}/base-special/001.jpg`;

/** The 158 playable cards; winter cards are added while building the deck. */
export const baseCards: readonly Card[] = [
  ...treeSpecies.flatMap((speciesId, index) =>
    Array.from({ length: species[speciesId].copies }, (_, copy): Card => ({
      id: `${speciesId}-${copy + 1}`,
      kind: "tree",
      face: { species: speciesId, symbol: speciesId, image: `${imageRoot}/base-trees/${imageNumber(index + 1)}.jpg` }
    }))
  ),
  ...leftRightCards.map(([left, right], index): Card => ({
    id: `lr-${index + 1}`,
    kind: "split",
    axis: "horizontal",
    faces: {
      left: face(left, `${imageRoot}/base-portrait/${imageNumber(index * 2 + 1)}.jpg`),
      right: face(right, `${imageRoot}/base-portrait/${imageNumber(index * 2 + 2)}.jpg`)
    }
  })),
  ...topBottomCards.map(([top, bottom], index): Card => {
    // The sheet has seven cards per row, with all top halves above all bottom halves.
    const topImage = Math.floor(index / 7) * 14 + (index % 7) + 1;
    return {
      id: `tb-${index + 1}`,
      kind: "split",
      axis: "vertical",
      faces: {
        top: face(top, `${imageRoot}/base-landscape/${imageNumber(topImage)}.jpg`),
        bottom: face(bottom, `${imageRoot}/base-landscape/${imageNumber(topImage + 7)}.jpg`)
      }
    };
  })
];

/** All three winter cards look the same; it follows the trees on their sheet. */
export const winterImage = `${imageRoot}/base-trees/009.jpg`;

export const winterCardIds = ["winter-1", "winter-2", "winter-3"] as const;

const cardsById = new Map<string, Card>([
  ...baseCards.map((card) => [card.id, card] as const),
  ...winterCardIds.map((id) => [id, { id, kind: "winter" } as const] as const)
]);

export function getCard(id: string): Card {
  const card = cardsById.get(id);
  if (!card) {
    throw new Error(`Unknown card: ${id}`);
  }
  return card;
}

export function getSpecies(id: SpeciesId): SpeciesDefinition {
  return species[id];
}

export function cardFace(card: Card, as: "tree" | Side): CardFace | undefined {
  if (card.kind === "tree") {
    return as === "tree" ? card.face : undefined;
  }
  return card.kind === "split" && as !== "tree" ? card.faces[as] : undefined;
}

export function cardSymbols(id: string): TreeSpecies[] {
  const card = getCard(id);
  if (card.kind === "winter") {
    return [];
  }
  return card.kind === "tree" ? [card.face.symbol] : Object.values(card.faces).map((half) => half.symbol);
}

/** Every payment card must show the played card's tree symbol; either half of a split card counts. */
export function earnsBonus(symbol: TreeSpecies, payment: string[]): boolean {
  return payment.length > 0 && payment.every((id) => cardSymbols(id).includes(symbol));
}
