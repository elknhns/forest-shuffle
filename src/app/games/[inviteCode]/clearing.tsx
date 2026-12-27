import React from "react";

import type { GameView } from "../../../game/engine/view";
import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";

type ClearingProps = {
  view: GameView;
  canDraw: boolean;
  /** Instead of the middle island, or as help beside it. */
  alone: boolean;
  onTake: (card: "deck" | string) => void;
};

/** The deck and the clearing as buttons: large enough for a phone, and there without the 3D picture. */
export function Clearing({ view, canDraw, alone, onTake }: ClearingProps) {
  return (
    <section aria-label="Deck and clearing" className={styles.clearing} data-alone={alone}>
      <button aria-label={`Take from the deck, ${view.deckCount} left`} className={styles.deck} data-ready={canDraw} disabled={!canDraw} onClick={() => onTake("deck")} type="button">
        <strong>Deck</strong>
        <span>{view.deckCount}</span>
      </button>
      {view.clearing.map((cardId) => (
        <button aria-label={`Take ${cardName(cardId)} from the clearing`} className={styles.card} data-ready={canDraw} disabled={!canDraw} key={cardId} onClick={() => onTake(cardId)} title={cardName(cardId)} type="button">
          <CardArt cardId={cardId} />
        </button>
      ))}
      {view.clearing.length === 0 ? <p className={styles.empty}>The clearing is empty.</p> : null}
    </section>
  );
}
