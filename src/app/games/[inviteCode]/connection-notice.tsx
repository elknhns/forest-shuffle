import React, { useEffect, useState } from "react";

import { Slide } from "../../components/slide";
import styles from "./connection-notice.module.css";
import type { Connection } from "./use-connection";

/** A move that is answered sooner than this needs no words. */
const SLOW_MS = 900;

/** Says that the connection is to blame when nothing happens, so nobody takes the game for broken. */
export function ConnectionNotice({ connection, sending, top }: { connection: Connection; sending: boolean; /** Below everything that lies at the top of the screen, in pixels. */ top: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (sending) {
      const timer = setTimeout(() => setSlow(true), SLOW_MS);
      return () => {
        clearTimeout(timer);
        setSlow(false);
      };
    }
  }, [sending]);
  const text = connection === "lost" ? "No connection. Reconnecting…" : connection === "weak" ? "Slow connection. Waiting for the table…" : slow ? "Sending your move…" : null;
  return (
    <div aria-live="polite">
      {text ? (
        <Slide as="p" className={styles.notice} data-connection={connection} style={{ top: top + 48 }} way="top">
          <i aria-hidden="true" />
          <span>{text}{connection === "lost" ? <small>Your seat and your cards are safe.</small> : null}</span>
        </Slide>
      ) : null}
    </div>
  );
}
