import React, { type CSSProperties } from "react";

import { saplingImage } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import { MOST_CARDS } from "../../../game/scene-time";
import { CardArt } from "./card-art";
import styles from "./game-table.module.css";

/** The cards of a scene for whoever does not see the 3D world. Null is a card that stays secret. */
function cardsOf(event: EventView): Array<string | null> {
  switch (event.type) {
    case "pay":
      return event.cards;
    case "draw":
      return event.cards.map(({ cardId }) => cardId);
    case "reveal":
      return [event.cardId];
    case "winter":
      return [`winter-${event.stage}`];
    default:
      return [];
  }
}

export function ShownCards({ event }: { event: EventView }) {
  const cards = cardsOf(event).slice(0, MOST_CARDS);
  return cards.length === 0 ? null : (
    <div aria-hidden="true" className={styles.shown} key={event.id} style={{ "--count": cards.length } as CSSProperties}>
      {cards.map((cardId, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <span className={styles.card} key={index}>{cardId ? <CardArt cardId={cardId} /> : <span className={styles.art}><img alt="" src={saplingImage} /></span>}</span>
      ))}
    </div>
  );
}
