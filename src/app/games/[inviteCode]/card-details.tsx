"use client";

import { Modal } from "@mantine/core";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { getSpecies, type CardFace } from "../../../game/engine/cards";
import styles from "./card-details.module.css";
import { CardText, wideImages } from "./followed-card";
import { ribbons, TreeSymbol } from "./symbols";

const HOLD_MS = 450;
/** A finger that moves further than this scrolls or pulls the card. */
const STEADY_PX = 8;

/** What reads a card everywhere: holding it with a finger, the right mouse button, or the key I. */
export function useCardReading(onRead: (cardId: string) => void) {
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  /** The browser still reports a click when the finger goes up, which must not choose the card as well. */
  const wasRead = useRef(false);
  const release = () => {
    clearTimeout(hold.current?.timer);
    hold.current = null;
  };
  useEffect(() => release, []);
  return (cardId: string) => ({
    "aria-keyshortcuts": "I",
    onClickCapture(event: React.MouseEvent) {
      if (wasRead.current) {
        wasRead.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onContextMenu(event: React.MouseEvent) {
      event.preventDefault();
      release();
      onRead(cardId);
    },
    onKeyDown(event: React.KeyboardEvent) {
      if (event.key.toLowerCase() === "i" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        onRead(cardId);
      }
    },
    onPointerCancel: release,
    onPointerDown(event: React.PointerEvent) {
      release();
      wasRead.current = false;
      if (event.pointerType === "touch" || event.pointerType === "pen") {
        const timer = setTimeout(() => {
          hold.current = null;
          wasRead.current = true;
          onRead(cardId);
        }, HOLD_MS);
        hold.current = { timer, x: event.clientX, y: event.clientY };
      }
    },
    onPointerMove(event: React.PointerEvent) {
      if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > STEADY_PX) {
        release();
      }
    },
    onPointerUp: release
  });
}

const HINT_KEY = "forest-shuffle-card-reading";
/** In so many turns the player is told how to read a card, unless they already do. */
const HINTED_TURNS = 3;

/** How to read a card on this device, as long as the player has not done it; and what to call once they have. */
export function useReadingHint(turn: number | null): { hint: string | null; learned: () => void } {
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    if (turn === null) {
      setHint(null);
      return;
    }
    try {
      const told = Number(window.localStorage.getItem(HINT_KEY) ?? 0);
      if (told < HINTED_TURNS) {
        window.localStorage.setItem(HINT_KEY, String(told + 1));
        setHint(window.matchMedia("(hover: hover)").matches ? "Right-click any card to read it" : "Hold any card to read it");
      }
    } catch {
      // Without a memory it would be told in every turn.
    }
  }, [turn]);
  const learned = useCallback(() => {
    setHint(null);
    try {
      window.localStorage.setItem(HINT_KEY, String(HINTED_TURNS));
    } catch {
      // Then it is told again another time.
    }
  }, []);
  return { hint, learned };
}

/** How the pieces of a card lie: a whole one, two beside each other, or one above the other. */
const shapeOf = (faces: CardFace[]) => (faces.length < 2 ? "whole" : wideImages.has(faces[0].image) ? "stacked" : "beside");

/** A card over the darkened table, as it looks when the camera follows an animal: the whole card, and what each piece says next to that piece. */
export function CardDetails({ faces, onClose }: { faces: CardFace[]; onClose: () => void }) {
  // While it fades, the card is still seen.
  const last = useRef(faces);
  if (faces.length > 0) {
    last.current = faces;
  }
  return (
    <Modal.Root fullScreen onClose={onClose} opened={faces.length > 0} transitionProps={{ transition: "fade", duration: 220 }}>
      <Modal.Content aria-label="Card details" classNames={{ content: styles.details }} onClick={onClose}>
        <div className={styles.card} data-shape={shapeOf(last.current)}>
          <div className={styles.pieces} data-wide={wideImages.has(last.current[0]?.image)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {last.current.map(({ image }) => <img alt="" key={image} src={image} />)}
          </div>
          {last.current.map((face) => {
            const { cost, bonus } = getSpecies(face.species);
            const { name: symbol } = ribbons[face.symbol];
            return (
              <CardText face={face} key={face.image}>
                <p className={styles.symbol}><TreeSymbol symbol={face.symbol} /> {symbol} symbol</p>
                {bonus && cost > 0 ? <p className={styles.hint}>You get the bonus when every card you pay with shows the {symbol} symbol.</p> : null}
              </CardText>
            );
          })}
        </div>
        <button aria-label="Close card details" className={styles.close} onClick={onClose} type="button">×</button>
      </Modal.Content>
    </Modal.Root>
  );
}
