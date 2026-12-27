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

export type LogEntry = { version: number; playerId: string; text: string };

export type GameState = {
  rules: "base";
  status: "active" | "finished";
  version: number;
  turn: number;
  players: GamePlayer[];
  currentPlayer: number;
  deck: string[];
  clearing: string[];
  winterCards: number;
  extraTurns: number;
  /** The second card of a draw action is still to be taken. */
  drawing: boolean;
  steps: Step[];
  /** Mushrooms that were already in the forest when this turn began, with their number. */
  activeMushrooms: Partial<Record<SpeciesId, number>>;
  nextTreeId: number;
  log: LogEntry[];
  /** Missing in games from before events were kept. */
  events?: GameEvent[];
  nextEventId?: number;
  /** The first card of a turn, until the second one completes the event. */
  drawn?: DrawnCard[];
};

export type PlayAs = "tree" | "sapling" | Side;

export type GameAction =
  | { type: "draw"; source: "deck" }
  | { type: "draw"; source: "clearing"; cardId: string }
  | { type: "play"; cardId: string; as: PlayAs; treeId?: string; spot?: number; payment: string[] }
  | { type: "raccoon"; cardIds: string[] }
  | { type: "done" };

/** A rule violation whose message is safe to show to the player. */
export class RuleError extends Error {}
