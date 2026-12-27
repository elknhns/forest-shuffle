import { sides } from "./cards";
import { MAX_SPOTS } from "./forest-spots";
import { RuleError, type GameAction, type PlayAs } from "./state";

const playAs: readonly string[] = ["tree", "sapling", ...sides];

/** Validates an action received from a browser before it reaches the rules engine. */
export function parseAction(value: unknown): GameAction {
  if (typeof value === "object" && value !== null) {
    const input = value as Record<string, unknown>;
    if (input.type === "draw" && input.source === "deck") {
      return { type: "draw", source: "deck" };
    }
    if (input.type === "draw" && input.source === "clearing" && typeof input.cardId === "string") {
      return { type: "draw", source: "clearing", cardId: input.cardId };
    }
    if (
      input.type === "play" &&
      typeof input.cardId === "string" &&
      typeof input.as === "string" &&
      playAs.includes(input.as) &&
      (input.treeId === undefined || typeof input.treeId === "string") &&
      (input.spot === undefined || isSpot(input.spot)) &&
      isCardList(input.payment)
    ) {
      return { type: "play", cardId: input.cardId, as: input.as as PlayAs, treeId: input.treeId, spot: input.spot, payment: input.payment };
    }
    if (input.type === "raccoon" && isCardList(input.cardIds)) {
      return { type: "raccoon", cardIds: input.cardIds };
    }
    if (input.type === "done") {
      return { type: "done" };
    }
  }
  throw new RuleError("That move is not valid");
}

function isSpot(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) < MAX_SPOTS;
}

function isCardList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 10 && value.every((item) => typeof item === "string");
}
