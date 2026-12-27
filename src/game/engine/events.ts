import type { GameState, PlayAs } from "./state";

/** Something everybody watches happen. `id` counts up through the whole game. */
export type GameEvent = { id: number; version: number; playerId: string } & EventDetails<string>;
/** An event as one player may see it: a secret card is null. */
export type EventView = { id: number; version: number; playerId: string } & EventDetails<string | null>;

export type DrawnCard<Shown = string> = { cardId: Shown; from: "deck" | "clearing" };

export type EventDetails<Shown> =
  | { type: "plant"; cardId: Shown; as: PlayAs; treeId: string; payment: string[] }
  /** Planting a tree turns over the top card of the deck. */
  | { type: "reveal"; cardId: string }
  /** The cards of one turn or one effect; "time" when the turn ran out. */
  | { type: "draw"; cards: Array<DrawnCard<Shown>>; cause: "turn" | "effect" | "time" }
  | { type: "cave"; count: number; from: "hand" | "clearing" }
  | { type: "winter"; stage: number };

/** Enough for whoever looks away for a while; older ones are only in the log. */
const KEPT = 40;

export function record(state: GameState, details: EventDetails<string>): void {
  const events = state.events ?? [];
  const last = events.at(-1);
  if (details.type === "winter" && last?.type === "winter" && last.version === state.version) {
    // Winter cards that lie on top of each other come as one.
    state.events = [...events.slice(0, -1), { ...last, stage: details.stage }];
    return;
  }
  const id = state.nextEventId ?? 1;
  const event: GameEvent = { id, version: state.version, playerId: state.players[state.currentPlayer].id, ...details };
  state.events = [...events, event].slice(-KEPT);
  state.nextEventId = id + 1;
}

/** Cards from the deck are only shown to who drew them, and a sapling's card to nobody. */
export function viewEvents(state: GameState, viewerId: string | null): EventView[] {
  return (state.events ?? []).map((event) => {
    if (event.type === "plant" && event.as === "sapling") {
      return { ...event, cardId: null };
    }
    if (event.type === "draw" && event.playerId !== viewerId) {
      return { ...event, cards: event.cards.map(({ cardId, from }) => ({ from, cardId: from === "deck" ? null : cardId })) };
    }
    return event;
  });
}
