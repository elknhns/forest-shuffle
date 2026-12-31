import { randomInt } from "node:crypto";

import type { Sql, TransactionSql } from "postgres";

import type { AvatarCardId } from "../avatar/cards";
import { pickBot } from "./bots";
import type { Environment } from "./engine/environment";
import type { ExpansionId, RoomSettings } from "./room";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_INVITE_CODE_ATTEMPTS = 5;
const expansionIds = ["alpine", "woodland-edge", "exploration"] as const satisfies readonly ExpansionId[];

export type TableHost = {
  id: string;
  displayName: string;
};

export type NewTable = {
  host: TableHost;
  settings: RoomSettings;
};

export type HostedTable = {
  inviteCode: string;
};

export type SeatedPlayer = { userId: string; name: string; avatarCard: AvatarCardId; isHost: boolean; isBot: boolean; /** Wants the game to start. Bots always do. */ isReady: boolean };

export type TableSummary = {
  inviteCode: string;
  hostDisplayName: string;
  settings: RoomSettings;
  /** In the order of their seats. */
  players: SeatedPlayer[];
};

export type PublicTable = TableSummary & {
  hasJoined: boolean;
};

export type JoiningPlayer = {
  id: string;
  displayName: string;
};

export interface TableStore {
  create(input: NewTable): Promise<HostedTable>;
  findByInviteCode(inviteCode: string): Promise<TableSummary | null>;
  listPublicWaiting(playerId: string | null): Promise<PublicTable[]>;
  /** `viaInvite` is set when the player opened the table's own link, which private tables require. */
  join(input: { inviteCode: string; player: JoiningPlayer; viaInvite?: boolean }): Promise<HostedTable>;
  /** Only the host can change a room, and only until the game starts. */
  updateSettings(input: { inviteCode: string; hostId: string; settings: RoomSettings }): Promise<void>;
  /** Changes the name on a player's seat while the room is waiting. */
  renamePlayer(input: { inviteCode: string; player: JoiningPlayer }): Promise<void>;
  /** Gives up a seat in a waiting room; without its host a room is closed. */
  leave(input: { inviteCode: string; playerId: string }): Promise<void>;
  /** Only the host can give an open seat to a bot, and take it back, until the game starts. */
  addBot(input: { inviteCode: string; hostId: string }): Promise<void>;
  /** Only the host can free a seat of somebody else, a bot or a player who does not come. */
  removePlayer(input: { inviteCode: string; hostId: string; playerId: string }): Promise<void>;
  /** Tells everybody in a waiting room whether this player wants the game to start. */
  setReady(input: { inviteCode: string; playerId: string; ready: boolean }): Promise<void>;
  /** Leads a player from a finished game to the room in which all of them play again, and makes that room for the first one. Whoever asks is ready. */
  rematch(input: { inviteCode: string; player: JoiningPlayer }): Promise<HostedTable>;
  /** The room in which others already wait to play again. */
  findRematch(inviteCode: string): Promise<TableSummary | null>;
}

type CreatedTableRow = {
  invite_code: string;
};

type TableSummaryRow = {
  invite_code: string;
  display_name: string;
  visibility: RoomSettings["visibility"];
  max_players: RoomSettings["maxPlayers"];
  expansions: unknown;
  turn_seconds: number | null;
  show_points: boolean;
  environment: Environment;
  players: SeatedPlayer[];
};

type PublicTableRow = TableSummaryRow & {
  has_joined: boolean;
};

type JoinableTableRow = {
  id: string;
  invite_code: string;
  status: string;
  visibility: RoomSettings["visibility"];
  max_players: number;
};

export class PostgresTableStore implements TableStore {
  constructor(private readonly sql: Sql) {}

  async create(input: NewTable): Promise<HostedTable> {
    return withInviteCode((inviteCode) =>
      this.sql.begin(async (transaction) => {
        const [game] = await transaction<CreatedTableRow[]>`
          INSERT INTO games (invite_code, host_user_id, status, visibility, max_players, expansions, turn_seconds, show_points, environment)
          VALUES (
            ${inviteCode},
            ${input.host.id},
            'waiting',
            ${input.settings.visibility},
            ${input.settings.maxPlayers},
            ${transaction.json(input.settings.expansions)},
            ${input.settings.turnSeconds},
            ${input.settings.showPoints},
            ${input.settings.environment}
          )
          RETURNING invite_code
        `;

        await transaction`
          INSERT INTO game_players (game_id, user_id, seat, display_name)
          SELECT id, ${input.host.id}, 0, ${input.host.displayName}
          FROM games
          WHERE invite_code = ${game.invite_code}
        `;

        return { inviteCode: game.invite_code };
      })
    );
  }

  async findByInviteCode(inviteCode: string): Promise<TableSummary | null> {
    const [table] = await this.sql<TableSummaryRow[]>`
      SELECT
        games.invite_code,
        users.display_name,
        games.visibility,
        games.max_players,
        games.expansions,
        games.turn_seconds,
        games.show_points,
        games.environment,
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'userId', seated.id,
            'name', game_players.display_name,
            'avatarCard', seated.avatar_card,
            'isHost', seated.id = games.host_user_id,
            'isBot', game_players.is_bot,
            'isReady', game_players.is_bot OR game_players.is_ready
          )
          ORDER BY game_players.seat
        ) AS players
      FROM games
      INNER JOIN users ON users.id = games.host_user_id
      INNER JOIN game_players ON game_players.game_id = games.id
      INNER JOIN users AS seated ON seated.id = game_players.user_id
      WHERE games.invite_code = ${inviteCode.toUpperCase()}
      GROUP BY games.id, users.display_name
    `;

    return table ? toSummary(table) : null;
  }

  async listPublicWaiting(playerId: string | null): Promise<PublicTable[]> {
    const tables = await this.sql<PublicTableRow[]>`
      SELECT
        games.invite_code,
        users.display_name,
        games.visibility,
        games.max_players,
        games.expansions,
        games.turn_seconds,
        games.show_points,
        games.environment,
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'userId', seated.id,
            'name', game_players.display_name,
            'avatarCard', seated.avatar_card,
            'isHost', seated.id = games.host_user_id,
            'isBot', game_players.is_bot,
            'isReady', game_players.is_bot OR game_players.is_ready
          )
          ORDER BY game_players.seat
        ) AS players,
        COALESCE(BOOL_OR(game_players.user_id = ${playerId}), false) AS has_joined
      FROM games
      INNER JOIN users ON users.id = games.host_user_id
      INNER JOIN game_players ON game_players.game_id = games.id
      INNER JOIN users AS seated ON seated.id = game_players.user_id
      WHERE games.status = 'waiting' AND games.visibility = 'public'
      GROUP BY games.id, users.display_name
      HAVING COUNT(game_players.id) < games.max_players
        OR BOOL_OR(game_players.user_id = ${playerId})
      ORDER BY games.created_at DESC
      LIMIT 24
    `;

    return tables.map((table) => ({ ...toSummary(table), hasJoined: table.has_joined }));
  }

  async join(input: { inviteCode: string; player: JoiningPlayer; viaInvite?: boolean }): Promise<HostedTable> {
    return this.sql.begin(async (transaction) => {
      const [table] = await transaction<JoinableTableRow[]>`
        SELECT id, invite_code, status, visibility, max_players
        FROM games
        WHERE invite_code = ${input.inviteCode.toUpperCase()}
        FOR UPDATE
      `;

      if (!table || table.status !== "waiting") {
        throw new Error("This table is no longer available");
      }

      if (table.visibility !== "public" && !input.viaInvite) {
        throw new Error("This private table can only be joined from its invite link");
      }

      const [existingPlayer] = await transaction<{ player_id: string }[]>`
        SELECT id AS player_id
        FROM game_players
        WHERE game_id = ${table.id} AND user_id = ${input.player.id}
      `;
      if (existingPlayer) {
        return { inviteCode: table.invite_code };
      }

      const [{ player_count: playerCount }] = await transaction<{ player_count: number }[]>`
        SELECT COUNT(*)::integer AS player_count
        FROM game_players
        WHERE game_id = ${table.id}
      `;
      if (playerCount >= table.max_players) {
        throw new Error("This table is already full");
      }

      await transaction`
        INSERT INTO game_players (game_id, user_id, seat, display_name)
        VALUES (${table.id}, ${input.player.id}, ${playerCount}, ${input.player.displayName})
      `;

      return { inviteCode: table.invite_code };
    });
  }

  async updateSettings({ inviteCode, hostId, settings }: { inviteCode: string; hostId: string; settings: RoomSettings }): Promise<void> {
    const updated = await this.sql`
      -- Nobody is made to play by rules that they did not agree to.
      WITH asked_again AS (
        UPDATE game_players
        SET is_ready = false
        FROM games
        WHERE games.id = game_players.game_id
          AND games.invite_code = ${inviteCode.toUpperCase()}
          AND games.host_user_id = ${hostId}
          AND games.status = 'waiting'
      )
      UPDATE games
      SET visibility = ${settings.visibility},
          max_players = ${settings.maxPlayers},
          expansions = ${this.sql.json(settings.expansions)},
          turn_seconds = ${settings.turnSeconds},
          show_points = ${settings.showPoints},
          environment = ${settings.environment},
          updated_at = now()
      WHERE invite_code = ${inviteCode.toUpperCase()}
        AND host_user_id = ${hostId}
        AND status = 'waiting'
        AND (SELECT COUNT(*) FROM game_players WHERE game_id = games.id) <= ${settings.maxPlayers}
    `;
    if (updated.count === 0) {
      throw new Error("These settings can no longer be changed");
    }
  }

  async renamePlayer({ inviteCode, player }: { inviteCode: string; player: JoiningPlayer }): Promise<void> {
    await this.sql`
      UPDATE game_players
      SET display_name = ${player.displayName}
      FROM games
      WHERE games.id = game_players.game_id
        AND games.invite_code = ${inviteCode.toUpperCase()}
        AND games.status = 'waiting'
        AND game_players.user_id = ${player.id}
    `;
  }

  async leave({ inviteCode, playerId }: { inviteCode: string; playerId: string }): Promise<void> {
    await this.sql.begin(async (transaction) => {
      const [game] = await transaction<Array<{ id: string; host_user_id: string; status: string }>>`
        SELECT id, host_user_id, status
        FROM games
        WHERE invite_code = ${inviteCode.toUpperCase()}
        FOR UPDATE
      `;
      if (game?.status !== "waiting") {
        throw new Error("This game has already started");
      }
      if (game.host_user_id === playerId) {
        await transaction`UPDATE games SET status = 'abandoned', updated_at = now() WHERE id = ${game.id}`;
        return;
      }
      await vacateSeat(transaction, game.id, playerId);
    });
  }

  async addBot({ inviteCode, hostId }: { inviteCode: string; hostId: string }): Promise<void> {
    await this.sql.begin(async (transaction) => {
      const game = await lockWaitingRoom(transaction, inviteCode, hostId);
      const seated = await transaction<Array<{ name: string; avatarCard: AvatarCardId }>>`
        SELECT game_players.display_name AS name, users.avatar_card AS "avatarCard"
        FROM game_players
        INNER JOIN users ON users.id = game_players.user_id
        WHERE game_players.game_id = ${game.id}
      `;
      if (seated.length >= game.max_players) {
        throw new Error("This table is already full");
      }
      const bot = pickBot([...seated], randomInt);
      await transaction`
        WITH bot AS (
          INSERT INTO users (display_name, avatar_card) VALUES (${bot.name}, ${bot.avatarCard}) RETURNING id
        )
        INSERT INTO game_players (game_id, user_id, seat, display_name, is_bot)
        SELECT ${game.id}, bot.id, ${seated.length}, ${bot.name}, true FROM bot
      `;
      // A bot is ready at once. The game must not begin before the host has added all of them.
      await transaction`UPDATE game_players SET is_ready = false WHERE game_id = ${game.id}`;
    });
  }

  async removePlayer({ inviteCode, hostId, playerId }: { inviteCode: string; hostId: string; playerId: string }): Promise<void> {
    if (playerId === hostId) {
      throw new Error("The host closes the room instead");
    }
    await this.sql.begin(async (transaction) => {
      const game = await lockWaitingRoom(transaction, inviteCode, hostId);
      const [seat] = await transaction<Array<{ is_bot: boolean }>>`SELECT is_bot FROM game_players WHERE game_id = ${game.id} AND user_id = ${playerId}`;
      if (seat) {
        await vacateSeat(transaction, game.id, playerId);
      }
      if (seat?.is_bot) {
        await transaction`DELETE FROM users WHERE id = ${playerId}`;
      }
    });
  }

  async setReady({ inviteCode, playerId, ready }: { inviteCode: string; playerId: string; ready: boolean }): Promise<void> {
    await this.sql`
      UPDATE game_players
      SET is_ready = ${ready}
      FROM games
      WHERE games.id = game_players.game_id
        AND games.invite_code = ${inviteCode.toUpperCase()}
        AND games.status = 'waiting'
        AND game_players.user_id = ${playerId}
    `;
  }

  async rematch({ inviteCode, player }: { inviteCode: string; player: JoiningPlayer }): Promise<HostedTable> {
    return withInviteCode((nextCode) =>
      this.sql.begin(async (transaction) => {
        // The finished game is locked, so two players who press at the same time still end up in one room.
        const [finished] = await transaction<Array<{ id: string }>>`
          SELECT games.id
          FROM games
          INNER JOIN game_players ON game_players.game_id = games.id AND game_players.user_id = ${player.id}
          WHERE games.invite_code = ${inviteCode.toUpperCase()} AND games.status = 'finished'
          FOR UPDATE OF games
        `;
        if (!finished) {
          throw new Error("Only the players of a finished game can play it again");
        }
        const [waiting] = await transaction<Array<JoinableTableRow>>`
          SELECT id, invite_code, status, visibility, max_players
          FROM games
          WHERE rematch_of = ${finished.id} AND status <> 'abandoned'
          FOR UPDATE
        `;
        if (waiting) {
          await takeSeatAgain(transaction, waiting, player);
          return { inviteCode: waiting.invite_code };
        }

        const [next] = await transaction<Array<{ id: string }>>`
          INSERT INTO games (invite_code, host_user_id, status, visibility, max_players, expansions, turn_seconds, show_points, environment, rematch_of)
          SELECT ${nextCode}, ${player.id}, 'waiting', visibility, max_players, expansions, turn_seconds, show_points, environment, id
          FROM games
          WHERE id = ${finished.id}
          RETURNING id
        `;
        await transaction`
          INSERT INTO game_players (game_id, user_id, seat, display_name, is_ready)
          SELECT ${next.id}, user_id, seat, display_name, user_id = ${player.id}
          FROM game_players
          WHERE game_id = ${finished.id} AND NOT is_bot
        `;
        // Every bot belongs to one game only, so that it can be removed together with its seat.
        const bots = await transaction<Array<{ seat: number; display_name: string; avatar_card: AvatarCardId }>>`
          SELECT game_players.seat, game_players.display_name, users.avatar_card
          FROM game_players
          INNER JOIN users ON users.id = game_players.user_id
          WHERE game_players.game_id = ${finished.id} AND game_players.is_bot
        `;
        for (const bot of bots) {
          await transaction`
            WITH twin AS (
              INSERT INTO users (display_name, avatar_card) VALUES (${bot.display_name}, ${bot.avatar_card}) RETURNING id
            )
            INSERT INTO game_players (game_id, user_id, seat, display_name, is_bot)
            SELECT ${next.id}, twin.id, ${bot.seat}, ${bot.display_name}, true FROM twin
          `;
        }
        return { inviteCode: nextCode };
      })
    );
  }

  async findRematch(inviteCode: string): Promise<TableSummary | null> {
    const [next] = await this.sql<CreatedTableRow[]>`
      SELECT next.invite_code
      FROM games AS next
      INNER JOIN games AS finished ON finished.id = next.rematch_of
      WHERE finished.invite_code = ${inviteCode.toUpperCase()} AND next.status = 'waiting'
    `;
    return next ? this.findByInviteCode(next.invite_code) : null;
  }
}

/** Codes are drawn at random, so one may be taken already. */
async function withInviteCode(make: (inviteCode: string) => Promise<HostedTable>): Promise<HostedTable> {
  for (let attempt = 0; attempt < MAX_INVITE_CODE_ATTEMPTS; attempt += 1) {
    try {
      return await make(createInviteCode());
    } catch (error) {
      if (!isInviteCodeCollision(error)) {
        throw error;
      }
    }
  }
  throw new Error("Unable to create a unique table code. Please try again.");
}

/** Everybody has a seat in the next room from the start; only whoever left it needs a new one. */
async function takeSeatAgain(transaction: TransactionSql, room: JoinableTableRow, player: JoiningPlayer): Promise<void> {
  if (room.status !== "waiting") {
    return;
  }
  const seated = await transaction`UPDATE game_players SET is_ready = true WHERE game_id = ${room.id} AND user_id = ${player.id}`;
  if (seated.count === 0) {
    await transaction`
      INSERT INTO game_players (game_id, user_id, seat, display_name, is_ready)
      SELECT ${room.id}, ${player.id}, COUNT(*), ${player.displayName}, true
      FROM game_players
      WHERE game_id = ${room.id}
      HAVING COUNT(*) < ${room.max_players}
    `;
  }
}

async function lockWaitingRoom(transaction: TransactionSql, inviteCode: string, hostId: string): Promise<{ id: string; max_players: number }> {
  const [game] = await transaction<Array<{ id: string; max_players: number }>>`
    SELECT id, max_players
    FROM games
    WHERE invite_code = ${inviteCode.toUpperCase()} AND host_user_id = ${hostId} AND status = 'waiting'
    FOR UPDATE
  `;
  if (!game) {
    throw new Error("Only the host can change the seats, and only before the game starts");
  }
  return game;
}

async function vacateSeat(transaction: TransactionSql, gameId: string, userId: string): Promise<void> {
  const [left] = await transaction<Array<{ seat: number }>>`
    DELETE FROM game_players WHERE game_id = ${gameId} AND user_id = ${userId} RETURNING seat
  `;
  if (left) {
    // Seats are given out by counting players, so no gap may stay behind. One by one, because a seat is unique.
    const behind = await transaction<Array<{ id: string }>>`
      SELECT id FROM game_players WHERE game_id = ${gameId} AND seat > ${left.seat} ORDER BY seat
    `;
    for (const { id } of behind) {
      await transaction`UPDATE game_players SET seat = seat - 1 WHERE id = ${id}`;
    }
  }
}

function toSummary(table: TableSummaryRow): TableSummary {
  return {
    inviteCode: table.invite_code,
    hostDisplayName: table.players.find(({ isHost }) => isHost)?.name ?? table.display_name,
    settings: {
      visibility: table.visibility,
      maxPlayers: table.max_players,
      expansions: parseStoredExpansions(table.expansions),
      turnSeconds: table.turn_seconds,
      showPoints: table.show_points,
      environment: table.environment
    },
    players: table.players
  };
}

function createInviteCode(): string {
  return Array.from(
    { length: 6 },
    () => INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]
  ).join("");
}

function isInviteCodeCollision(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export function parseStoredExpansions(value: unknown): ExpansionId[] {
  const parsed = typeof value === "string" ? parseJson(value) : value;
  return Array.isArray(parsed) ? parsed.filter(isExpansionId) : [];
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function isExpansionId(value: unknown): value is ExpansionId {
  return typeof value === "string" && expansionIds.includes(value as ExpansionId);
}
