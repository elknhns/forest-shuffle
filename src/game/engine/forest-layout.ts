import { cardFace, getCard, sides, type CardFace, type Side, type SpeciesId } from "./cards";
import type { TreeView } from "./view";

export type Position = readonly [x: number, y: number, z: number];
export type PlacedDweller = { key: string; face: CardFace; position: Position; rotation: number };
export type PlacedTree = {
  id: string;
  /** Null for a sapling, whose card stays hidden. */
  face: CardFace | null;
  position: Position;
  dwellers: PlacedDweller[];
};

/** Distance between neighbouring trees; the dwellers of a tree stand within half of it. */
export const TREE_SPACING = 5.5;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const BRANCH_HEIGHT = 2;
const FLYING_HEIGHT = 1.4;
const ROW_SIZE = 4;
const ROW_ARC = Math.PI * 0.7;
const sideAngles: Record<Side, number> = { top: Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 };
/** Species that hover beside a tree, so their models do not touch the ground. */
export const flying: ReadonlySet<SpeciesId> = new Set([
  "greater-horseshoe-bat",
  "brown-long-eared-bat",
  "barbastelle-bat",
  "bechsteins-bat",
  "gnat",
  "violet-carpenter-bee",
  "fireflies"
]);

/** Turns a forest into 3D positions. Trees are only ever added at the end, so existing ones never move. */
export function layoutForest(forest: TreeView[]): PlacedTree[] {
  return forest.map((tree, index) => {
    const radius = TREE_SPACING * Math.sqrt(index);
    const angle = index * GOLDEN_ANGLE;
    return {
      id: tree.id,
      face: tree.cardId ? (cardFace(getCard(tree.cardId), "tree") ?? null) : null,
      position: [Math.cos(angle) * radius, 0, Math.sin(angle) * radius],
      dwellers: sides.flatMap((side) => placeSide(tree.slots[side], side))
    };
  });
}

/** Fans the cards of one side out around the trunk, in rows that move outwards. */
function placeSide(cardIds: string[], side: Side): PlacedDweller[] {
  return cardIds.flatMap((cardId, index) => {
    const face = cardFace(getCard(cardId), side);
    if (!face) {
      return [];
    }
    const row = Math.floor(index / ROW_SIZE);
    const inRow = Math.min(ROW_SIZE, cardIds.length - row * ROW_SIZE);
    const offset = inRow === 1 ? 0 : ((index % ROW_SIZE) / (inRow - 1) - 0.5) * ROW_ARC;
    const angle = sideAngles[side] + offset;
    const radius = side === "top" ? 1 : 1.3 + row * 0.65;
    const height = side === "top" ? BRANCH_HEIGHT : flying.has(face.species) ? FLYING_HEIGHT : 0;
    return [{ key: cardId, face, position: [Math.cos(angle) * radius, height, Math.sin(angle) * radius], rotation: -angle }];
  });
}
