import React, { useEffect, useRef } from "react";

import { useSlide } from "../../components/slide";
import type { CardFace } from "../../../game/engine/cards";
import type { LogEntry } from "../../../game/engine/state";
import type { GameView } from "../../../game/engine/view";
import { CardArt, CardBack, cardFaces, cardName } from "./card-art";
import styles from "./game-table.module.css";

type LogPanelProps = { view: GameView; onClose: () => void; /** Shows a card large. */ onInspect: (faces: CardFace[]) => void };

/** Everything that happened with its cards, the newest first. */
export function LogPanel({ view, onClose, onInspect }: LogPanelProps) {
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useSlide(panel, "sheet");
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const nameOf = (playerId: string) => view.players.find(({ id }) => id === playerId)?.name ?? "Someone";
  return (
    <aside aria-label="Log" className={styles.panel} onKeyDown={({ key }) => key === "Escape" && onClose()} ref={panel}>
      <div className={styles.panelTitle}>
        <h2>Log</h2>
        <button className={`button ${styles.small}`} data-plain="" onClick={onClose} ref={close} type="button">Close</button>
      </div>
      {view.log.length === 0 ? <p className="hint">Nothing has happened yet.</p> : (
        <ol className={styles.log}>
          {[...view.log].reverse().map((entry, index) => (
            <li key={`${entry.version}-${index}`}>
              <span><strong>{nameOf(entry.playerId)}</strong> {entry.text}</span>
              <LoggedCards entry={entry} onInspect={onInspect} />
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

/** What this player may not see lies face down. */
function LoggedCards({ entry: { cards = [], as }, onInspect }: { entry: LogEntry; onInspect: LogPanelProps["onInspect"] }) {
  return cards.length === 0 ? null : (
    <span className={styles.logged}>
      {cards.map((cardId, place) => {
        const faces = cardId ? cardFaces(cardId) : [];
        const art = cardId ? <CardArt cardId={cardId} side={as === "sapling" ? undefined : as} /> : <CardBack />;
        return cardId && faces.length > 0
          ? <button aria-label={`${cardName(cardId)}: details`} key={place} onClick={() => onInspect(faces)} title={cardName(cardId)} type="button">{art}</button>
          : <span key={place}>{art}</span>;
      })}
    </span>
  );
}
