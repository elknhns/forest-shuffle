import React, { useLayoutEffect, useRef } from "react";

import { HAND_LIMIT } from "../../../game/engine/state";
import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";
import { HandCount } from "./hand-count";

export type HandRole = "playing" | "cave" | null;
export type DragPhase = "move" | "drop" | "cancel";
/** `home` is true above the hand itself. */
export type DragPoint = { x: number; y: number; home: boolean };
type HandProps = {
  cards: string[];
  /** Cards that lie on the table for now, but still belong to the player. */
  laidOut: string[];
  roleOf: (cardId: string) => HandRole;
  /** While an effect allows only some cards, the parts of this one that it allows. */
  allowed?: (cardId: string) => string[];
  enabled: boolean;
  onSelect: (cardId: string) => void;
  /** The card that is in the air at the moment. */
  pulledId?: string;
  /** Whether a card can be pulled out of the hand. */
  loose: boolean;
  /** Always tells how a pull ended, also when no card may be pulled any more. */
  onDrag: (cardId: string, at: DragPoint, phase: DragPhase) => void;
};

/** A card leaves the hand once it is pulled this far; a finger has to go up, because sideways the hand scrolls. */
const PULL_PX = 8;

/** The player's cards, fanned out at the bottom wherever the camera is. */
export function Hand({ cards, laidOut, roleOf, allowed, enabled, onSelect, pulledId, loose, onDrag }: HandProps) {
  const held = cards.filter((cardId) => !laidOut.includes(cardId));
  const section = useRef<HTMLElement>(null);
  const pull = useRef<{ cardId: string; x: number; y: number; mouse: boolean; pulled: boolean } | null>(null);
  /** The browser still reports a click after a pull, which must not choose the card as well. */
  const justPulled = useRef(false);
  const before = useRef(cards);

  // On a phone the hand is wider than the picture, so a new card may lie beyond its edge.
  // Before `Gliding` looks where the cards are now, so that this movement is part of theirs.
  useLayoutEffect(() => {
    const isNew = cards.some((cardId) => !before.current.includes(cardId));
    before.current = cards;
    if (isNew) {
      section.current?.lastElementChild?.scrollIntoView({ block: "nearest", inline: "end" });
    }
  }, [cards]);

  function pointOf({ clientX: x, clientY: y }: React.PointerEvent): DragPoint {
    const { left, right, top, bottom } = section.current!.getBoundingClientRect();
    return { x, y, home: x >= left && x <= right && y >= top && y <= bottom };
  }
  function move(event: React.PointerEvent<HTMLButtonElement>) {
    const grip = pull.current;
    if (!grip || !loose) {
      return;
    }
    const [aside, up] = [Math.abs(event.clientX - grip.x), grip.y - event.clientY];
    if (!grip.pulled && (grip.mouse ? Math.hypot(aside, up) > PULL_PX : up > Math.max(PULL_PX, aside))) {
      grip.pulled = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (grip.pulled) {
      onDrag(grip.cardId, pointOf(event), "move");
    }
  }
  function end(event: React.PointerEvent<HTMLButtonElement>, phase: "drop" | "cancel") {
    const grip = pull.current;
    pull.current = null;
    if (grip?.pulled) {
      justPulled.current = true;
      setTimeout(() => {
        justPulled.current = false;
      });
      onDrag(grip.cardId, pointOf(event), phase);
    }
  }

  return (
    <section aria-label="Your hand" className={styles.hand} ref={section}>
      <HandCount count={cards.length} limit={HAND_LIMIT} />
      {held.map((cardId, index) => {
        const role = roleOf(cardId);
        const parts = allowed?.(cardId);
        return (
          <button
            aria-disabled={!enabled}
            aria-label={`${cardName(cardId)}${role ? `, ${role}` : ""}${parts?.length === 0 ? ", not allowed now" : ""}`}
            aria-pressed={role !== null}
            className={styles.card}
            data-card={cardId}
            data-pulled={cardId === pulledId || undefined}
            data-role={role}
            data-waiting={!enabled}
            key={cardId}
            onClick={() => enabled && !justPulled.current && onSelect(cardId)}
            onPointerCancel={(event) => end(event, "cancel")}
            onPointerDown={({ button, clientX, clientY, currentTarget, pointerId, pointerType }) => {
              const mouse = pointerType === "mouse";
              pull.current = button === 0 ? { cardId, x: clientX, y: clientY, mouse, pulled: false } : null;
              // A fast mouse has left the card before it moves for the first time; a finger is followed anyway.
              if (button === 0 && mouse && loose) {
                currentTarget.setPointerCapture(pointerId);
              }
            }}
            onPointerMove={move}
            onPointerUp={(event) => end(event, "drop")}
            style={{ "--fan": index - (held.length - 1) / 2 } as React.CSSProperties}
            title={cardName(cardId)}
            type="button"
          >
            <CardArt cardId={cardId} playable={parts} />
            {role ? <span className={styles.role}>{role}</span> : null}
          </button>
        );
      })}
    </section>
  );
}
