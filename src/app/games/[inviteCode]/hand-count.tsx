import React from "react";

import styles from "./game-table.module.css";

/** How many cards somebody holds, beside a small fan of cards. */
export function HandCount({ count, limit }: { count: number; /** Said only to the player who holds them. */ limit?: number }) {
  return (
    <span className={styles.held} data-full={limit !== undefined && count >= limit} title={`${count} card${count === 1 ? "" : "s"} in hand`}>
      <svg aria-hidden="true" height="16" viewBox="0 0 18 16" width="18">
        <rect height="11" rx="1.6" transform="rotate(-16 5 9)" width="7" x="1.8" y="3.5" />
        <rect height="11" rx="1.6" transform="rotate(12 12 9)" width="7" x="8.6" y="3" />
      </svg>
      {count}{limit === undefined ? null : <small>/{limit}</small>}
    </span>
  );
}
