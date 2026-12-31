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

/** A bot, or somebody who does not come. The others may all be ready by now. */
export async function removePlayer(inviteCode: string, playerId: string): Promise<void> {
  await changeSeats(inviteCode, async (hostId) => {
    await getTableStore().removePlayer({ inviteCode, hostId, playerId });
    await getMatchStore().startIfReady(inviteCode);
  });
}

/** The last one who is ready starts the game. */
export async function setReady(inviteCode: string, ready: boolean): Promise<void> {
  await changeSeats(inviteCode, async (playerId) => {
    await getTableStore().setReady({ inviteCode, playerId, ready });
    await getMatchStore().startIfReady(inviteCode);
  });
}

/** From a finished game to the room in which the same players go on. */
export async function playAgain(inviteCode: string): Promise<void> {
  const user = await getCurrentUser();
  let next = inviteCode;
  try {
    if (user) {
      next = (await getTableStore().rematch({ inviteCode, player: { id: user.id, displayName: user.displayName } })).inviteCode;
      await getMatchStore().startIfReady(next);
    }
  } catch (error) {
    console.error("Playing again failed", error);
  }
  redirect(pathOf(next));
}

async function changeSeats(inviteCode: string, change: (userId: string) => Promise<void>): Promise<void> {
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
      await getMatchStore().startIfReady(inviteCode);
    }
  } catch (error) {
    console.error("Leaving a room failed", error);
    redirect(pathOf(inviteCode));
  }
  redirect("/games");
}

function explain(error: unknown, otherwise: string): string {
  if (error instanceof RuleError || (error instanceof Error && error.message.startsWith("Display name"))) {
    return error.message;
  }
  console.error(otherwise, error);
  return otherwise;
}
