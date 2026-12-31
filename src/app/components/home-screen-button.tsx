"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { askToInstall, isInstalled, isTouched } from "./home-screen";
import { Slide } from "./slide";
import styles from "./home-screen-button.module.css";

const label = "Save to home screen";

/** An iPad says that it is a Mac, but no Mac can be touched. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** On a phone or tablet: puts the game on the home screen, or tells how to where the browser leaves it to the player. */
export function HomeScreenButton({ iconClass }: { /** For a place that only has room for the icon. */ iconClass?: string }) {
  const [useful, setUseful] = useState(false);
  const [explaining, setExplaining] = useState(false);
  useEffect(() => {
    setUseful(isTouched() && !isInstalled());
    const done = () => setUseful(false);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);
  if (!useful) {
    return null;
  }
  return (
    <>
      <button aria-expanded={explaining} aria-label={label} className={`button ${iconClass ?? styles.save}`} onClick={async () => setExplaining(!explaining && !(await askToInstall()))} title={label} type="button">
        <svg aria-hidden fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 20 20" width="18">
          <path d="M6.5 1.5h7A1.5 1.5 0 0 1 15 3v14a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 17V3a1.5 1.5 0 0 1 1.5-1.5ZM10 5v6.5M7.6 9.2 10 11.6l2.4-2.4M9 15.4h2" />
        </svg>
        {iconClass ? null : label}
      </button>
      {explaining ? createPortal(
        <Slide as="aside" aria-label={label} className={styles.steps} way="bottom">
          {isApple() ? (
            <ol>
              <li>Open the share menu <ShareIcon />. In some versions it is behind the <b>⋯</b> button.</li>
              <li>Scroll down and choose <b>Add to Home Screen</b>.</li>
            </ol>
          ) : (
            <ol>
              <li>Open the menu of your browser.</li>
              <li>Choose <b>Add to Home screen</b> or <b>Install app</b>.</li>
            </ol>
          )}
          <button className="button" onClick={() => setExplaining(false)} type="button">Got it</button>
        </Slide>,
        document.body
      ) : null}
    </>
  );
}

function ShareIcon() {
  return (
    <svg aria-hidden fill="none" height="19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 20 20" width="19">
      <path d="M10 12.5V2M6.5 5 10 1.8 13.5 5M7 8H4v10h12V8h-3" />
    </svg>
  );
}
