import React, { useEffect, useLayoutEffect, useRef } from "react";

import { HAND_LIMIT } from "../../../game/engine/state";
import { useCardReading } from "./card-details";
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
  /** While only some cards are allowed, the parts of this one that are; undefined for all of it. */
  allowed?: (cardId: string) => string[] | undefined;
  enabled: boolean;
  onSelect: (cardId: string) => void;
  /** The card that is in the air at the moment. */
  pulledId?: string;
  /** Whether a card can be pulled out of the hand. */
  loose: boolean;
  /** Below the edge of the screen; its place stays free, so nothing else moves. */
  hidden?: boolean;
  /** Always tells how a pull ended, also when no card may be pulled any more. */
  onDrag: (cardId: string, at: DragPoint, phase: DragPhase) => void;
  /** Works at any time, also while no card can be played. */
  onRead: (cardId: string) => void;
};

/** A card leaves the hand once it is pulled this far; a finger has to go up, because sideways the hand scrolls. */
const PULL_PX = 8;

/** The pointer that holds a card, and since where. Other fingers may touch the hand meanwhile. */
type Pull = { cardId: string; pointerId: number; x: number; y: number; mouse: boolean; pulled: boolean };

/** The player's cards, fanned out at the bottom wherever the camera is. */
export function Hand({ cards, laidOut, roleOf, allowed, enabled, onSelect, pulledId, loose, hidden = false, onDrag, onRead }: HandProps) {
  const held = cards.filter((cardId) => !laidOut.includes(cardId));
  const section = useRef<HTMLElement>(null);
  const pull = useRef<Pull | null>(null);
  /** The browser still reports a click after a pull, which must not choose the card as well. */
  const justPulled = useRef(false);
  const before = useRef(cards);
  const reading = useCardReading((cardId) => {
    // The finger that still holds it does not pull it out as well.
    pull.current = null;
    onRead(cardId);
  });

  // On a phone the hand is wider than the picture, so a new card may lie beyond its edge.
  // Before `Gliding` looks where the cards are now, so that this movement is part of theirs.
  useLayoutEffect(() => {
    const isNew = cards.some((cardId) => !before.current.includes(cardId));
    before.current = cards;
    if (isNew) {
      section.current?.lastElementChild?.scrollIntoView({ block: "nearest", inline: "end" });
    }
  }, [cards]);

  // The same goes for a card that is one of the few to choose from.
  const useful = allowed ? held.filter((cardId) => allowed(cardId)?.length !== 0) : [];
  const wanted = useful.length < held.length ? useful[0] : undefined;
  useEffect(() => {
    section.current?.querySelector(`[data-card="${wanted}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [wanted]);

  function pointOf({ clientX: x, clientY: y }: { clientX: number; clientY: number }): DragPoint {
    const { left, right, top, bottom } = section.current!.getBoundingClientRect();
    return { x, y, home: x >= left && x <= right && y >= top && y <= bottom };
  }
  function begin(event: React.PointerEvent<HTMLButtonElement>, cardId: string) {
    const { button, clientX: x, clientY: y, currentTarget, isPrimary, pointerId, pointerType } = event;
    const grip = pull.current;
    // Another finger does not take the card out of the first one.
    if (button !== 0 || (grip && grip.pointerId !== pointerId && !isPrimary)) {
      return;
    }
    // The end of an earlier pull was never reported.
    end(event, "cancel");
    const mouse = pointerType === "mouse";
    pull.current = { cardId, pointerId, x, y, mouse, pulled: false };
    if (mouse && loose) {
      currentTarget.setPointerCapture(pointerId);
    }
  }
  function move(event: PointerEvent) {
    const grip = pull.current;
    if (!grip || grip.pointerId !== event.pointerId || !loose) {
      return;
    }
    // The button was let go where the page could not see it, for example in a menu of the system.
    if (grip.mouse && event.buttons === 0) {
      end(event, "cancel");
      return;
    }
    const [aside, up] = [Math.abs(event.clientX - grip.x), grip.y - event.clientY];
    grip.pulled ||= grip.mouse ? Math.hypot(aside, up) > PULL_PX : up > Math.max(PULL_PX, aside);
    if (grip.pulled) {
      onDrag(grip.cardId, pointOf(event), "move");
    }
  }
  function end(at: { clientX: number; clientY: number }, phase: "drop" | "cancel") {
    const grip = pull.current;
    pull.current = null;
    if (grip?.pulled) {
      justPulled.current = true;
      setTimeout(() => {
        justPulled.current = false;
      });
      onDrag(grip.cardId, pointOf(at), phase);
    }
  }

  // The whole window listens, because a card that moves within the hand or leaves it would miss how its pull ends.
  const follow = useRef({ move, end });
  useLayoutEffect(() => {
    follow.current = { move, end };
  });
  useEffect(() => {
    const holds = ({ pointerId }: PointerEvent) => pull.current?.pointerId === pointerId;
    const onMove = (event: PointerEvent) => follow.current.move(event);
    const onUp = (event: PointerEvent) => holds(event) && follow.current.end(event, "drop");
    const onCancel = (event: PointerEvent) => holds(event) && follow.current.end(event, "cancel");
    const onBlur = () => pull.current && follow.current.end({ clientX: pull.current.x, clientY: pull.current.y }, "cancel");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <section aria-label="Your hand" className={styles.hand} data-hidden={hidden || undefined} inert={hidden} ref={section}>
      <HandCount count={cards.length} limit={HAND_LIMIT} />
      {held.map((cardId, index) => {
        const role = roleOf(cardId);
        const parts = allowed?.(cardId);
        const read = reading(cardId);
        return (
          <button
            key={cardId}
            {...read}
            aria-disabled={!enabled}
            aria-label={`${cardName(cardId)}${role ? `, ${role}` : ""}${parts?.length === 0 ? ", not allowed now" : ""}`}
            aria-pressed={role !== null}
            className={styles.card}
            data-card={cardId}
            data-pulled={cardId === pulledId || undefined}
            data-role={role}
            data-waiting={!enabled}
            onClick={() => enabled && !justPulled.current && onSelect(cardId)}
            onPointerDown={(event) => {
              read.onPointerDown(event);
              begin(event, cardId);
            }}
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
