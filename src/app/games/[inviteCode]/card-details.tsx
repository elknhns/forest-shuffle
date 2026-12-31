"use client";

import { Modal } from "@mantine/core";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { getSpecies, type CardFace } from "../../../game/engine/cards";
import styles from "./game-table.module.css";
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

/** Everything that is printed on a card, large enough to be read on a phone. */
export function CardDetails({ faces, onClose }: { faces: CardFace[]; onClose: () => void }) {
  // While the window closes, the card is still seen in it.
  const last = useRef(faces);
  if (faces.length > 0) {
    last.current = faces;
  }
  return (
    <Modal centered onClose={onClose} opened={faces.length > 0} title="Card details">
      {last.current.map((face) => {
        const { name, cost, text, bonus } = getSpecies(face.species);
        const { name: symbol } = ribbons[face.symbol];
        return (
          <div className={styles.inspect} key={face.image}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" src={face.image} />
            <div>
              <strong>{name}</strong>
              <p>{cost === 0 ? "Free to play" : `Costs ${cost} card${cost === 1 ? "" : "s"}`}</p>
              <p className={styles.symbol}><TreeSymbol symbol={face.symbol} /> {symbol} symbol</p>
              <p>{text}</p>
              {bonus && cost > 0 ? <p className="hint">You get the bonus when every card you pay with shows the {symbol} symbol.</p> : null}
            </div>
          </div>
        );
      })}
    </Modal>
  );
}
