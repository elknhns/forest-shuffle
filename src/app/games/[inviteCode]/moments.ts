import { cardFace, getCard, getSpecies } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";

/** What happened in one version of the game, watched in one go. */
export type Moment = { version: number; events: EventView[] };

/** Whoever is further behind sees only the last one; the log has them all. */
const MOST_MOMENTS = 3;
const STILL_MS = 1500;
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
  const watched = moments
    .map(({ version, events }) => ({ version, events: events.filter((event) => isWatched(event, view.viewerId)) }))
    .filter(({ events }) => events.length > 0);
  if (seenVersion === null) {
    const latest = moments.at(-1)?.version;
    return watched
      .filter(({ version }) => version === latest)
      .map(({ version, events }) => ({ version, events: events.filter((event) => event.type !== "winter" || event.stage === LAST_WINTER) }))
      .filter(({ events }) => events.length > 0);
  }
  return watched.length > MOST_MOMENTS ? watched.slice(-1) : watched;
}

/** Players choose their own cards, so they only watch those that a passed turn brought them. */
function isWatched(event: EventView, viewerId: string | null): boolean {
  return event.type !== "draw" || event.playerId !== viewerId || event.cause === "time";
}

/**
 * The game as it was before these events, as far as it can be seen. The player's own hand is always the present one.
 * `before` is an older view that knows what cannot be worked out again: the points, and the order of the clearing.
 */
export function viewBefore(view: GameView, waiting: EventView[], before?: GameView): GameView {
  if (waiting.length === 0) {
    return view;
  }
  const planted = waiting.filter((event) => event.type === "plant");
  const winter = waiting.find((event) => event.type === "winter");
  const gone = new Set<string>();
  let clearing = [...view.clearing];
  let deckCount = view.deckCount;
  for (const event of waiting) {
    if (event.type === "plant") {
      event.payment.forEach((cardId) => gone.add(cardId));
    } else if (event.type === "reveal") {
      gone.add(event.cardId);
      deckCount += 1;
    } else if (event.type === "draw") {
      clearing.push(...event.cards.flatMap(({ cardId, from }) => (from === "clearing" && cardId ? cardId : [])));
      deckCount += event.cards.filter(({ from }) => from === "deck").length;
    } else if (event.type === "cave" && event.from === "clearing") {
      clearing.push(...(before?.clearing ?? []));
    }
  }
  const known = new Map(before?.clearing.map((cardId, index) => [cardId, index]));
  const orderOf = (cardId: string) => known.get(cardId) ?? Infinity;
  // A card that was already lying there is not new, whatever happened to it since.
  clearing = [...new Set(clearing)].filter((cardId) => !gone.has(cardId) || known.has(cardId)).sort((a, b) => (orderOf(a) === orderOf(b) ? 0 : orderOf(a) - orderOf(b)));

  return {
    ...view,
    status: "active",
    clearing,
    deckCount,
    winterCards: winter ? winterBefore(view, winter) : view.winterCards,
    players: view.players.map((player) => ({
      ...player,
      caveCount: waiting.reduce((count, event) => (event.type === "cave" && event.playerId === player.id ? count - event.count : count), player.caveCount),
      forest: player.forest
        .filter(({ id }) => !planted.some(({ as, treeId }) => treeId === id && (as === "tree" || as === "sapling")))
        .map((tree) => ({ ...tree, slots: withoutDwellers(tree, planted) })),
      score: scoreBefore(player, view, before)
    }))
  };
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

function winterBefore(view: GameView, winter: Extract<EventView, { type: "winter" }>): number {
  const earlier = view.events.filter((event) => event.type === "winter" && event.id < winter.id).at(-1);
  if (earlier?.type === "winter") {
    return earlier.stage;
  }
  return view.events[0]?.id === 1 ? 0 : winter.stage - 1;
}

/** One line for everybody who watches. */
export function describe(event: EventView, view: GameView): string {
  const name = view.players.find(({ id }) => id === event.playerId)?.name ?? "Someone";
  switch (event.type) {
    case "plant":
      return event.as === "sapling" || event.cardId === null ? `${name} plants a sapling` : `${name} ${event.as === "tree" ? "plants" : "plays"} ${withArticle(nameOf(event.cardId, event.as))}`;
    case "reveal":
      return "The top card of the deck joins the clearing";
    case "draw":
      return `${event.cause === "time" ? "Time is up. " : ""}${name} draws ${cards(event.cards.length)}`;
    case "cave":
      return `${name} puts ${cards(event.count)} in the cave`;
    case "winter":
      return winterTexts[event.stage] ?? "";
  }
}

const cards = (count: number) => `${count} card${count === 1 ? "" : "s"}`;
const withArticle = (noun: string) => `${/^[aeiou]/i.test(noun) && !/^eu/i.test(noun) ? "an" : "a"} ${noun}`;

function nameOf(cardId: string, as: Exclude<Planted["as"], "sapling">): string {
  const face = cardFace(getCard(cardId), as);
  return face ? getSpecies(face.species).name : "card";
}

/** How long everybody watches. */
export function sceneMs(event: EventView, still: boolean): number {
  if (event.type === "winter" && event.stage === LAST_WINTER) {
    return still ? STILL_MS : 6000;
  }
  return still ? STILL_MS : { plant: 4000, draw: 3000, cave: 3000, winter: 4000, reveal: 1000 }[event.type];
}

/** When, within its scene, what it brought is there: the tree grows once its card is in the ground. */
export function landingMs(event: EventView, still: boolean): number {
  return still ? 0 : { plant: 2300, draw: 900, cave: 900, winter: 1500, reveal: 900 }[event.type];
}
