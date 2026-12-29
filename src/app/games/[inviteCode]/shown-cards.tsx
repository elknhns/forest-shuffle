import React, { useRef, type CSSProperties } from "react";

import { saplingImage } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import { MOST_CARDS, openingsOf, rowsOf, slotsOf, TURN, WINTER, type Opening } from "../../../game/scene-time";
import { CardArt } from "./card-art";
import styles from "./game-table.module.css";

/** One place among the shown cards. Null is a card that stays secret. */
type Shown = { cardId: string | null; opening?: Opening };

/** The cards of a scene for whoever does not see the 3D world, place by place; winter cards lie in the place of the card that follows them. */
function placesOf(event: EventView): Shown[][] {
  if (event.type === "pay") {
    return event.cards.map((cardId) => [{ cardId }]);
  }
  if (event.type === "winter") {
    return [[{ cardId: `winter-${event.stage}` }]];
  }
  if (event.type !== "draw" && event.type !== "reveal") {
    return [];
  }
  const openings = openingsOf(event);
  const cardIn = (slot: number) => (event.type === "draw" ? (event.cards[slot]?.cardId ?? null) : event.cardId);
  return Array.from({ length: slotsOf(event) }, (_, slot) => {
    const here = openings.filter((opening) => opening.slot === slot);
    return here.length > 0 ? here.map((opening) => ({ opening, cardId: opening.winter === null ? cardIn(slot) : `winter-${opening.winter}` })) : [{ cardId: cardIn(slot) }];
  });
}

function CardBack() {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className={styles.art} data-back=""><img alt="" src={saplingImage} /></span>;
}

/** When a card that is turned over does what; the scene and its animations begin together. */
const timesOf = ({ comesAt, comesMs, at, flipAt, openAt, winter }: Opening) =>
  ({ "--comes": `${comesAt}ms`, "--coming": `${comesMs}ms`, "--from": `${at}ms`, "--tremble": `${TURN.trembleMs}ms`, "--turns": `${flipAt}ms`, "--flip": `${openAt - flipAt}ms`, "--fades": `${openAt + (winter === null ? 0 : WINTER.seenMs)}ms`, "--fading": `${WINTER.fadeMs}ms` }) as CSSProperties;

export function ShownCards({ event }: { event: EventView }) {
  // The last winter card stays where it was turned over while the storm begins.
  const before = useRef(event);
  const shown = event.type === "winter" && (before.current.type === "draw" || before.current.type === "reveal") ? before.current : event;
  before.current = shown;
  const places = placesOf(shown).slice(0, MOST_CARDS);
  return places.length === 0 ? null : (
    <div aria-hidden="true" className={styles.shown} key={shown.id} style={{ "--count": Math.ceil(places.length / rowsOf(places.length)) } as CSSProperties}>
      {places.map((cards, place) => (
        <span className={styles.shownPlace} key={place}>
          {cards.map(({ cardId, opening }, index) => (
            <span className={styles.card} data-follows={index > 0 || undefined} data-leaves={index < cards.length - 1 || undefined} data-tense={opening?.tense || undefined} data-turns={opening ? "" : undefined} key={index} style={opening && timesOf(opening)}>
              {cardId ? <CardArt cardId={cardId} /> : <CardBack />}
              {opening && cardId ? <CardBack /> : null}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
