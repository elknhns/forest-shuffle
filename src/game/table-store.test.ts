import { describe, expect, it, vi } from "vitest";

import { PostgresTableStore, parseStoredExpansions } from "./table-store";

describe("stored table settings", () => {
  it("reads a legacy JSON-string expansion list as expansion IDs", () => {
    expect(parseStoredExpansions('["alpine", "exploration"]')).toEqual(["alpine", "exploration"]);
  });

  it("includes lobby player display names in invite-code table summaries", async () => {
    const players = [
      { userId: "user-1", name: "Moss", avatarCard: "birch", isHost: true },
      { userId: "user-2", name: "Fern", avatarCard: "oak", isHost: false }
    ];
    const sql = vi.fn().mockResolvedValue([
      {
        invite_code: "MOSS42",
        display_name: "Moss",
        visibility: "public",
        max_players: 3,
        expansions: ["alpine"],
        turn_seconds: 180,
        show_points: false,
        environment: "meadow",
        players
      }
    ]);
    const store = new PostgresTableStore(sql as never);

    await expect(store.findByInviteCode("moss42")).resolves.toEqual({
      inviteCode: "MOSS42",
      hostDisplayName: "Moss",
      players,
      settings: { visibility: "public", maxPlayers: 3, expansions: ["alpine"], turnSeconds: 180, showPoints: false, environment: "meadow" }
    });
  });
});
