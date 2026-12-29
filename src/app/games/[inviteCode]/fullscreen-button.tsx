"use client";

import React, { useEffect, useState } from "react";

import styles from "./game-table.module.css";

/** Older versions of Safari only know these names. */
type OldDocument = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void };

const changes = ["fullscreenchange", "webkitfullscreenchange"] as const;

function isFull(): boolean {
  const page: OldDocument = document;
  return Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);
}

async function toggle() {
  const page: OldDocument = document;
  const root: OldElement = document.documentElement;
  try {
    if (isFull()) {
      await (page.exitFullscreen ? page.exitFullscreen() : page.webkitExitFullscreen?.());
    } else {
      // The whole page, so that everything that opens above the forest is still seen.
      await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen?.());
    }
  } catch {
    // The browser may refuse; the page then stays as it is.
  }
}

/** Gives the game the whole screen. It is not there where a browser cannot do that, as on many iPhones. */
export function FullscreenButton() {
  /** Null until the browser was asked, and where it cannot. */
  const [full, setFull] = useState<boolean | null>(null);
  useEffect(() => {
    const page: OldDocument = document;
    if (!(page.fullscreenEnabled || page.webkitFullscreenEnabled)) {
      return;
    }
    // Esc and the gestures of a phone leave it too.
    const update = () => setFull(isFull());
    update();
    changes.forEach((change) => document.addEventListener(change, update));
    return () => changes.forEach((change) => document.removeEventListener(change, update));
  }, []);
  if (full === null) {
    return null;
  }
  const label = full ? "Leave full screen" : "Full screen";
  return (
    <button aria-label={label} className={`button ${styles.small} ${styles.iconButton}`} onClick={() => void toggle()} title={label} type="button">
      <svg aria-hidden fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 20 20" width="18">
        <path d={full ? "M7 2v5H2M13 2v5h5M7 18v-5H2M13 18v-5h5" : "M2 7V2h5M18 7V2h-5M2 13v5h5M18 13v5h-5"} />
      </svg>
    </button>
  );
}
