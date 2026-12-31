import type { Environment } from "./environment";
import type { Ability, Side, SpeciesId, Tag } from "./cards";
import type { DrawnCard, GameEvent } from "./events";

export const HAND_LIMIT = 10;
export const CLEARING_LIMIT = 10;
export const STARTING_HAND = 6;

/** A tree or sapling in a forest. `id` is opaque so that it never reveals a sapling's hidden card. */
export type ForestTree = {
  id: string;
  cardId: string;
  sapling: boolean;
  /** Where it stands; games from before players could choose have none and follow the order of planting. */
  spot?: number;
  slots: Record<Side, string[]>;
};

export type GamePlayer = {
  id: string;
  name: string;
  hand: string[];
  forest: ForestTree[];
  cave: string[];
};

/** Work still to be resolved in the current turn, front first. */
export type Step =
  | { type: "reveal" }
  | { type: "ability"; ability: Ability }
  | { type: "raccoon" }
  | {
      /** Playing additional cards. Their own steps wait in `deferred` until the player is done. */
      type: "play";
      reason: "mole" | "free";
      tag?: Tag;
      remaining: number | null;
      deferred: Step[];
    };

/** The cards that a line of the log is about; a null is one that nobody may know. */
export type LoggedCards = {
  cards?: Array<string | null>;
  /** Only the player themself may see them. */
  secret?: boolean;
  /** How the card was played, if it was. */
  as?: PlayAs;
};
/** Entries from before cards were shown have only their text. */
export type LogEntry = { version: number; playerId: string; text: string } & LoggedCards;

export type GameState = {
  rules: "base";
  /** Missing in games from before there was a choice. */
  environment?: Environment;
  status: "active" | "finished";
  version: number;
  turn: number;
  players: GamePlayer[];
  currentPlayer: number;
  deck: string[];
  clearing: string[];
  winterCards: number;
  extraTurns: number;
  /** The player took their first card; the second one is still to come. */
  drawing: boolean;
  steps: Step[];
  /** Mushrooms that were already in the forest when this turn began, with their number. */
  activeMushrooms: Partial<Record<SpeciesId, number>>;
  nextTreeId: number;
  log: LogEntry[];
  /** Missing in games from before events were kept. */
  events?: GameEvent[];
  nextEventId?: number;
  /** The first card of a turn in games from when both cards were one event. */
  drawn?: DrawnCard[];
  /** Players without a tree in their first hand who may still swap it. Nobody plays before all of them have chosen. */
  choosing?: string[];
  /** How many cards were turned over since one last kept everybody waiting, once two winter cards are out. */
  calm?: number;
};

export type PlayAs = "tree" | "sapling" | Side;

export type GameAction =
  /** What the player takes now, "deck" or a card of the clearing: one card, or both of this turn. */
  | { type: "draw"; from: string[] }
  /** Before the first turn, for a hand without a tree: six new cards, or the same ones. */
  | { type: "redraw" }
  | { type: "keep" }
  | { type: "play"; cardId: string; as: PlayAs; treeId?: string; spot?: number; payment: string[] }
  | { type: "raccoon"; cardIds: string[] }
  | { type: "done" };

/** How many cards a player takes when they draw: two, unless there is less room or less to take. */
export function drawCount({ held, open, drawing }: { held: number; /** In the deck and the clearing together. */ open: number; drawing: boolean }): number {
  return Math.min(drawing ? 1 : 2, HAND_LIMIT - held, Math.max(1, open));
}

/** A rule violation whose message is safe to show to the player. */
export class RuleError extends Error {}
