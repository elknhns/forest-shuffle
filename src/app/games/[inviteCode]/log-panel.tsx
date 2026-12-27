import React, { useEffect, useRef } from "react";

import type { GameView } from "../../../game/engine/view";
import styles from "./game-table.module.css";

/** Everything that happened, the newest first. */
export function LogPanel({ view, onClose }: { view: GameView; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  const nameOf = (playerId: string) => view.players.find(({ id }) => id === playerId)?.name ?? "Someone";
  return (
    <aside aria-label="Log" className={styles.logPanel} onKeyDown={({ key }) => key === "Escape" && onClose()}>
      <div className={styles.logTitle}>
        <h2>Log</h2>
        <button className={`button ${styles.small}`} data-plain="" onClick={onClose} ref={close} type="button">Close</button>
      </div>
      {view.log.length === 0 ? <p className="hint">Nothing has happened yet.</p> : (
        <ol className={styles.log}>
          {[...view.log].reverse().map((entry, index) => (
            <li key={`${entry.version}-${index}`}><strong>{nameOf(entry.playerId)}</strong> {entry.text}</li>
          ))}
        </ol>
      )}
    </aside>
  );
}
