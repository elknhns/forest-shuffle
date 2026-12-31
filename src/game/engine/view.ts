import { scorePlayers, type ScoreGroup } from "./scoring";
import type { ForestTree, GameState, LogEntry } from "./state";
import { FIRST_ENVIRONMENT, type Environment } from "./environment";
import type { Tag } from "./cards";
import { viewEvents, type EventView } from "./events";

/** A sapling's card stays hidden, so its `cardId` is null for everyone. */
export type TreeView = Omit<ForestTree, "cardId" | "sapling"> & { cardId: string | null };

export type PlayerView = {
  id: string;
  name: string;
  handCount: number;
  caveCount: number;
  forest: TreeView[];
  /** Null while points are hidden; where they come from is only told after the game. */
  score: { total: number; groups: Record<ScoreGroup, number> | null } | null;
};

export type PendingDecision =
  | { type: "draw-second" }
  | { type: "raccoon" }
  | { type: "play"; reason: "mole" | "free"; tag: Tag | null; many: boolean };

/** Everything one player may see. The deck order and other hands never leave the server. */
export type GameView = {
  version: number;
  status: GameState["status"];
  environment: Environment;
  turn: number;
  viewerId: string | null;
  currentPlayerId: string;
  players: PlayerView[];
  hand: string[];
  clearing: string[];
  deckCount: number;
  winterCards: number;
  extraTurns: number;
  pending: PendingDecision | null;
  /** Who still decides about their first hand; until then it is nobody's turn. */
  choosing: string[];
  /** Cards that this player may not see are null. */
  log: LogEntry[];
  /** The latest moves, oldest first, for everybody to watch. */
  events: EventView[];
  /** Seconds the current player has left when this view was made; null without a limit. */
  turnSecondsLeft: number | null;
};

type ViewOptions = { turnSecondsLeft?: number | null; showPoints?: boolean };

export function viewGame(state: GameState, viewerId: string | null, { turnSecondsLeft = null, showPoints = true }: ViewOptions = {}): GameView {
  const finished = state.status === "finished";
  const scores = scorePlayers(state.players.map(({ forest, cave }) => ({ forest, caveCount: cave.length })));

  return {
    version: state.version,
    status: state.status,
    environment: state.environment ?? FIRST_ENVIRONMENT,
    turn: state.turn,
    viewerId,
    currentPlayerId: state.players[state.currentPlayer].id,
    players: state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      handCount: player.hand.length,
      caveCount: player.cave.length,
      forest: player.forest.map(({ id, cardId, sapling, slots, spot }, index) => ({ id, slots, spot: spot ?? index, cardId: sapling ? null : cardId })),
      score: finished || showPoints ? { total: scores[index].total, groups: finished ? scores[index].groups : null } : null
    })),
    hand: state.players.find(({ id }) => id === viewerId)?.hand ?? [],
    clearing: state.clearing,
    deckCount: state.deck.length,
    winterCards: state.winterCards,
    extraTurns: state.extraTurns,
    pending: pendingDecision(state),
    choosing: state.choosing ?? [],
    log: state.log.map(({ secret, ...entry }) => (secret && entry.playerId !== viewerId ? { ...entry, cards: entry.cards?.map(() => null) } : entry)),
    events: viewEvents(state, viewerId),
    turnSecondsLeft
  };
}

function pendingDecision(state: GameState): PendingDecision | null {
  if (state.drawing) {
    return { type: "draw-second" };
  }
  const step = state.steps[0];
  if (step?.type === "raccoon") {
    return { type: "raccoon" };
  }
  if (step?.type === "play") {
    return { type: "play", reason: step.reason, tag: step.tag ?? null, many: step.remaining === null };
  }
  return null;
}
