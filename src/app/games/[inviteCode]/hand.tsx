import React from "react";

import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";

export type HandRole = "playing" | "payment" | "cave" | null;
type HandProps = { cards: string[]; roleOf: (cardId: string) => HandRole; enabled: boolean; onSelect: (cardId: string) => void };

/** The player's cards, fanned out at the bottom wherever the camera is. */
export function Hand({ cards, roleOf, enabled, onSelect }: HandProps) {
  return (
    <section aria-label="Your hand" className={styles.hand}>
      {cards.map((cardId, index) => {
        const role = roleOf(cardId);
        return (
          <button
            aria-label={`${cardName(cardId)}${role ? `, ${role}` : ""}`}
            aria-pressed={role !== null}
            className={styles.card}
            data-role={role}
            data-waiting={!enabled}
            aria-disabled={!enabled}
            key={cardId}
            onClick={() => enabled && onSelect(cardId)}
            style={{ "--fan": index - (cards.length - 1) / 2 } as React.CSSProperties}
            title={cardName(cardId)}
            type="button"
          >
            <CardArt cardId={cardId} />
            {role ? <span className={styles.role}>{role}</span> : null}
          </button>
        );
      })}
    </section>
  );
}
