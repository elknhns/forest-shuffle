"use server";

import { redirect } from "next/navigation";

import { getCurrentUser } from "../../../auth/server";
import { getMatchStore, getTableStore } from "../../../game/server";

// Both actions return to the table page, which shows the current situation
// when somebody else took the last seat or the game has already begun.

export async function joinFromInvite(inviteCode: string): Promise<void> {
  const tablePath = `/games/${encodeURIComponent(inviteCode)}`;
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(tablePath)}`);
  }

  try {
    await getTableStore().join({
      inviteCode,
      player: { id: user.id, displayName: user.displayName },
      viaInvite: true
    });
  } catch (error) {
    console.error("Joining a table failed", error);
  }
  redirect(tablePath);
}

export async function startMatch(inviteCode: string): Promise<void> {
  const tablePath = `/games/${encodeURIComponent(inviteCode)}`;
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(tablePath)}`);
  }

  try {
    await getMatchStore().start(inviteCode, user.id);
  } catch (error) {
    console.error("Starting a game failed", error);
  }
  redirect(tablePath);
}
