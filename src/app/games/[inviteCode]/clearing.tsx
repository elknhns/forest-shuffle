import React from "react";

import type { GameView } from "../../../game/engine/view";
import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";

type ClearingProps = {
  view: GameView;
  canDraw: boolean;
  /** What the player picked so far; "deck" may be there twice. */
  picks: string[];
  /** Instead of the middle island, or as help beside it. */
  alone: boolean;
  onTake: (card: "deck" | string) => void;
};

/** The deck and the clearing as buttons: large enough for a phone, and there without the 3D picture. */
export function Clearing({ view, canDraw, picks, alone, onTake }: ClearingProps) {
  const fromDeck = picks.filter((from) => from === "deck").length;
  return (
    <section aria-label="Deck and clearing" className={styles.clearing} data-alone={alone}>
      <button aria-label={`Take from the deck, ${view.deckCount} left${fromDeck > 0 ? `, ${fromDeck} chosen` : ""}`} className={styles.deck} data-chosen={fromDeck > 0} data-ready={canDraw} disabled={!canDraw} onClick={() => onTake("deck")} type="button">
        <strong>Deck</strong>
        <span>{view.deckCount}</span>
        {fromDeck > 0 ? <em className={styles.role}>{fromDeck} chosen</em> : null}
      </button>
      {view.clearing.map((cardId) => (
        <button aria-label={`Take ${cardName(cardId)} from the clearing`} aria-pressed={picks.includes(cardId)} className={styles.card} data-chosen={picks.includes(cardId)} data-ready={canDraw} disabled={!canDraw} key={cardId} onClick={() => onTake(cardId)} title={cardName(cardId)} type="button">
          <CardArt cardId={cardId} />
          {picks.includes(cardId) ? <span className={styles.role}>chosen</span> : null}
        </button>
      ))}
      {view.clearing.length === 0 ? <p className={styles.empty}>The clearing is empty.</p> : null}
    </section>
  );
}
