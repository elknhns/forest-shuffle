import React from "react";

import type { GameView } from "../../../game/engine/view";
import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";

type ClearingProps = {
  view: GameView;
  canDraw: boolean;
  /** What the player is about to take, "deck" or a card of the clearing. */
  chosen: string | null;
  /** Instead of the middle island, or as help beside it. */
  alone: boolean;
  /** The one that may be taken, where only one may. */
  only?: string | null;
  /** Without a 3D ground to lie on, the cards bring their own. */
  grounded: boolean;
  onTake: (card: "deck" | string) => void;
};

/** The deck and the clearing as buttons: large enough for a phone, and there without the 3D picture. */
export function Clearing({ view, canDraw, chosen, alone, only, grounded, onTake }: ClearingProps) {
  const isOpen = (card: string) => canDraw && (only == null || only === card);
  return (
    <section aria-label="Deck and clearing" className={styles.clearing} data-alone={alone} data-grounded={grounded}>
      <button aria-label={`Take from the deck, ${view.deckCount} left`} aria-pressed={chosen === "deck"} className={styles.deck} data-chosen={chosen === "deck"} data-ready={isOpen("deck")} disabled={!isOpen("deck")} onClick={() => onTake("deck")} type="button">
        <strong>Deck</strong>
        <span>{view.deckCount}</span>
        {chosen === "deck" ? <em className={styles.role}>chosen</em> : null}
      </button>
      {view.clearing.map((cardId) => (
        <button aria-label={`Take ${cardName(cardId)} from the clearing`} aria-pressed={chosen === cardId} className={styles.card} data-chosen={chosen === cardId} data-ready={isOpen(cardId)} disabled={!isOpen(cardId)} key={cardId} onClick={() => onTake(cardId)} title={cardName(cardId)} type="button">
          <CardArt cardId={cardId} />
          {chosen === cardId ? <span className={styles.role}>chosen</span> : null}
        </button>
      ))}
      {view.clearing.length === 0 ? <p className={styles.empty}>The clearing is empty.</p> : null}
    </section>
  );
}
