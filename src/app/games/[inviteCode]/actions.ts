"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthService, getCurrentUser, getOrCreateUser } from "../../../auth/server";
import { RuleError } from "../../../game/engine/state";
import { parseRoomSettings } from "../../../game/room-settings";
import { getMatchStore, getTableStore } from "../../../game/server";

// Every action ends on the room's page, which shows the current situation
// when somebody else took the last seat or the game has already begun.

const pathOf = (inviteCode: string) => `/games/${encodeURIComponent(inviteCode)}`;

/** What went wrong, in words for the player; null when all is well. */
export type Problem = string | null;

export async function joinFromInvite(inviteCode: string, _previous: Problem, formData: FormData): Promise<Problem> {
  const user = await getOrCreateUser();
  let { displayName } = user;
  const wanted = String(formData.get("displayName") ?? "").trim();
  if (user.isGuest && wanted !== "") {
    try {
      displayName = await getAuthService().rename(user.id, wanted);
    } catch (error) {
      return explain(error, "That name could not be used. Try another one.");
    }
  }

  try {
    await getTableStore().join({ inviteCode, player: { id: user.id, displayName }, viaInvite: true });
  } catch (error) {
    console.error("Joining a room failed", error);
  }
  redirect(pathOf(inviteCode));
}

/** Only guests: the name of an account belongs to more than this room. */
export async function renameGuest(inviteCode: string, _previous: Problem, formData: FormData): Promise<Problem> {
  const user = await getCurrentUser();
  if (!user?.isGuest) {
    return "Only guests can change their name here";
  }
  try {
    const displayName = await getAuthService().rename(user.id, String(formData.get("displayName") ?? ""));
    await getTableStore().renamePlayer({ inviteCode, player: { id: user.id, displayName } });
  } catch (error) {
    return explain(error, "That name could not be saved. Try again.");
  }
  revalidatePath(pathOf(inviteCode));
  return null;
}

export async function updateSettings(inviteCode: string, formData: FormData): Promise<Problem> {
  const user = await getCurrentUser();
  if (!user) {
    return "Your session has ended. Open the room again.";
  }
  try {
    await getTableStore().updateSettings({ inviteCode, hostId: user.id, settings: parseRoomSettings(formData) });
  } catch (error) {
    console.error("Changing the settings of a room failed", error);
    return "The settings could not be changed. Reload the page to see the current ones.";
  } finally {
    revalidatePath(pathOf(inviteCode));
  }
  return null;
}

export async function addBot(inviteCode: string): Promise<void> {
  await changeSeats(inviteCode, (hostId) => getTableStore().addBot({ inviteCode, hostId }));
}

export async function removeBot(inviteCode: string, botId: string): Promise<void> {
  await changeSeats(inviteCode, (hostId) => getTableStore().removeBot({ inviteCode, hostId, botId }));
}

async function changeSeats(inviteCode: string, change: (hostId: string) => Promise<void>): Promise<void> {
  const user = await getCurrentUser();
  try {
    if (user) {
      await change(user.id);
    }
  } catch (error) {
    // The page then shows who took the seat, or that the game has begun.
    console.error("Changing the seats of a room failed", error);
  }
  revalidatePath(pathOf(inviteCode));
}

export async function leaveRoom(inviteCode: string): Promise<void> {
  const user = await getCurrentUser();
  try {
    if (user) {
      await getTableStore().leave({ inviteCode, playerId: user.id });
    }
  } catch (error) {
    console.error("Leaving a room failed", error);
    redirect(pathOf(inviteCode));
  }
  redirect("/games");
}

export async function startMatch(inviteCode: string): Promise<void> {
  const user = await getCurrentUser();
  try {
    if (user) {
      await getMatchStore().start(inviteCode, user.id);
    }
  } catch (error) {
    console.error("Starting a game failed", error);
  }
  redirect(pathOf(inviteCode));
}

function explain(error: unknown, otherwise: string): string {
  if (error instanceof RuleError || (error instanceof Error && error.message.startsWith("Display name"))) {
    return error.message;
  }
  console.error(otherwise, error);
  return otherwise;
}
