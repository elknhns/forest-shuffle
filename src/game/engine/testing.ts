import { baseCards, type Side, type SpeciesId, type TreeSpecies } from "./cards";
import { playOptions } from "./options";
import { drawCount, type ForestTree, type GameAction, type GameState } from "./state";
import { viewGame } from "./view";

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

/** Any move the rules allow, for games that play themselves. */
export function someAction(game: GameState, random: (limit: number) => number): GameAction {
  const view = viewGame(game, game.players[game.currentPlayer].id);
  if (view.pending?.type === "raccoon") {
    return { type: "raccoon", cardIds: view.hand.slice(0, random(view.hand.length + 1)) };
  }
  const plays = view.hand.flatMap((cardId) => playOptions(view, cardId).filter(({ blocked }) => !blocked).map((option) => ({ cardId, option })));
  if (view.pending?.type === "play" && (plays.length === 0 || random(3) === 0)) {
    return { type: "done" };
  }
  if (view.pending?.type !== "play" && (plays.length === 0 || (view.hand.length < 10 && random(2) === 0))) {
    const count = drawCount({ held: view.hand.length, open: view.deckCount + view.clearing.length, drawing: false });
    return { type: "draw", from: [view.clearing.length > 0 && random(3) === 0 ? view.clearing[random(view.clearing.length)] : "deck", "deck"].slice(0, count) };
  }
  const { cardId, option } = plays[random(plays.length)];
  const payment = view.hand.filter((id) => id !== cardId).slice(0, option.cost);
  return { type: "play", cardId, as: option.as, treeId: option.treeIds?.[random(option.treeIds.length)], spot: option.spots?.[random(option.spots.length)], payment };
}
