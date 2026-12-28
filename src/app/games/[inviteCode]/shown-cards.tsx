import React, { type CSSProperties } from "react";

import { saplingImage } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import { MOST_CARDS, paceOf, SHOWN, TENSE, tenseBefore, tenseCards, waitingCards } from "../../../game/scene-time";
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

function CardBack() {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={styles.art} data-back=""><img alt="" src={saplingImage} /></span>;
}

export function ShownCards({ event }: { event: EventView }) {
  const known = cardsOf(event);
  const cards = [...known, ...Array.from({ length: waitingCards(event) }, () => null)].slice(0, MOST_CARDS);
  const tense = tenseCards(event) > 0;
  /** Whoever only waits is not turned over in this scene. */
  const fromDeck = (index: number) => index < known.length && (event.type !== "draw" || event.cards[index].from === "deck");
  let turn = 0;
  return cards.length === 0 ? null : (
    <div aria-hidden="true" className={styles.shown} key={event.id} style={{ "--count": cards.length } as CSSProperties}>
      {cards.map((cardId, index) => {
        const secret = tense && fromDeck(index);
        const at = secret ? turn++ : 0;
        const times = secret ? { "--from": `${SHOWN.riseMs + tenseBefore(at)}ms`, "--tremble": `${TENSE.trembleMs * paceOf(at)}ms`, "--flip": `${TENSE.flipMs * paceOf(at)}ms` } : {};
        return (
          <span className={styles.card} data-tense={secret || undefined} key={index} style={times as CSSProperties}>
            {cardId ? <CardArt cardId={cardId} /> : <CardBack />}
            {secret && cardId ? <CardBack /> : null}
          </span>
        );
      })}
    </div>
  );
}
