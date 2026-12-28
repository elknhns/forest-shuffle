import { cardFace, getCard, getSpecies, sides, type CardFace, type Side, type SpeciesId, type Tag, type TreeSpecies } from "./cards";
import type { ForestTree } from "./state";

export type Dweller = { cardId: string; face: CardFace; side: Side; tree: ForestTree };

export function treeSpeciesOf(tree: ForestTree): TreeSpecies | null {
  const card = getCard(tree.cardId);
  return !tree.sapling && card.kind === "tree" ? card.face.species : null;
}

export function dwellersOn(tree: ForestTree): Dweller[] {
  return sides.flatMap((side) =>
    tree.slots[side].flatMap((cardId) => {
      const face = cardFace(getCard(cardId), side);
      return face ? [{ cardId, face, side, tree }] : [];
    })
  );
}

export function dwellersIn(forest: ForestTree[]): Dweller[] {
  return forest.flatMap(dwellersOn);
}

export function hasTag(face: CardFace, tag: Tag): boolean {
  return getSpecies(face.species).tags.includes(tag);
}

export function countSpecies(forest: ForestTree[], id: SpeciesId): number {
  return dwellersIn(forest).filter((dweller) => dweller.face.species === id).length;
}

export function countTag(forest: ForestTree[], tag: Tag): number {
  return dwellersIn(forest).filter((dweller) => hasTag(dweller.face, tag)).length;
}

/** The trees and dwellers of a forest that show this tree symbol. The view hides the card of a sapling, the state marks it. */
export function countSymbol(forest: Array<Pick<ForestTree, "slots"> & { cardId: string | null; sapling?: boolean }>, symbol: TreeSpecies): number {
  const shows = (cardId: string, as: "tree" | Side) => cardFace(getCard(cardId), as)?.symbol === symbol;
  return forest.reduce((sum, { cardId, sapling, slots }) => sum + (cardId && !sapling && shows(cardId, "tree") ? 1 : 0) + sides.flatMap((side) => slots[side].filter((dweller) => shows(dweller, side))).length, 0);
}

export function canOccupy(tree: Pick<ForestTree, "slots">, side: Side, incoming: SpeciesId): boolean {
  const occupants = tree.slots[side];
  if (occupants.length === 0) {
    return true;
  }

  const sameSpecies = occupants.every((cardId) => cardFace(getCard(cardId), side)?.species === incoming);
  if (!sameSpecies) {
    return false;
  }
  return incoming === "european-hare" || (incoming === "common-toad" && occupants.length < 2);
}
