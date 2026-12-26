import { randomInt } from "node:crypto";

import type { Sql, TransactionSql } from "postgres";

import { applyAction, createGame } from "./engine/engine";
import { RuleError, type GameAction, type GameState } from "./engine/state";
import { viewGame, type GameView } from "./engine/view";
import { parseStoredExpansions } from "./table-store";

export type TableStatus = "waiting" | "active" | "finished" | "abandoned";

export type Match = {
  status: TableStatus;
  isHost: boolean;
  isMember: boolean;
  /** Only present for members of a started game. */
  view: GameView | null;
};

export type PlayerTable = {
  inviteCode: string;
  status: "waiting" | "active";
  playerDisplayNames: string[];
  yourTurn: boolean;
};

/** The game moved on since the player's browser last loaded it. */
export class StaleGameError extends Error {}

export interface MatchStore {
  find(inviteCode: string, userId: string | null): Promise<Match | null>;
  /** Tables the player still has something to do at, so they can return without the link. */
  listUnfinished(userId: string): Promise<PlayerTable[]>;
  start(inviteCode: string, userId: string): Promise<void>;
  act(input: { inviteCode: string; userId: string; expectedVersion: number; action: GameAction }): Promise<GameView>;
}

type GameRow = {
  id: string;
  host_user_id: string;
  status: TableStatus;
  expansions: unknown;
  state: GameState | null;
};
type SeatRow = { id: string; user_id: string | null; display_name: string };

export class PostgresMatchStore implements MatchStore {
  constructor(private readonly sql: Sql) {}

  async find(inviteCode: string, userId: string | null): Promise<Match | null> {
    const [game] = await this.sql<GameRow[]>`
      SELECT id, host_user_id, status, expansions, state
      FROM games
      WHERE invite_code = ${inviteCode.toUpperCase()}
    `;
    if (!game) {
      return null;
    }

    const seat = userId ? (await findSeats(this.sql, game.id)).find(({ user_id }) => user_id === userId) : undefined;
    return {
      status: game.status,
      isHost: userId !== null && game.host_user_id === userId,
      isMember: seat !== undefined,
      view: seat && game.state ? viewGame(game.state, seat.id) : null
    };
  }

  async listUnfinished(userId: string): Promise<PlayerTable[]> {
    const rows = await this.sql<
      Array<{ invite_code: string; status: PlayerTable["status"]; player_display_names: string[]; your_turn: boolean }>
    >`
      SELECT
        games.invite_code,
        games.status,
        ARRAY(
          SELECT display_name FROM game_players WHERE game_id = games.id ORDER BY seat
        ) AS player_display_names,
        (games.status = 'active' AND games.current_player_id = mine.id) AS your_turn
      FROM game_players AS mine
      INNER JOIN games ON games.id = mine.game_id
      WHERE mine.user_id = ${userId} AND games.status IN ('waiting', 'active')
      ORDER BY your_turn DESC, games.updated_at DESC
      LIMIT 24
    `;
    return rows.map((row) => ({
      inviteCode: row.invite_code,
      status: row.status,
      playerDisplayNames: row.player_display_names,
      yourTurn: row.your_turn
    }));
  }

  async start(inviteCode: string, userId: string): Promise<void> {
    await this.sql.begin(async (transaction) => {
      const game = await lockGame(transaction, inviteCode);
      if (game.host_user_id !== userId) {
        throw new RuleError("Only the host can start this game");
      }
      if (game.status !== "waiting") {
        throw new RuleError("This game has already started");
      }
      if (parseStoredExpansions(game.expansions).length > 0) {
        throw new RuleError("Only base-game tables can be played for now");
      }

      const seats = await findSeats(transaction, game.id);
      const state = createGame(seats.map(({ id, display_name }) => ({ id, name: display_name })), randomInt);
      const host = seats.find(({ user_id }) => user_id === userId);
      if (!host) {
        throw new RuleError("The host must have a seat");
      }
      // The initial state makes the later actions replayable.
      await saveGame(transaction, game.id, host.id, state, "started", state);
    });
  }

  async act(input: { inviteCode: string; userId: string; expectedVersion: number; action: GameAction }): Promise<GameView> {
    return this.sql.begin(async (transaction) => {
      const game = await lockGame(transaction, input.inviteCode);
      const seat = (await findSeats(transaction, game.id)).find(({ user_id }) => user_id === input.userId);
      if (!seat) {
        throw new RuleError("You are not playing at this table");
      }
      if (!game.state) {
        throw new RuleError("This game has not started yet");
      }
      if (game.state.version !== input.expectedVersion) {
        throw new StaleGameError("The game moved on. Look at the table again and retry.");
      }

      const state = applyAction(game.state, seat.id, input.action);
      await saveGame(transaction, game.id, seat.id, state, input.action.type, input.action);
      return viewGame(state, seat.id);
    });
  }
}

async function lockGame(transaction: TransactionSql, inviteCode: string): Promise<GameRow> {
  const [game] = await transaction<GameRow[]>`
    SELECT id, host_user_id, status, expansions, state
    FROM games
    WHERE invite_code = ${inviteCode.toUpperCase()}
    FOR UPDATE
  `;
  if (!game) {
    throw new RuleError("This table does not exist");
  }
  return game;
}

function findSeats(sql: Sql | TransactionSql, gameId: string): Promise<SeatRow[]> {
  return sql<SeatRow[]>`
    SELECT id, user_id, display_name
    FROM game_players
    WHERE game_id = ${gameId}
    ORDER BY seat
  `;
}

async function saveGame(
  transaction: TransactionSql,
  gameId: string,
  actorId: string,
  state: GameState,
  eventType: string,
  payload: GameState | GameAction
): Promise<void> {
  await transaction`
    UPDATE games
    SET state = ${transaction.json(state)},
        status = ${state.status},
        version = ${state.version},
        turn = ${state.turn},
        current_player_id = ${state.players[state.currentPlayer].id},
        updated_at = now()
    WHERE id = ${gameId}
  `;
  await transaction`
    INSERT INTO game_events (game_id, version, actor_player_id, event_type, payload)
    VALUES (${gameId}, ${state.version}, ${actorId}, ${eventType}, ${transaction.json(payload)})
  `;
}
