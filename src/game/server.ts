import postgres, { type Sql } from "postgres";

import { PostgresMatchStore, type MatchStore } from "./match-store";
import { PostgresTableStore, type TableStore } from "./table-store";

let sql: Sql | undefined;

function getSql(): Sql {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL must be configured before tables can be hosted");
  }

  sql ??= postgres(databaseUrl, { prepare: false });
  return sql;
}

export function getTableStore(): TableStore {
  return new PostgresTableStore(getSql());
}

export function getMatchStore(): MatchStore {
  return new PostgresMatchStore(getSql());
}
