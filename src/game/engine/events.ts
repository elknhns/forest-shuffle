import type { GameState, PlayAs } from "./state";

/** Something everybody watches happen. `id` counts up through the whole game. */
export type GameEvent = { id: number; version: number; playerId: string } & EventDetails<string>;
/** An event as one player may see it: a secret card is null. */
export type EventView = { id: number; version: number; playerId: string } & EventDetails<string | null>;

export type DrawnCard<Shown = string> = { cardId: Shown; from: "deck" | "clearing" };

export type DrawCause = "turn" | "effect" | "time";

export type EventDetails<Shown> =
  /** The cards that pay for the next one; they go to the clearing. */
  | { type: "pay"; cards: string[] }
  | { type: "plant"; cardId: Shown; as: PlayAs; treeId: string }
  /** Planting a tree turns over the top card of the deck. */
  | { type: "reveal"; cardId: string; tense?: true }
  /**
   * The cards of one turn or one effect; "time" when the turn ran out. While it is `tense`, the next winter card is the last one.
   * `waiting` counts cards that were to be drawn after these: they are seen from the start, so that nobody can tell what comes.
   */
  | { type: "draw"; cards: Array<DrawnCard<Shown>>; cause: DrawCause; tense?: true; waiting?: number }
  /** Which cards is only known when they lay open in the clearing. */
  | { type: "cave"; count: number; from: "hand" | "clearing"; cards?: string[] }
  /** The clearing was full at the end of a turn. */
  | { type: "clear"; cards: string[] }
  /** `cards` is how many came at once; missing for one. `waiting` is as above. */
  | { type: "winter"; stage: number; cards?: number; waiting?: number };

/** Enough for whoever looks away for a while; older ones are only in the log. */
const KEPT = 60;

export function record(state: GameState, details: EventDetails<string>): void {
  const events = state.events ?? [];
  const last = events.at(-1);
  if (details.type === "winter" && last?.type === "winter" && last.version === state.version) {
    // Winter cards that lie on top of each other come as one.
    state.events = [...events.slice(0, -1), { ...last, stage: details.stage, cards: (last.cards ?? 1) + 1 }];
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
