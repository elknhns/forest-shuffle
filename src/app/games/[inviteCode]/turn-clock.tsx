"use client";

import React, { useEffect, useRef, useState } from "react";

import { Slide } from "../../components/slide";
import { useSound } from "../../sound/sound-provider";
import styles from "./turn-clock.module.css";

const HURRY_SECONDS = 20;
/** From here on every second is counted aloud. */
const COUNT_SECONDS = 10;
const HINT_MS = 2600;

function useSecondsLeft(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Right when the number changes, so that the sound and the number belong together.
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, ((deadline - Date.now()) % 1000 + 1000) % 1000 + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [deadline]);
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** Counts down to the end of the turn. The server decides when it is really over. */
export function TurnClock({ deadline, className }: { deadline: number; className?: string }) {
  const seconds = useSecondsLeft(deadline);
  return <time className={className} data-hurry={seconds <= HURRY_SECONDS}>{timeLeft(seconds)}</time>;
}

/** Tells the player whose time runs out, first in words and then by counting in the middle of the screen. Nothing of it can be pressed or is in the way. */
export function TimeWarning({ deadline }: { deadline: number }) {
  const seconds = useSecondsLeft(deadline);
  const forest = useSound()?.forest;
  const before = useRef<number | null>(null);
  const [announced, setAnnounced] = useState(false);
  useEffect(() => {
    const last = before.current;
    before.current = seconds;
    if (last === null || last <= seconds) {
      return;
    }
    if (last > HURRY_SECONDS && seconds <= HURRY_SECONDS && seconds > COUNT_SECONDS) {
      setAnnounced(true);
      forest?.cue("hurry");
    } else if (seconds <= COUNT_SECONDS) {
      forest?.cue(seconds === 0 ? "over" : seconds <= 3 ? "last" : "tick");
    }
  }, [forest, seconds]);
  useEffect(() => {
    if (announced) {
      const timer = setTimeout(() => setAnnounced(false), HINT_MS);
      return () => clearTimeout(timer);
    }
  }, [announced]);
  const counts = seconds <= COUNT_SECONDS;
  return (
    <>
      <div className={styles.unseen} role="alert">{seconds === 0 ? "Time is up" : counts ? `${COUNT_SECONDS} seconds left` : announced ? `${HURRY_SECONDS} seconds left` : ""}</div>
      <div aria-hidden="true">
        {announced && !counts ? <Slide as="p" className={`display ${styles.words}`} way="top">{HURRY_SECONDS} seconds left</Slide> : null}
        {counts && seconds > 0 ? <div className={styles.glow} data-last={seconds <= 3} key={`glow-${seconds}`} /> : null}
        {counts ? <p className={`display ${styles.count}`} data-last={seconds <= 3} data-over={seconds === 0} key={seconds}>{seconds === 0 ? "Time is up" : seconds}</p> : null}
      </div>
    </>
  );
}

export function timeLeft(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    return `${Math.floor(hours / 24)} d ${hours % 24} h`;
  }
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
