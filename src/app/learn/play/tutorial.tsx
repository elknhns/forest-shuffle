"use client";

import React from "react";

import type { TableSummary } from "../../../game/table-store";
import { World } from "../../games/[inviteCode]/room";
import { useTutorial } from "./use-tutorial";

/** Only what the world needs to know. There is no such room on the server. */
const table: TableSummary = { inviteCode: "TUTORIAL", hostDisplayName: "", settings: { visibility: "private", maxPlayers: 2, expansions: [], turnSeconds: null, showPoints: true, environment: "canyon" }, players: [] };

/** A short game with a fixed deck. It is played by the real rules on the real table, but stays in this browser. */
export function Tutorial({ name }: { name: string }) {
  const { view, ...game } = useTutorial(name);
  return <World game={game} header={null} present={view} table={table} teaches user={null} />;
}
