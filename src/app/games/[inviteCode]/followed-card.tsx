"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

import { baseCards, getSpecies, type CardFace } from "../../../game/engine/cards";
import { useSlide } from "../../components/slide";
import styles from "./followed-card.module.css";
import type { Insets } from "./forest-3d/world";

/** The animal gets this much of the screen; its card gets the rest. The style sheet uses the same share. */
const ANIMAL_SHARE = 0.6;

/** What the card covers: the right side of a wide screen, the lower part of a tall one. */
export function coverOf({ width, height }: { width: number; height: number }): Insets {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  return height >= width ? { ...none, bottom: Math.round(height * (1 - ANIMAL_SHARE)) } : { ...none, right: Math.round(width * (1 - ANIMAL_SHARE)) };
}

/** What covers the world: the card while one is read, and the bars of the table otherwise. */
export function useCover(reading: boolean, bars: Insets): Insets {
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!reading) {
      return;
    }
    const measure = () => setScreen({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [reading]);
  return useMemo(() => (reading && screen.width > 0 ? coverOf(screen) : bars), [bars, reading, screen]);
}

/** The halves above and below a tree are wide, all other cards are tall. */
export const wideImages: ReadonlySet<string | undefined> = new Set(baseCards.flatMap((card) => (card.kind === "split" && card.axis === "vertical" ? Object.values(card.faces).map((face) => face?.image) : [])));

/** One line for each effect, with what it gives in front. */
export function effectLines(text: string): Array<{ gives: string; rest: string }> {
  return text.split(/(?<=\.)\s+/).map((sentence) => {
    const line = sentence.replace(/\.$/, "");
    const gives = /^(\d+ points?|Draw \d+ cards?|Bonus:)/.exec(line)?.[0] ?? "";
    return { gives, rest: line.slice(gives.length) };
  });
}

/** What a card says, in large letters for a dark picture. */
export function CardText({ face, children }: { face: CardFace; children?: React.ReactNode }) {
  const { name, cost, text } = getSpecies(face.species);
  return (
    <div className={styles.text}>
      <h2 className="display">{name}</h2>
      <p className={styles.cost}>{cost === 0 ? "Free to play" : `Costs ${cost} card${cost === 1 ? "" : "s"}`}</p>
      {effectLines(text).map(({ gives, rest }) => <p key={gives + rest}>{gives ? <strong>{gives}</strong> : null}{rest}</p>)}
      {children}
    </div>
  );
}

/** The card of the animal or tree that the camera stays with, lying on the picture itself without a frame. */
export function FollowedCard({ face, onClose }: { face: CardFace; onClose: () => void }) {
  const content = useRef<HTMLDivElement>(null);
  useSlide(content, "right");
  return (
    <aside aria-label={getSpecies(face.species).name} className={styles.followed}>
      <div className={styles.content} data-wide={wideImages.has(face.image)} ref={content}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" src={face.image} />
        <CardText face={face} />
      </div>
      <button aria-label="Back to the forest" onClick={onClose} type="button">×</button>
    </aside>
  );
}
