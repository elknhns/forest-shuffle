import { cardFace, getCard, getSpecies } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";
import { slotsOf } from "../../../game/scene-time";
import { cardName } from "./card-art";

/** What happened in one version of the game, watched in one go. */
export type Moment = { version: number; events: EventView[] };

/** Whoever is further behind sees only the last one; the log has them all. */
const MOST_MOMENTS = 3;
const LAST_WINTER = 3;
export const winterTexts = ["", "Winter is getting closer", "Winter is almost here", "Winter is here"] as const;

/** What is still to be watched. `seenVersion` is null for somebody who has just opened the game. */
export function queueFor(view: GameView, seenVersion: number | null): Moment[] {
  const moments: Moment[] = [];
  for (const event of view.events) {
    if (event.version <= (seenVersion ?? -1)) {
      continue;
    }
    const last = moments.at(-1);
    if (last?.version === event.version) {
      last.events.push(event);
    } else {
      moments.push({ version: event.version, events: [event] });
    }
  }
  if (seenVersion === null) {
    const latest = moments.slice(-1).map(({ version, events }) => ({ version, events: events.filter((event) => isNews(event, view.viewerId)) }));
    return latest.filter(({ events }) => events.length > 0);
  }
  return moments.length > MOST_MOMENTS ? moments.slice(-1) : moments;
}

/** Whoever comes back knows what they drew themselves, and that winter came nearer. */
function isNews(event: EventView, viewerId: string | null): boolean {
  if (event.type === "winter") {
    return event.stage === LAST_WINTER;
  }
  return event.type !== "draw" || event.playerId !== viewerId || event.cause === "time";
}

/**
 * The game as it was before these events, as far as it can be seen. A card that was drawn is not in the player's own hand yet, and what
 * they play leaves it when its own scene begins, which is the one with the id `current`.
 * `before` is an older view that knows what cannot be worked out again: the points, the order of the clearing, and the card of a sapling.
 */
export function viewBefore(view: GameView, waiting: EventView[], before?: GameView, current?: number): GameView {
  if (waiting.length === 0) {
    return view;
  }
  const planted = waiting.filter((event) => event.type === "plant");
  let clearing = [...view.clearing];
  let { deckCount, winterCards } = view;
  const held = new Map(view.players.map(({ id, handCount }) => [id, handCount]));
  const hold = (playerId: string, more: number) => held.set(playerId, (held.get(playerId) ?? 0) + more);
  const arriving = new Set<string | null>();
  // From the last move back to the first.
  for (const event of [...waiting].reverse()) {
    switch (event.type) {
      case "pay":
        clearing = clearing.filter((cardId) => !event.cards.includes(cardId));
        hold(event.playerId, event.cards.length);
        break;
      case "plant":
        hold(event.playerId, 1);
        break;
      case "deal":
        event.hands.forEach(({ playerId, cards }) => {
          deckCount += cards.length;
          hold(playerId, -cards.length);
        });
        break;
      case "redraw":
        deckCount += event.cards.length;
        break;
      case "reveal":
        clearing = clearing.filter((cardId) => cardId !== event.cardId);
        deckCount += (event.cardId === null ? 0 : 1) + (event.winters?.length ?? 0);
        winterCards -= event.winters?.length ?? 0;
        break;
      case "draw":
        clearing.push(...event.cards.flatMap(({ cardId, from }) => (from === "clearing" && cardId ? cardId : [])));
        deckCount += event.cards.filter(({ from }) => from === "deck").length + (event.winters?.length ?? 0);
        winterCards -= event.winters?.length ?? 0;
        hold(event.playerId, -event.cards.length);
        if (event.playerId === view.viewerId) {
          event.cards.forEach(({ cardId }) => arriving.add(cardId));
        }
        break;
      case "clear":
        clearing = [...event.cards];
        break;
      case "cave":
        if (event.from === "clearing") {
          clearing.push(...(event.cards ?? before?.clearing ?? []));
        } else {
          hold(event.playerId, event.count);
        }
        break;
      case "winter":
        // The card of the last one was turned over in the scene before; only the storm is still to come.
        if (event.stage === LAST_WINTER) {
          break;
        }
        winterCards = event.stage - (event.cards ?? 1);
        deckCount += event.stage - winterCards;
    }
  }
  const known = new Map(before?.clearing.map((cardId, index) => [cardId, index]));
  const orderOf = (cardId: string) => known.get(cardId) ?? Infinity;
  clearing = [...new Set(clearing)].sort((a, b) => (orderOf(a) === orderOf(b) ? 0 : orderOf(a) - orderOf(b)));
  const hand = handBefore(view, waiting, arriving, before, current);

  return {
    ...view,
    status: "active",
    clearing,
    deckCount,
    winterCards,
    hand,
    // The log would tell how it ends.
    log: view.log.filter(({ version }) => version < waiting[0].version),
    players: view.players.map((player) => ({
      ...player,
      // The number always fits the cards that a player sees in their own hand.
      handCount: player.id === view.viewerId ? hand.length : (held.get(player.id) ?? player.handCount),
      caveCount: waiting.reduce((count, event) => (event.type === "cave" && event.playerId === player.id ? count - event.count : count), player.caveCount),
      forest: player.forest
        .filter(({ id }) => !planted.some(({ as, treeId }) => treeId === id && (as === "tree" || as === "sapling")))
        .map((tree) => ({ ...tree, slots: withoutDwellers(tree, planted) })),
      score: scoreBefore(player, view, before)
    }))
  };
}

/** The player's own hand, with what they are about to play still in its old place. */
function handBefore(view: GameView, waiting: EventView[], arriving: Set<string | null>, before?: GameView, current?: number): string[] {
  // First cards that are still in the deck, or that are about to be swapped.
  if (waiting.some(({ type }) => type === "deal")) {
    return [];
  }
  const swapped = waiting.find((event) => event.type === "redraw" && event.playerId === view.viewerId);
  if (swapped?.type === "redraw") {
    return swapped.old.flatMap((cardId) => cardId ?? []);
  }
  const now = view.hand.filter((cardId) => !arriving.has(cardId));
  const played = waiting.filter((event) => event.playerId === view.viewerId && (event.type === "pay" || event.type === "plant"));
  if (!before || played.length === 0) {
    return now;
  }
  const cardsOf = (event: EventView): Array<string | null> => (event.type === "pay" ? event.cards : event.type === "plant" ? [event.cardId] : []);
  const known = new Set(played.flatMap(cardsOf));
  // Nobody is told which card a sapling is, but it is the one that is missing without a reason.
  const missing = before.hand.find((cardId) => !view.hand.includes(cardId) && !known.has(cardId));
  const held = new Set(played.filter(({ id }) => id !== current).flatMap(cardsOf).map((cardId) => cardId ?? missing));
  const stays = before.hand.filter((cardId) => now.includes(cardId) || held.has(cardId));
  return [...stays, ...now.filter((cardId) => !stays.includes(cardId))];
}

/** What was known of somebody's points before the last scene: hidden ones stay hidden, and the final ones are not told yet. */
export function scoreBefore({ id, score }: GameView["players"][number], { status }: GameView, before?: GameView | null): GameView["players"][number]["score"] {
  const known = before?.players.find((player) => player.id === id);
  if (known) {
    return known.score;
  }
  return score && status !== "finished" ? { total: score.total, groups: null } : null;
}

type Planted = Extract<EventView, { type: "plant" }>;

function withoutDwellers({ id, slots }: GameView["players"][number]["forest"][number], planted: Planted[]): typeof slots {
  const kept = { ...slots };
  for (const { as, treeId, cardId } of planted) {
    if (treeId === id && as !== "tree" && as !== "sapling") {
      kept[as] = kept[as]?.filter((dweller) => dweller !== cardId);
    }
  }
  return kept;
}

/** One line for everybody who watches. Whatever may still be the last winter card sounds the same. */
export function describe(event: EventView, view: GameView): string {
  const name = view.players.find(({ id }) => id === event.playerId)?.name ?? "Someone";
  switch (event.type) {
    case "plant":
      return event.as === "sapling" || event.cardId === null ? `${name} plants a sapling` : `${name} ${event.as === "tree" ? "plants" : "plays"} ${withArticle(nameOf(event.cardId, event.as))}`;
    case "pay":
      return `${name} pays with ${list(event.cards.map(cardName))}`;
    case "reveal":
      return `${name} turns over a card for the clearing`;
    case "clear":
      return `The clearing is full, so its ${cards(event.cards.length)} leave the game`;
    case "draw":
      return `${event.cause === "time" ? "Time is up. " : ""}${name} takes ${taken(event)}`;
    case "cave":
      return `${name} puts ${cards(event.count)} in the cave`;
    case "winter":
      return winterTexts[event.stage] ?? "";
    case "deal":
      return `Everybody gets ${cards(event.hands[0]?.cards.length ?? 0)}`;
    case "redraw":
      return `${name} had no tree and swaps all ${cards(event.cards.length)}`;
  }
}

const cards = (count: number) => `${count} card${count === 1 ? "" : "s"}`;
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words.join());

/** Whatever lay open is named; a card from the deck is only counted, also one that never comes because winter came first. */
function taken(event: Extract<EventView, { type: "draw" }>): string {
  const open = event.cards.flatMap(({ cardId, from }) => (from === "clearing" && cardId ? cardName(cardId) : []));
  const secret = slotsOf(event) - event.cards.filter(({ from }) => from === "clearing").length;
  return list([
    ...(open.length > 0 ? [`${list(open)} from the clearing`] : []),
    ...(secret > 0 ? [`${cards(secret)} from the deck`] : [])
  ]);
}

const withArticle = (noun: string) => `${/^[aeiou]/i.test(noun) && !/^eu/i.test(noun) ? "an" : "a"} ${noun}`;

function nameOf(cardId: string, as: Exclude<Planted["as"], "sapling">): string {
  const face = cardFace(getCard(cardId), as);
  return face ? getSpecies(face.species).name : "card";
}
