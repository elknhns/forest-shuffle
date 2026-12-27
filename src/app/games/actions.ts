"use server";

import { redirect } from "next/navigation";

import { getOrCreateUser, signOut } from "../../auth/server";
import { defaultSettings } from "../../game/room";
import { getTableStore } from "../../game/server";

/** One click makes a room; its settings are chosen inside while waiting for the others. */
export async function createRoom(): Promise<void> {
  const user = await getOrCreateUser();
  const { inviteCode } = await getTableStore().create({ host: { id: user.id, displayName: user.displayName }, settings: defaultSettings });
  redirect(`/games/${inviteCode}`);
}

export async function joinPublicRoom(inviteCode: string): Promise<void> {
  const user = await getOrCreateUser();
  try {
    await getTableStore().join({ inviteCode, player: { id: user.id, displayName: user.displayName } });
  } catch (error) {
    // The room's page shows what happened, such as somebody else taking the last seat.
    console.error("Joining a room failed", error);
  }
  redirect(`/games/${encodeURIComponent(inviteCode)}`);
}

export async function openRoom(formData: FormData): Promise<void> {
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  redirect(code ? `/games/${encodeURIComponent(code)}` : "/games");
}

export async function leaveAccount(): Promise<void> {
  await signOut();
  redirect("/");
}
