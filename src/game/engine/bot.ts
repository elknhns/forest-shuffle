import { cardFace, earnsBonus, getCard, getSpecies, sides, type Ability, type SpeciesId } from "./cards";
import { canOccupy, countSpecies, countTag, hasTag } from "./forest";
import { playOptions, type PlayOption } from "./options";
import { scorePlayer, type Scorable } from "./scoring";
import { HAND_LIMIT, type ForestTree, type GameAction } from "./state";
import type { GameView, PlayerView } from "./view";

/** Everything below is measured in points at the end of the game. */
const weights = {
  /** A card from the deck, early in the game. */
  card: 2.4,
  extraTurn: 6,
  freePlay: 4,
  mushroom: 6,
  /** Room for dwellers, as long as there is little of it. */
  tree: 4,
  /** How much of what a card could bring counts while it is still in the hand. */
  hope: 0.3
};

/** Sets start slowly, so their first cards are worth more than they score at once. */
const promise: Partial<Record<SpeciesId, number>> = {
  "horse-chestnut": 3,
  beech: 1.5,
  sycamore: 2,
  oak: 1,
  "european-hare": 2,
  fireflies: 3,
  "fire-salamander": 2,
  "large-tortoiseshell": 2,
  "camberwell-beauty": 2,
  "purple-emperor": 2,
  "silver-washed-fritillary": 2,
  "peacock-butterfly": 2,
  "greater-horseshoe-bat": 1.5,
  "brown-long-eared-bat": 1.5,
  "barbastelle-bat": 1.5,
  "bechsteins-bat": 1.5,
  squeaker: 3,
  "roe-deer": 2,
  "common-toad": 1.5
};

type Play = { value: number; action: Extract<GameAction, { type: "play" }> };

/** What a bot does next. It knows no more than a player in its seat: `view` holds neither the deck nor other hands. */
export function chooseAction(view: GameView): GameAction {
  const table = lookAt(view);
  if (view.pending?.type === "raccoon") {
    // Each one is a point in the cave and makes room for another card.
    return { type: "raccoon", cardIds: view.hand.filter((id) => table.keep(id) < table.card + 1) };
  }

  const best = view.pending?.type === "draw-second" ? null : bestPlay(view, table);
  if (view.pending?.type === "play") {
    return best && best.value > 0 ? best.action : { type: "done" };
  }
  const [from, value] = bestDraw(view, table);
  const room = HAND_LIMIT - view.hand.length;
  if (best && (room <= 0 || best.value >= value + (room > 1 ? table.card : 0))) {
    return best.action;
  }
  return { type: "draw", from: [from] };
}

type Table = ReturnType<typeof lookAt>;

function lookAt(view: GameView) {
  const me = view.players.find(({ id }) => id === view.viewerId);
  if (!me) {
    throw new Error("A bot needs a seat at the table");
  }
  const forest = forestOf(me);
  const others = view.players.filter((player) => player !== me).map((player): Scorable => ({ forest: forestOf(player), caveCount: player.caveCount }));
  const points = (trees: ForestTree[]) => scorePlayer({ forest: trees, caveCount: me.caveCount }, others).total;
  const now = points(forest);

  // The winter cards lie in the lower third, so the more of them are out, the sooner it may be over.
  const drawsLeft = view.deckCount * [0.78, 0.67, 0.5, 0][view.winterCards];
  const turnsLeft = drawsLeft / (2 * view.players.length);
  /** 1 while there is plenty of time, 0 at the end. */
  const time = Math.min(1, turnsLeft / 5);
  const card = weights.card * time;

  /** What the forest gains by this card on this tree, or as a new tree. */
  const gain = (cardId: string, as: PlayOption["as"], treeId?: string) => {
    const planted = as === "tree" || as === "sapling";
    const species = as === "sapling" ? undefined : cardFace(getCard(cardId), as)?.species;
    const next = planted
      ? [...forest, { id: "new", cardId, sapling: as === "sapling", slots: { top: [], bottom: [], left: [], right: [] } }]
      : forest.map((tree) => (tree.id === treeId ? { ...tree, slots: { ...tree.slots, [as]: [...tree.slots[as], cardId] } } : tree));
    const space = planted ? weights.tree * time * Math.max(0.15, 1 - forest.length / 10) : 0;
    return points(next) - now + space + (species ? (promise[species] ?? 0) * time : 0);
  };

  const kept = new Map<string, number>();
  /** What a card is worth in the hand: a share of the best it could do there. */
  const keep = (cardId: string): number => {
    const known = kept.get(cardId);
    if (known !== undefined) {
      return known;
    }
    const dream = Math.max(
      0,
      ...(["tree", ...sides] as const).flatMap((as) => {
        const face = cardFace(getCard(cardId), as);
        if (!face) {
          return [];
        }
        const cost = getSpecies(face.species).cost * card;
        const trees = as === "tree" ? [undefined] : placesFor(forest, as, face.species);
        return trees.map((treeId) => gain(cardId, as, treeId) - cost);
      })
    );
    const value = card * 0.4 + dream * weights.hope * Math.min(1, turnsLeft);
    kept.set(cardId, value);
    return value;
  };

  return { forest, card, time, gain, keep, room: HAND_LIMIT - view.hand.length, clearing: view.clearing };
}

/** A sapling's card is secret, but any card does: it counts as a tree without a species. */
function forestOf(player: PlayerView): ForestTree[] {
  return player.forest.map(({ id, slots, cardId }) => ({ id, slots, cardId: cardId ?? "birch-1", sapling: cardId === null }));
}

/** Trees with room, and only one of those that are the same for this card. */
function placesFor(forest: ForestTree[], side: (typeof sides)[number], species: SpeciesId): string[] {
  const seen = new Set<string>();
  return forest
    .filter((tree) => canOccupy(tree, side, species))
    .filter((tree) => {
      const looks = [tree.sapling || getCard(tree.cardId), ...sides.map((one) => tree.slots[one])].map((part) => JSON.stringify(typeof part === "object" && "face" in part ? part.face.species : part)).join();
      return !seen.has(looks) && seen.add(looks);
    })
    .map(({ id }) => id);
}

function bestDraw(view: GameView, { keep, card }: Table): [from: string, value: number] {
  const open = view.clearing.map((id): [string, number] => [id, keep(id)]);
  return [["deck", card] as [string, number], ...open].reduce((best, next) => (next[1] > best[1] ? next : best));
}

function bestPlay(view: GameView, table: Table): Play | null {
  const plays = view.hand.flatMap((cardId) => {
    const rest = view.hand.filter((id) => id !== cardId).sort((one, other) => table.keep(one) - table.keep(other));
    return playOptions(view, cardId).flatMap((option): Play[] => {
      if (option.blocked !== null) {
        return [];
      }
      const { as, face, cost } = option;
      const trees = as === "tree" || as === "sapling" || !face ? [undefined] : placesFor(table.forest, as, face.species);
      const place = trees.map((treeId) => ({ treeId, gain: table.gain(cardId, as, treeId) })).reduce((best, next) => (next.gain > best.gain ? next : best));
      const { payment, value } = bestPayment(option, rest, table);
      return [{ value: place.gain + value - table.keep(cardId), action: { type: "play", cardId, as, treeId: place.treeId, spot: option.spots?.[0], payment } }];
    });
  });
  return plays.reduce<Play | null>((best, next) => (!best || next.value > best.value ? next : best), null);
}

/** The cards it misses least, or those that earn the bonus if that is worth more. `rest` begins with the least useful one. */
function bestPayment({ face, cost, hasBonus }: PlayOption, rest: string[], table: Table): { payment: string[]; value: number } {
  if (!face) {
    return { payment: [], value: 0 };
  }
  const { effect = [], bonus = [] } = getSpecies(face.species);
  // An effect that lets it play for free earns nothing itself; then `cost` is 0 although the card has one.
  const free = cost < getSpecies(face.species).cost;
  const worth = (payment: string[]) => {
    const abilities = free ? [] : [...effect, ...(hasBonus && earnsBonus(face.symbol, payment) ? bonus : [])];
    const paid = payment.reduce((sum, id) => sum + table.keep(id), 0);
    return { payment, value: worthOf(abilities, payment, table) + (hasTag(face, "mushroom") ? weights.mushroom * table.time : 0) - paid };
  };
  const matching = rest.filter((id) => earnsBonus(face.symbol, [id]));
  const plain = worth(rest.slice(0, cost));
  const special = hasBonus && matching.length >= cost ? worth(matching.slice(0, cost)) : plain;
  return special.value > plain.value ? special : plain;
}

function worthOf(abilities: readonly Ability[], payment: string[], { forest, card, time, room, clearing }: Table): number {
  let space = room + payment.length + 1;
  const draw = (count: number) => {
    const drawn = Math.min(count, space);
    space -= drawn;
    return drawn * card;
  };
  return abilities.reduce((sum, ability) => {
    switch (ability.type) {
      case "draw":
        return sum + draw(ability.count);
      case "draw-per":
        return sum + draw(ability.per === "deer" ? countTag(forest, "deer") : countSpecies(forest, ability.per));
      case "extra-turn":
        return sum + weights.extraTurn * Math.max(0.3, time);
      case "free-play":
        return sum + weights.freePlay * time;
      case "bear":
        return sum + clearing.length + payment.length;
      case "raccoon":
        return sum + (HAND_LIMIT - space) * 0.8;
      case "mole":
        return sum + weights.freePlay * 0.75;
    }
  }, 0);
}
