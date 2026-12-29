import { baseCards, type Side, type SpeciesId, type TreeSpecies } from "./cards";
import { applyAction, createGame } from "./engine";
import { playOptions } from "./options";
import type { ForestTree, GameAction, GameState } from "./state";
import { viewGame } from "./view";

export { seededRandom } from "./random";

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

/** A new game in which everybody has decided about their first cards. */
export function startedGame(seats: Array<{ id: string; name: string }>, random: (limit: number) => number): GameState {
  const game = createGame(seats, random);
  return (game.choosing ?? []).reduce((state, playerId) => applyAction(state, playerId, { type: random(2) === 0 ? "redraw" : "keep" }), game);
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
  if (view.pending?.type !== "play" && (view.pending?.type === "draw-second" || plays.length === 0 || (view.hand.length < 10 && random(2) === 0))) {
    return { type: "draw", from: [view.clearing.length > 0 && random(3) === 0 ? view.clearing[random(view.clearing.length)] : "deck"] };
  }
  const { cardId, option } = plays[random(plays.length)];
  const payment = view.hand.filter((id) => id !== cardId).slice(0, option.cost);
  return { type: "play", cardId, as: option.as, treeId: option.treeIds?.[random(option.treeIds.length)], spot: option.spots?.[random(option.spots.length)], payment };
}
