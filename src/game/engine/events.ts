import type { GameState, PlayAs } from "./state";

/** Something everybody watches happen. `id` counts up through the whole game. */
export type GameEvent = { id: number; version: number; playerId: string } & EventDetails<string>;
/** An event as one player may see it: a secret card is null. */
export type EventView = { id: number; version: number; playerId: string } & EventDetails<string | null>;

export type DrawnCard<Shown = string> = { cardId: Shown; from: "deck" | "clearing" };

export type DrawCause = "turn" | "effect" | "time";

/**
 * How cards from the deck are turned over, one after the other. A winter card lay in the place of another card, which then replaces it.
 * `slot` is that place among the cards of the event; `tense` names the cards, in the order of turning, that keep everybody waiting.
 */
export type Turned = { winters?: Array<{ slot: number; stage: number }>; tense?: number[] };

export type EventDetails<Shown> =
  /** The cards that pay for the next one; they go to the clearing. */
  | { type: "pay"; cards: string[] }
  | { type: "plant"; cardId: Shown; as: PlayAs; treeId: string }
  /** Everybody gets their first cards. */
  | { type: "deal"; hands: Array<{ playerId: string; cards: Shown[] }> }
  /** Somebody without a tree gets new cards; the old ones leave the game. */
  | { type: "redraw"; old: Shown[]; cards: Shown[] }
  /** Planting a tree turns over the top card of the deck; null when the last winter card came instead. */
  | ({ type: "reveal"; cardId: string | null } & Turned)
  /**
   * The cards of one turn or one effect; "time" when the turn ran out. `slots` is how many were to be drawn, when the last winter card
   * came before all of them were: they are seen from the start, so that nobody can tell what comes.
   */
  | ({ type: "draw"; cards: Array<DrawnCard<Shown>>; cause: DrawCause; slots?: number } & Turned)
  /** Which cards is only known when they lay open in the clearing. */
  | { type: "cave"; count: number; from: "hand" | "clearing"; cards?: string[] }
  /** The clearing was full at the end of a turn. */
  | { type: "clear"; cards: string[] }
  /** The storm after the third winter card. Games from before cards were turned over one by one also have the other two, with how many came at once. */
  | { type: "winter"; stage: number; cards?: number };

/** Enough for whoever looks away for a while; older ones are only in the log. */
const KEPT = 60;

export function record(state: GameState, details: EventDetails<string>, playerId = state.players[state.currentPlayer].id): void {
  const id = state.nextEventId ?? 1;
  const event: GameEvent = { id, version: state.version, playerId, ...details };
  state.events = [...(state.events ?? []), event].slice(-KEPT);
  state.nextEventId = id + 1;
}

/** Cards from the deck are only shown to who drew them, and a sapling's card to nobody. */
export function viewEvents(state: GameState, viewerId: string | null): EventView[] {
  return (state.events ?? []).map((event) => {
    if (event.type === "plant" && event.as === "sapling") {
      return { ...event, cardId: null };
    }
    if (event.type === "deal") {
      return { ...event, hands: event.hands.map(({ playerId, cards }) => ({ playerId, cards: playerId === viewerId ? cards : hidden(cards) })) };
    }
    if (event.type === "redraw" && event.playerId !== viewerId) {
      return { ...event, old: hidden(event.old), cards: hidden(event.cards) };
    }
    if (event.type === "draw" && event.playerId !== viewerId) {
      return { ...event, cards: event.cards.map(({ cardId, from }) => ({ from, cardId: from === "deck" ? null : cardId })) };
    }
    return event;
  });
}

const hidden = (cards: string[]): null[] => cards.map(() => null);
