import { NextResponse } from "next/server";

import { getCurrentUser } from "../../../../auth/server";
import { getMatchStore, getTableStore } from "../../../../game/server";

/** The names of those who are ready, and how many players the room has. */
export type Rematch = { ready: string[]; players: number };

/** Tells the players of a finished game whether some of them already wait to play again. */
export async function GET(_request: Request, { params }: { params: Promise<{ inviteCode: string }> }): Promise<NextResponse> {
  const user = await getCurrentUser();
  const { inviteCode } = await params;
  const match = user ? await getMatchStore().find(inviteCode, user.id) : null;
  if (!match?.isMember) {
    return NextResponse.json({ error: "You did not play at this table" }, { status: 404 });
  }
  const room = await getTableStore().findRematch(inviteCode);
  const answer: Rematch | null = room && { ready: room.players.filter(({ isReady, isBot }) => isReady && !isBot).map(({ name }) => name), players: room.players.filter(({ isBot }) => !isBot).length };
  return NextResponse.json({ room: answer });
}
