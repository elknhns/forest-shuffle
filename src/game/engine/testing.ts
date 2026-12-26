import { baseCards, type Side, type SpeciesId, type TreeSpecies } from "./cards";
import type { ForestTree, GameState } from "./state";

/** Deterministic pseudo-random numbers (mulberry32) for reproducible tests. */
export function seededRandom(seed: number): (limit: number) => number {
  let value = seed;
  return (limit) => {
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * limit);
  };
}

/** Hands out distinct real cards by species, so tests never reuse a card. */
export function cardPicker() {
  const used = new Set<string>();
  return {
    tree(id: TreeSpecies): string {
      return take((card) => card.kind === "tree" && card.face.species === id, id);
    },
    dweller(id: SpeciesId, side: Side, symbol?: TreeSpecies): string {
      return take(
        (card) => card.kind === "split" && card.faces[side]?.species === id && (!symbol || card.faces[side].symbol === symbol),
        `${id} on the ${side}`
      );
    }
  };

  function take(matches: (card: (typeof baseCards)[number]) => boolean, label: string): string {
    const card = baseCards.find((candidate) => !used.has(candidate.id) && matches(candidate));
    if (!card) {
      throw new Error(`No unused card for ${label}`);
    }
    used.add(card.id);
    return card.id;
  }
}

export function testTree(id: string, cardId: string, slots: Partial<Record<Side, string[]>> = {}, sapling = false): ForestTree {
  return { id, cardId, sapling, slots: { top: [], bottom: [], left: [], right: [], ...slots } };
}

export function testGame(overrides: Partial<GameState> = {}, hand: string[] = [], forest: ForestTree[] = []): GameState {
  const usedCards = new Set([...hand, ...(overrides.clearing ?? []), ...forest.flatMap((tree) => [tree.cardId, ...Object.values(tree.slots).flat()])]);
  return {
    rules: "base",
    status: "active",
    version: 1,
    turn: 1,
    players: [
      { id: "ana", name: "Ana", hand, forest, cave: [] },
      { id: "budi", name: "Budi", hand: [], forest: [], cave: [] }
    ],
    currentPlayer: 0,
    deck: baseCards.map(({ id }) => id).filter((id) => !usedCards.has(id)),
    clearing: [],
    winterCards: 0,
    extraTurns: 0,
    drawing: false,
    steps: [],
    activeMushrooms: {},
    nextTreeId: 100,
    log: [],
    ...overrides
  };
}
