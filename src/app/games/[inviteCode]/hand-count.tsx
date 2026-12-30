import React from "react";

import styles from "./game-table.module.css";

/** How many cards lie in somebody's cave, beside a small cave. */
export function CaveCount({ count }: { count: number }) {
  return (
    <span className={styles.held} title={`${count} card${count === 1 ? "" : "s"} in the cave`}>
      <svg aria-hidden="true" height="16" viewBox="0 0 18 16" width="18">
        <path d="M1 14.5 3.2 7 7 2.2l5 .6L15.6 8l1.4 6.5Z" />
        <path className={styles.mouth} d="M6 14.5V11a3.1 3.4 0 0 1 6.2 0v3.5Z" />
      </svg>
      {count}
    </span>
  );
}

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
