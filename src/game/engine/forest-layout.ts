import { cardFace, getCard, sides, type CardFace, type Side, type SpeciesId } from "./cards";
import type { TreeView } from "./view";

export type Position = readonly [x: number, y: number, z: number];
export type PlacedDweller = {
  key: string;
  face: CardFace;
  position: Position;
  rotation: number;
  /** How far it may roam from its place: away from the trunk, and to either side. */
  room: { out: number; aside: number };
};
export type PlacedTree = {
  id: string;
  /** Null for a sapling, whose card stays hidden. */
  face: CardFace | null;
  position: Position;
  dwellers: PlacedDweller[];
};

/** The least distance between two trees; the dwellers of a tree stand within half of it. */
export const TREE_SPACING = 5.5;

/** The top of the bare branch that every tree has, and of the twig of a sapling. */
const PERCH = { tree: { height: 1.96, radius: 1 }, sapling: { height: 1.02, radius: 0.5 } };
const FLYING_HEIGHT = 1.4;
const ROW_SIZE = 4;
const ROW_ARC = Math.PI * 0.7;
/** The furthest a dweller goes from its trunk; beyond it the next tree begins. */
const REACH = TREE_SPACING / 2 - 0.25;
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

/** Trees stand on a honeycomb: every gap between three neighbours is small enough for their grass to close it. */
const GRID = 7.2;
/** The honeycomb is turned a little, so its rows do not run straight away from the player. */
const GRID_TURN = -0.14;
/** Trees stand up to this far from their exact spot, so the forest does not look planted in rows. */
const STRAY = 0.4;

const corner = (index: number): [number, number] => {
  const angle = GRID_TURN + (index * Math.PI) / 3;
  return [Math.cos(angle) * GRID, Math.sin(angle) * GRID];
};
/** The cave has a spot of its own behind the first tree and looks at the player. */
const CAVE_CORNER = 5;
export const CAVE: { position: Position; rotation: number } = {
  position: [corner(CAVE_CORNER)[0], 0, corner(CAVE_CORNER)[1]],
  rotation: -Math.PI / 2 - 0.35
};

/** The first spots, ring after ring around the first tree. Each one touches the one before it, so no gap is ever enclosed. */
function spots(count: number): Array<[number, number]> {
  const found: Array<[number, number]> = [[0, 0]];
  for (let ring = 1; found.length < count; ring += 1) {
    for (let side = 0; side < 6; side += 1) {
      const [[startX, startZ], [stepX, stepZ]] = [corner(side), corner(side + 2)];
      for (let step = 0; step < ring; step += 1) {
        if (ring > 1 || side !== CAVE_CORNER) {
          found.push([startX * ring + stepX * step, startZ * ring + stepZ * step]);
        }
      }
    }
  }
  return found.slice(0, count).map(([x, z], index) => {
    const stray = index === 0 ? 0 : STRAY * Math.sqrt((index * 0.618) % 1);
    return [x + Math.cos(index * 2.4) * stray, z + Math.sin(index * 2.4) * stray];
  });
}

/** Turns a forest into 3D positions. Trees are only ever added at the end, so existing ones never move. */
export function layoutForest(forest: TreeView[]): PlacedTree[] {
  const places = spots(forest.length);
  return forest.map((tree, index) => {
    const [x, z] = places[index];
    return {
      id: tree.id,
      face: tree.cardId ? (cardFace(getCard(tree.cardId), "tree") ?? null) : null,
      position: [x, 0, z],
      dwellers: sides.flatMap((side) => placeSide(tree.slots[side], side, tree.cardId ? PERCH.tree : PERCH.sapling))
    };
  });
}

/** Fans the cards of one side out around the trunk, in rows that move outwards. */
function placeSide(cardIds: string[], side: Side, perch: { height: number; radius: number }): PlacedDweller[] {
  return cardIds.flatMap((cardId, index) => {
    const face = cardFace(getCard(cardId), side);
    if (!face) {
      return [];
    }
    const row = Math.floor(index / ROW_SIZE);
    const inRow = Math.min(ROW_SIZE, cardIds.length - row * ROW_SIZE);
    const offset = inRow === 1 ? 0 : ((index % ROW_SIZE) / (inRow - 1) - 0.5) * ROW_ARC;
    const angle = sideAngles[side] + offset;
    const radius = side === "top" ? perch.radius : 1.3 + row * 0.65;
    const height = side === "top" ? perch.height : flying.has(face.species) ? FLYING_HEIGHT : 0;
    // Somebody in the next row, or on either side, leaves less room to roam.
    const room = { out: cardIds.length > ROW_SIZE ? 0.2 : REACH - radius, aside: inRow > 1 ? 0.25 : 0.8 };
    return [{ key: cardId, face, position: [Math.cos(angle) * radius, height, Math.sin(angle) * radius], rotation: -angle, room }];
  });
}
