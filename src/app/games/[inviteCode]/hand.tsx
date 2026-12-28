import React, { useRef } from "react";

import { HAND_LIMIT } from "../../../game/engine/state";
import { CardArt, cardName } from "./card-art";
import styles from "./game-table.module.css";
import { HandCount } from "./hand-count";

export type HandRole = "playing" | "payment" | "cave" | null;
export type DragPhase = "move" | "drop" | "cancel";
/** `home` is true above the hand itself. */
export type DragPoint = { x: number; y: number; home: boolean };
type HandProps = {
  cards: string[];
  roleOf: (cardId: string) => HandRole;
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
export function Hand({ cards, roleOf, enabled, onSelect, pulledId, loose, onDrag }: HandProps) {
  const section = useRef<HTMLElement>(null);
  const pull = useRef<{ cardId: string; x: number; y: number; mouse: boolean; pulled: boolean } | null>(null);
  /** The browser still reports a click after a pull, which must not choose the card as well. */
  const justPulled = useRef(false);

  function pointOf({ clientX: x, clientY: y }: React.PointerEvent): DragPoint {
    const { left, right, top, bottom } = section.current!.getBoundingClientRect();
    return { x, y, home: x >= left && x <= right && y >= top && y <= bottom };
  }
  function move(event: React.PointerEvent<HTMLButtonElement>) {
    const held = pull.current;
    if (!held || !loose) {
      return;
    }
    const [aside, up] = [Math.abs(event.clientX - held.x), held.y - event.clientY];
    if (!held.pulled && (held.mouse ? Math.hypot(aside, up) > PULL_PX : up > Math.max(PULL_PX, aside))) {
      held.pulled = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (held.pulled) {
      onDrag(held.cardId, pointOf(event), "move");
    }
  }
  function end(event: React.PointerEvent<HTMLButtonElement>, phase: "drop" | "cancel") {
    const held = pull.current;
    pull.current = null;
    if (held?.pulled) {
      justPulled.current = true;
      setTimeout(() => {
        justPulled.current = false;
      });
      onDrag(held.cardId, pointOf(event), phase);
    }
  }

  return (
    <section aria-label="Your hand" className={styles.hand} ref={section}>
      <HandCount count={cards.length} limit={HAND_LIMIT} />
      {cards.map((cardId, index) => {
        const role = roleOf(cardId);
        return (
          <button
            aria-disabled={!enabled}
            aria-label={`${cardName(cardId)}${role ? `, ${role}` : ""}`}
            aria-pressed={role !== null}
            className={styles.card}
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
            style={{ "--fan": index - (cards.length - 1) / 2 } as React.CSSProperties}
            title={cardName(cardId)}
            type="button"
          >
            <CardArt cardId={cardId} />
            {role ? <span className={styles.role}>{role}</span> : null}
          </button>
        );
      })}
    </section>
  );
}
