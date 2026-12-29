import { cardFace, getCard, sides, type CardFace, type Side, type SpeciesId } from "./cards";
import { cavePlace, placeOf, spotsOf } from "./forest-spots";
import type { TreeView } from "./view";

export type Position = readonly [x: number, y: number, z: number];
export type PlacedDweller = {
  key: string;
  side: Side;
  face: CardFace;
  position: Position;
  rotation: number;
  /** How far it may roam from its place: away from the trunk, and to either side. */
  room: { out: number; aside: number };
  /** In the air, because everybody else on its branch has taken the seats. */
  aloft?: boolean;
};
export type PlacedTree = {
  id: string;
  /** Null for a sapling, whose card stays hidden. */
  face: CardFace | null;
  position: Position;
  dwellers: PlacedDweller[];
};

/** The least distance between two trees side by side; the dwellers of a tree stand within half of it. */
export const TREE_SPACING = 3.92;

/** The top of the bare branch that every tree has, and of the twig of a sapling. */
const PERCH = { tree: { height: 1.96, radius: 1 }, sapling: { height: 1.02, radius: 0.5 } };
/** Where the next ones sit when several cards share the top: along the branch, which rises outwards by this much. */
const SEATS = { steps: [0, 0.3, -0.28], slope: { tree: 0.23, sapling: 0.24 } };
/** Whoever finds no seat flies this far above the branch and to either side of it. */
const ALOFT = { height: 0.35, aside: 0.4 };
const FLYING_HEIGHT = 1.4;
const ROW_SIZE = 4;
const ROW_ARC = Math.PI * 0.7;
/** Every other row looks through the gaps of the one before it. */
const ROW_STAGGER = ROW_ARC / (ROW_SIZE - 1) / 2;
/** How far the first row stands from the trunk, nearer when others stand behind it, and the step to the next one. */
const ROWS = { only: 1.05, first: 0.92, step: 0.46 };
/** The furthest a dweller goes from its trunk; beyond it the next tree begins. */
const REACH = TREE_SPACING / 2 - 0.15;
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

/** Two common toads may share a tree. Each has a stone there, so an empty one shows that somebody is missing. */
export const TOAD_NEST = { stones: 2, height: 0.15 };
const NEST = { radius: 1.05, angle: 0.44 };

/** Where the stone of the first or the second toad lies, as seen from the trunk. */
export function placeInNest(index: number): Position {
  const angle = sideAngles.bottom + (index % 2 ? NEST.angle : -NEST.angle);
  return [Math.cos(angle) * NEST.radius, TOAD_NEST.height, Math.sin(angle) * NEST.radius];
}

/** The cave has a spot of its own behind the first tree and looks at the player. */
export const CAVE: { position: Position; rotation: number } = {
  position: [cavePlace[0], 0, cavePlace[1]],
  rotation: -Math.PI / 2 - 0.35
};

/** Turns a forest into 3D positions. A tree keeps its spot, so existing ones never move. */
export function layoutForest(forest: TreeView[]): PlacedTree[] {
  const spots = spotsOf(forest);
  return forest.map((tree, index) => {
    const [x, z] = placeOf(spots[index]);
    return {
      id: tree.id,
      face: tree.cardId ? (cardFace(getCard(tree.cardId), "tree") ?? null) : null,
      position: [x, 0, z],
      dwellers: sides.flatMap((side) => placeSide(tree.slots[side], side, tree.cardId ? "tree" : "sapling"))
    };
  });
}

/** The first one sits in the middle of the branch and never has to make room for those that come later. */
function seatAt(index: number, kind: keyof typeof PERCH): Pick<PlacedDweller, "position" | "rotation" | "room" | "aloft"> {
  const { height, radius } = PERCH[kind];
  const aloft = index >= SEATS.steps.length;
  // The twig of a sapling is half as long.
  const step = SEATS.steps[index % SEATS.steps.length] * radius;
  const aside = aloft ? (index % 2 ? 1 : -1) * ALOFT.aside : 0;
  const position: Position = [aside, height + step * SEATS.slope[kind] + (aloft ? ALOFT.height : 0), radius + step];
  return { position, rotation: -sideAngles.top, room: { out: REACH - radius - step, aside: 0.8 }, ...(aloft ? { aloft } : {}) };
}

/** Fans the cards of one side out around the trunk, in rows that move outwards. */
function placeSide(cardIds: string[], side: Side, kind: keyof typeof PERCH): PlacedDweller[] {
  return cardIds.flatMap((cardId, index) => {
    const face = cardFace(getCard(cardId), side);
    if (!face) {
      return [];
    }
    if (face.species === "common-toad") {
      const position = placeInNest(index);
      return [{ key: cardId, side, face, position, rotation: -Math.atan2(position[2], position[0]), room: { out: 0.5, aside: 0.12 } }];
    }
    if (side === "top") {
      return [{ key: cardId, side, face, ...seatAt(index, kind) }];
    }
    const row = Math.floor(index / ROW_SIZE);
    const inRow = Math.min(ROW_SIZE, cardIds.length - row * ROW_SIZE);
    const offset = inRow === 1 ? 0 : ((index % ROW_SIZE) / (inRow - 1) - 0.5) * ROW_ARC + (row % 2) * ROW_STAGGER;
    const angle = sideAngles[side] + offset;
    const radius = cardIds.length > ROW_SIZE ? ROWS.first + row * ROWS.step : ROWS.only;
    const height = flying.has(face.species) ? FLYING_HEIGHT : 0;
    // Somebody in the next row, or on either side, leaves less room to roam.
    const room = { out: cardIds.length > ROW_SIZE ? 0.2 : REACH - radius, aside: inRow > 1 ? 0.25 : 0.8 };
    return [{ key: cardId, side, face, position: [Math.cos(angle) * radius, height, Math.sin(angle) * radius], rotation: -angle, room }];
  });
}
