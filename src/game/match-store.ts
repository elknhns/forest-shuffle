import { randomInt } from "node:crypto";

import type { Sql, TransactionSql } from "postgres";

import { chooseAction } from "./engine/bot";
import type { Environment } from "./engine/environment";
import { applyAction, createGame, runOutOfTime } from "./engine/engine";
import { RuleError, type GameAction, type GameState } from "./engine/state";
import { viewGame, type GameView } from "./engine/view";
import { sceneMs } from "./scene-time";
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
  /** Begins the game of a waiting room once everybody in it is ready; otherwise nothing happens. */
  startIfReady(inviteCode: string): Promise<void>;
  act(input: { inviteCode: string; userId: string; expectedVersion: number; action: GameAction }): Promise<GameView>;
}

type GameRow = {
  id: string;
  host_user_id: string;
  status: TableStatus;
  expansions: unknown;
  state: GameState | null;
  turn_seconds: number | null;
  show_points: boolean;
  environment: Environment;
  /** Measured by the clock of the database, which also set the end of the turn. */
  seconds_left: number | null;
  /** How long ago the last move was made. */
  seconds_since: number;
  /** Whether the server has to play this turn. */
  bot_turn: boolean;
};
type SeatRow = { id: string; user_id: string | null; display_name: string; is_bot: boolean; is_ready: boolean };

export class PostgresMatchStore implements MatchStore {
  constructor(private readonly sql: Sql) {}

  async find(inviteCode: string, userId: string | null): Promise<Match | null> {
    let game = await this.read(inviteCode);
    if (game && isOverdue(game)) {
      await this.endOverdueTurn(inviteCode);
      game = await this.read(inviteCode);
    } else if (game && isBotReady(game)) {
      await this.playForBot(inviteCode);
      game = await this.read(inviteCode);
    }
    if (!game) {
      return null;
    }

    const seat = userId ? (await findSeats(this.sql, game.id)).find(({ user_id }) => user_id === userId) : undefined;
    return {
      status: game.status,
      isHost: userId !== null && game.host_user_id === userId,
      isMember: seat !== undefined,
      view: seat && game.state ? viewGame(game.state, seat.id, { turnSecondsLeft: game.seconds_left, showPoints: game.show_points }) : null
    };
  }

  private async read(inviteCode: string): Promise<GameRow | undefined> {
    const [game] = await selectGame(this.sql, inviteCode);
    return game;
  }

  /** Nothing runs in the background: whoever looks at a game first notices that a turn is over. */
  private async endOverdueTurn(inviteCode: string): Promise<void> {
    await this.sql.begin(async (transaction) => {
      const game = await lockGame(transaction, inviteCode);
      // Somebody else may have been faster.
      if (game.state && isOverdue(game)) {
        const actorId = game.state.players[game.state.currentPlayer].id;
        await saveGame(transaction, game, actorId, runOutOfTime(game.state), "timed-out", {});
      }
    });
  }

  /** One move at a time, so everybody can watch each of them. Like an overdue turn, whoever looks first sets it off. */
  private async playForBot(inviteCode: string): Promise<void> {
    await this.sql.begin(async (transaction) => {
      const game = await lockGame(transaction, inviteCode);
      if (game.state && isBotReady(game)) {
        const botId = game.state.players[game.state.currentPlayer].id;
        const { state, action } = moveOfBot(game.state, botId);
        await saveGame(transaction, game, botId, state, action?.type ?? "timed-out", action ?? {});
      }
    });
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
        -- A bot only plays while somebody looks, so its turn calls everybody back.
        (games.status = 'active' AND (games.current_player_id = mine.id OR EXISTS (
          SELECT 1 FROM game_players AS bot WHERE bot.id = games.current_player_id AND bot.is_bot
        ))) AS your_turn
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

  async startIfReady(inviteCode: string): Promise<void> {
    await this.sql.begin(async (transaction) => {
      // Whoever was ready at the same time waits here, and then finds the game already started.
      const game = await lockGame(transaction, inviteCode);
      const seats = await findSeats(transaction, game.id);
      if (game.status !== "waiting" || parseStoredExpansions(game.expansions).length > 0 || !isEverybodyReady(seats)) {
        return;
      }
      const state = createGame(seats.map(({ id, display_name, is_bot }) => ({ id, name: display_name, isBot: is_bot })), randomInt, game.environment);
      const host = seats.find(({ user_id }) => user_id === game.host_user_id) ?? seats[0];
      // The initial state makes the later actions replayable.
      await saveGame(transaction, game, host.id, state, "started", state);
    });
  }

  async act(input: { inviteCode: string; userId: string; expectedVersion: number; action: GameAction }): Promise<GameView> {
    const known = await this.read(input.inviteCode);
    if (known && isOverdue(known)) {
      await this.endOverdueTurn(input.inviteCode);
    }

    return this.sql.begin(async (transaction) => {
      const game = await lockGame(transaction, input.inviteCode);
      const seat = (await findSeats(transaction, game.id)).find(({ user_id }) => user_id === input.userId);
      if (!seat) {
        throw new RuleError("You are not playing at this table");
      }
      if (!game.state) {
        throw new RuleError("This game has not started yet");
      }
      // Several players may decide about their first cards at the same time, and none of them changes what the others see.
      const choosesHand = input.action.type === "redraw" || input.action.type === "keep";
      if (game.state.version !== input.expectedVersion && !choosesHand) {
        throw new StaleGameError("The game moved on. Look at the table again and retry.");
      }

      const state = applyAction(game.state, seat.id, input.action);
      const secondsLeft = await saveGame(transaction, game, seat.id, state, input.action.type, input.action);
      return viewGame(state, seat.id, { turnSecondsLeft: secondsLeft, showPoints: game.show_points });
    });
  }
}

const FEWEST_PLAYERS = 2;

/** Bots never keep anybody waiting. */
export function isEverybodyReady(seats: Array<Pick<SeatRow, "is_bot" | "is_ready">>): boolean {
  return seats.length >= FEWEST_PLAYERS && seats.every(({ is_bot, is_ready }) => is_bot || is_ready);
}

function isOverdue(game: GameRow): boolean {
  return game.status === "active" && game.seconds_left !== null && game.seconds_left <= 0;
}

/** After everybody has watched the last move, a bot takes this long to think. */
const BOT_SECONDS = 1;

export function isBotReady({ status, state, bot_turn, seconds_since }: Pick<GameRow, "status" | "state" | "bot_turn" | "seconds_since">): boolean {
  return status === "active" && state !== null && bot_turn && !state.choosing?.length && seconds_since >= sceneSeconds(state) + BOT_SECONDS;
}

/** A game never gets stuck on a bot: should it ever choose something impossible, its turn simply passes. */
export function moveOfBot(state: GameState, botId: string, choose = chooseAction): { state: GameState; action: GameAction | null } {
  try {
    const action = choose(viewGame(state, botId));
    return { state: applyAction(state, botId, action), action };
  } catch (error) {
    console.error("A bot could not move", error);
    return { state: runOutOfTime(state), action: null };
  }
}

function selectGame(sql: Sql | TransactionSql, inviteCode: string, lock = false): Promise<GameRow[]> {
  // clock_timestamp() moves on while a transaction waits for its lock; now() does not.
  return sql<GameRow[]>`
    SELECT
      id, host_user_id, status, expansions, state, turn_seconds, show_points, environment,
      EXTRACT(EPOCH FROM turn_ends_at - clock_timestamp())::float8 AS seconds_left,
      EXTRACT(EPOCH FROM clock_timestamp() - updated_at)::float8 AS seconds_since,
      EXISTS (SELECT 1 FROM game_players WHERE id = games.current_player_id AND is_bot) AS bot_turn
    FROM games
    WHERE invite_code = ${inviteCode.toUpperCase()}
    ${lock ? sql`FOR UPDATE` : sql``}
  `;
}

async function lockGame(transaction: TransactionSql, inviteCode: string): Promise<GameRow> {
  const [game] = await selectGame(transaction, inviteCode, true);
  if (!game) {
    throw new RuleError("This table does not exist");
  }
  return game;
}

function findSeats(sql: Sql | TransactionSql, gameId: string): Promise<SeatRow[]> {
  return sql<SeatRow[]>`
    SELECT id, user_id, display_name, is_bot, is_ready
    FROM game_players
    WHERE game_id = ${gameId}
    ORDER BY seat
  `;
}

/** It takes a moment until every browser has heard of a move. */
const NEWS_SECONDS = 1;

/** Nobody can play while everybody watches what just happened, so that time is not theirs. */
export function sceneSeconds(state: GameState): number {
  const news = (state.events ?? []).filter(({ version }) => version === state.version);
  return news.length === 0 ? 0 : NEWS_SECONDS + news.reduce((sum, event) => sum + sceneMs(event, false), 0) / 1000;
}

/** To decide about a first hand without a tree, also in games without a limit. */
const CHOICE_SECONDS = 20;

type TurnTime = { limit: number | null; left: number | null; active: boolean; turn: "first" | "same" | "next"; /** What there is to watch first. */ scenes: number };

/** The clock starts again with every turn, not with every move. */
export function secondsForTurn({ limit, left, active, turn, scenes }: TurnTime): number | null {
  if (limit === null || !active) {
    return null;
  }
  return (turn === "same" ? (left ?? limit) : limit) + scenes;
}

/** Returns the seconds left for the current turn, or null without a limit. */
async function saveGame(
  transaction: TransactionSql,
  game: GameRow,
  actorId: string,
  state: GameState,
  eventType: string,
  payload: GameState | GameAction | Record<string, never>
): Promise<number | null> {
  const isChoosing = Boolean(state.choosing?.length);
  /** The first turn begins once everybody has chosen. */
  const begins = !isChoosing && Boolean(game.state?.choosing?.length);
  const turn = game.state === null ? "first" : begins || game.state.turn !== state.turn ? "next" : "same";
  const nextId = state.players[state.currentPlayer].id;
  const [next] = await transaction<Array<{ is_bot: boolean }>>`SELECT is_bot FROM game_players WHERE id = ${nextId}`;
  // A bot is never late, however long nobody looks at the game.
  const secondsLeft = secondsForTurn({ limit: isChoosing ? CHOICE_SECONDS : next?.is_bot ? null : game.turn_seconds, left: game.seconds_left, active: state.status === "active", turn, scenes: sceneSeconds(state) });
  await transaction`
    UPDATE games
    SET state = ${transaction.json(state)},
        status = ${state.status},
        version = ${state.version},
        turn = ${state.turn},
        current_player_id = ${nextId},
        turn_ends_at = clock_timestamp() + ${secondsLeft}::float8 * interval '1 second',
        updated_at = now()
    WHERE id = ${game.id}
  `;
  await transaction`
    INSERT INTO game_events (game_id, version, actor_player_id, event_type, payload)
    VALUES (${game.id}, ${state.version}, ${actorId}, ${eventType}, ${transaction.json(payload)})
  `;
  return secondsLeft;
}
