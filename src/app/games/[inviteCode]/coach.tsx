import Link from "next/link";
import React from "react";

import { Slide } from "../../components/slide";
import { isLearners, LESSONS, type Move, type Phase } from "../../../game/tutorial";
import styles from "./coach.module.css";

type CoachProps = { move: Move; phase: Phase; watching: boolean };

/** Leads through the tutorial: one lesson at a time, and in it one thing to do. */
export function Coach({ move, phase, watching }: CoachProps) {
  const text = isLearners(move) && !watching ? (move.say[phase] ?? move.say.start) : move.after;
  return (
    <Slide as="section" aria-label="Tutorial" className={styles.coach}>
      <header>
        <h2>{move.title}</h2>
        <span>{move.lesson} of {LESSONS}</span>
        <Link href="/learn">Leave</Link>
      </header>
      <p aria-live="polite">{text}</p>
    </Slide>
  );
}
