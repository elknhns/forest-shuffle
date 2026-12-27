"use client";

import React, { useEffect, useRef, useState } from "react";

import { layoutForest } from "../../game/engine/forest-layout";
import { growingForest } from "../../game/random-forest";
import type { ForestWorld } from "../games/[inviteCode]/forest-3d/world";
import styles from "./home.module.css";

/** The name stands alone in the mist for at least this long. */
const SPLASH_MS = 1700;
const NEXT_CARD_MS = 3200;
const PLAYS = { atFirst: 33, inTheEnd: 66 };

/** A different forest on every visit. It goes on growing, card by card, while somebody watches. */
export function MistyForest({ children }: { children: React.ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const [parted, setParted] = useState(false);

  useEffect(() => {
    let world: ForestWorld | undefined;
    let closed = false;
    const timers: number[] = [];
    const startedAt = performance.now();
    const part = () => timers.push(window.setTimeout(() => setParted(true), Math.max(0, SPLASH_MS - (performance.now() - startedAt))));

    async function grow() {
      const { createForestWorld } = await import("../games/[inviteCode]/forest-3d/world");
      if (closed || !container.current) {
        return;
      }
      const random = (limit: number) => Math.floor(Math.random() * limit);
      const stages = growingForest(PLAYS.inTheEnd, random);
      // The seat decides the colours of the land. Small screens show one island, so phones have less to draw.
      const wide = window.matchMedia("(min-width: 900px)").matches;
      const seats = wide ? 3 : 1;
      const mine = random(seats);
      const others = Array.from({ length: seats }, () => growingForest(9 + random(12), random).at(-1)!);
      const show = (play: number) =>
        world?.show(
          others.map((forest, seat) => ({ id: `island-${seat}`, name: "", caveCount: 3, trees: layoutForest(seat === mine ? stages[play] : forest) })),
          `island-${mine}`
        );

      world = createForestWorld(container.current, { onPick: () => undefined, onVisit: () => undefined }, { onReady: part });
      let play = PLAYS.atFirst;
      show(play);
      const growth = window.setInterval(() => {
        if (!document.hidden) {
          play += 1;
          show(play);
        }
        if (play === stages.length - 1) {
          clearInterval(growth);
        }
      }, NEXT_CARD_MS);
      timers.push(growth);
    }
    grow().catch((error) => {
      // Without WebGL the page stays misty, and everything on it still works.
      console.error("The forest on the home page could not start", error);
    });

    return () => {
      closed = true;
      timers.forEach((timer) => clearTimeout(timer));
      world?.dispose();
    };
  }, []);

  return (
    <main className={styles.home} data-parted={parted}>
      <div aria-hidden className={styles.forest} ref={container} />
      <div aria-hidden className={styles.mist}><i /><i /><i /></div>
      {children}
    </main>
  );
}
