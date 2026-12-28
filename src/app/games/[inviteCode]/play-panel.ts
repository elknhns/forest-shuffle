import { earnsBonus, getSpecies } from "../../../game/engine/cards";
import type { PlayOption } from "../../../game/engine/options";

type Draft = { option: PlayOption | null; treeId: string | null; payment: string[] };

/** Whether nothing is left to be decided before the card can be played. */
export function isReady({ option, treeId, payment }: Draft): boolean {
  return option !== null && option.blocked === null && (option.treeIds === null || treeId !== null) && payment.length === option.cost;
}

/** What the bonus of this card gives, in words; null for a card without one. */
export function bonusOf({ hasBonus, face }: PlayOption): string | null {
  const text = hasBonus && face ? getSpecies(face.species).text.split("Bonus: ")[1] : undefined;
  return text ? text[0].toUpperCase() + text.slice(1).replace(/\.$/, "") : null;
}

/** One leaf for every card to be paid: lit by a card with the right symbol, missed by any other. */
export function leavesOf({ cost, face }: PlayOption, payment: string[]): Array<"lit" | "missed" | "empty"> {
  const paid = payment.map((cardId) => (face && earnsBonus(face.symbol, [cardId]) ? ("lit" as const) : ("missed" as const)));
  return [...paid.sort(), ...Array.from({ length: Math.max(0, cost - payment.length) }, () => "empty" as const)];
}

/** Whether the card will be played without the bonus it could have earned. */
export function missesBonus({ option, payment }: Pick<Draft, "option" | "payment">): boolean {
  return option !== null && option.cost > 0 && bonusOf(option) !== null && leavesOf(option, payment).includes("missed");
}
