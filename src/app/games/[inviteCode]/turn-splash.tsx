import React from "react";

import styles from "./turn-splash.module.css";

export type Splash = { turn: number; /** The same player goes on. */ extra: boolean; /** Null for the viewer's own turn. */ name: string | null };

/** Whose turn begins: a veil of mist for one's own, and only a line for an extra turn of somebody else. Nothing has to wait for it. */
export function TurnSplash({ splash }: { splash: Splash | null }) {
  if (!splash || (splash.name !== null && !splash.extra)) {
    return null;
  }
  if (splash.name !== null) {
    return <p className={styles.line} key={splash.turn} role="status">{splash.name} takes an extra turn</p>;
  }
  return (
    <div className={styles.splash} data-extra={splash.extra} key={splash.turn} role="status">
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <p className="display">{splash.extra ? "Extra turn" : "Your turn"}</p>
    </div>
  );
}
