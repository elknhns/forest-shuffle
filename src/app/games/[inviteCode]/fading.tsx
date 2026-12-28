import React, { useEffect, useRef, useState } from "react";

import styles from "./game-table.module.css";

/** As long as the transition of `.fading`. */
const FADE_MS = 250;

/** Shows what is in it, and lets it fade instead of vanishing once there is nothing any more. */
export function Fading({ children }: { children: React.ReactNode }) {
  const last = useRef(children);
  const shown = children !== null;
  const [gone, setGone] = useState(!shown);
  useEffect(() => {
    if (shown) {
      last.current = children;
    }
  });
  useEffect(() => {
    if (shown) {
      setGone(false);
      return;
    }
    const timer = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  if (!shown && gone) {
    return null;
  }
  return <div aria-hidden={!shown || undefined} className={styles.fading} data-leaving={!shown} inert={!shown}>{shown ? children : last.current}</div>;
}
