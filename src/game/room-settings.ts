import { isEnvironment } from "./engine/environment";
import { playerCounts, turnLimits, type ExpansionId, type RoomSettings } from "./room";

const expansionIds = ["alpine", "woodland-edge", "exploration"] as const satisfies readonly ExpansionId[];

export function parseRoomSettings(formData: FormData): RoomSettings {
  const visibility = formValue(formData, "visibility");
  if (visibility !== "public" && visibility !== "private") {
    throw new Error("Choose a public or private table");
  }

  const maxPlayers = Number(formValue(formData, "maxPlayers"));
  if (!playerCounts.includes(maxPlayers as (typeof playerCounts)[number])) {
    throw new Error("Choose between 2 and 5 players");
  }

  const submittedExpansions = formData.getAll("expansions");
  if (!submittedExpansions.every(isExpansionId)) {
    throw new Error("Choose only supported expansions");
  }

  const turnLimit = formValue(formData, "turnSeconds");
  const turnSeconds = turnLimit ? Number(turnLimit) : null;
  if (!turnLimits.some(({ seconds }) => seconds === turnSeconds)) {
    throw new Error("Choose one of the listed turn limits");
  }

  const points = formValue(formData, "showPoints");
  if (points !== "shown" && points !== "hidden") {
    throw new Error("Choose whether points are shown or hidden");
  }

  const environment = formValue(formData, "environment");
  if (!isEnvironment(environment)) {
    throw new Error("Choose one of the listed environments");
  }

  return {
    visibility,
    maxPlayers: maxPlayers as RoomSettings["maxPlayers"],
    expansions: [...new Set(submittedExpansions)],
    turnSeconds,
    showPoints: points === "shown",
    environment
  };
}

function formValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function isExpansionId(value: FormDataEntryValue): value is ExpansionId {
  return typeof value === "string" && expansionIds.includes(value as ExpansionId);
}
