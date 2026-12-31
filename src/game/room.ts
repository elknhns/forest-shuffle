import { FIRST_ENVIRONMENT, type Environment } from "./engine/environment";

export type ExpansionId = "alpine" | "woodland-edge" | "exploration";

export type RoomSettings = {
  maxPlayers: 2 | 3 | 4 | 5;
  expansions: ExpansionId[];
  visibility: "public" | "private";
  /** How long a turn may take; null for no limit. */
  turnSeconds: number | null;
  /** Whether everybody's points are visible during the game. */
  showPoints: boolean;
  /** Where the forests stand. */
  environment: Environment;
};

export const playerCounts = [2, 3, 4, 5] as const;

/** Short limits for a game together, long ones for a game that lasts days. */
export const turnLimits: ReadonlyArray<{ seconds: number | null; label: string }> = [
  { seconds: null, label: "No limit" },
  { seconds: 60, label: "1 minute" },
  { seconds: 180, label: "3 minutes" },
  { seconds: 600, label: "10 minutes" },
  { seconds: 86_400, label: "1 day" },
  { seconds: 259_200, label: "3 days" }
];

/** A new room is open to whoever gets the link; the host changes the rest while waiting. */
export const defaultSettings: RoomSettings = { maxPlayers: 5, expansions: [], visibility: "private", turnSeconds: null, showPoints: true, environment: FIRST_ENVIRONMENT };
