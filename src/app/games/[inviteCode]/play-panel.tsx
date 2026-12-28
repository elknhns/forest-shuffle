import React from "react";

import { earnsBonus, getSpecies } from "../../../game/engine/cards";
import type { PlayOption } from "../../../game/engine/options";
import styles from "./game-table.module.css";

const optionNames = { tree: "Tree", top: "Top half", bottom: "Bottom half", left: "Left half", right: "Right half", sapling: "Face down" };

type PlayOptionsProps = { options: PlayOption[]; onChoose: (option: PlayOption) => void };

/** The ways to play the chosen card. */
export function PlayOptions({ options, onChoose }: PlayOptionsProps) {
  return (
    <div aria-label="Play a card" className={styles.options} role="region">
      {options.map((option) => (
        <button
          className={styles.option}
          disabled={option.blocked !== null}
          key={option.as}
          onClick={() => onChoose(option)}
          type="button"
        >
          <strong>{option.face ? getSpecies(option.face.species).name : "Sapling"}</strong>
          <span className={styles.optionMeta}>{optionNames[option.as]}, {option.cost === 0 ? "free" : `costs ${option.cost}`}</span>
          <span>{option.face ? getSpecies(option.face.species).text : "Plant this card face down as a tree without a species."}</span>
          {option.blocked ? <em>{option.blocked}</em> : null}
        </button>
      ))}
    </div>
  );
}

type Draft = { option: PlayOption | null; treeId: string | null; spot: number | null; payment: string[] };

/** What is still to be decided before the card can be played. `picksPlace` is false where the place is picked for the player. */
export function nextDecision({ option, treeId, payment }: Draft, picksPlace = true): { ready: boolean; text: string } {
  const missing = option ? option.cost - payment.length : 0;
  if (!option) {
    return { ready: false, text: "How do you want to play this card?" };
  }
  if (option.treeIds !== null && treeId === null) {
    return { ready: false, text: `Choose a side for ${option.face ? getSpecies(option.face.species).name : "this card"}` };
  }
  if (missing > 0) {
    return { ready: false, text: `Choose ${missing} more card${missing === 1 ? "" : "s"} from your hand to pay` };
  }
  if (missing < 0) {
    return { ready: false, text: `Take back ${-missing} payment card${missing === -1 ? "" : "s"}` };
  }
  if (option.as === "sapling") {
    return { ready: true, text: "Plant this card face down as a sapling?" };
  }
  return { ready: true, text: picksPlace && option.spots && option.spots.length > 1 ? "Ready to play. You can still choose another place." : "Ready to play" };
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
export function missesBonus({ option, payment }: Draft): boolean {
  return option !== null && option.cost > 0 && bonusOf(option) !== null && leavesOf(option, payment).includes("missed");
}
