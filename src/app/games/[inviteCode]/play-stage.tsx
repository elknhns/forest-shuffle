import React from "react";

import { Slide } from "../../components/slide";
import { getCard, getSpecies, saplingImage, type Side } from "../../../game/engine/cards";
import type { PlayOption } from "../../../game/engine/options";
import { CardArt, cardName } from "./card-art";
import { bonusOf, leavesOf } from "./play-panel";
import styles from "./play-stage.module.css";
import { ribbons, TreeSymbol } from "./symbols";

const places: Record<Side, string> = { top: "at the top", bottom: "at the bottom", left: "on the left", right: "on the right" };
const cardsOf = (count: number) => `${count} card${count === 1 ? "" : "s"}`;

type PlayStageProps = {
  cardId: string;
  /** All ways to play this card, and those that fit where it was dropped. */
  options: PlayOption[];
  fitting: PlayOption[];
  chosen: PlayOption | null;
  payment: string[];
  /** The card makes room while a tree has to be pressed, and less of it while its half can be pressed as well. */
  aside: "tree" | "half" | null;
  /** Whether another place can still be chosen on the ground. */
  movable: boolean;
  /** How many points a Roe Deer would bring, and why. */
  worth: { points: number; reason: string } | null;
  busy: boolean;
  /** Whether a card of the hand is held above it. */
  over: boolean;
  onChoose: (option: PlayOption) => void;
  onTakeBack: (cardId: string) => void;
  onRead: (cardId: string) => void;
};

/** The card that is being played, large in the middle of the screen. Its halves are pressed directly, and below it is where it is paid. */
export function PlayStage({ cardId, options, fitting, chosen, payment, aside, movable, worth, busy, over, onChoose, onTakeBack, onRead }: PlayStageProps) {
  const card = getCard(cardId);
  const flipped = chosen?.as === "sapling";
  const halves = card.kind === "split" ? options.filter(({ as }) => as !== "sapling") : [];
  const open = fitting.filter(({ as }) => as !== "sapling");
  const playable = chosen && !flipped ? [chosen.as] : open.map(({ as }) => as);
  const paying = chosen !== null && chosen.cost > 0 && !chosen.blocked && !aside;
  return (
    <section aria-label="Play a card" className={styles.stage} data-aside={aside ?? undefined} data-paying={paying} data-stage="">
      <div className={styles.card} data-card={cardId} data-flipped={flipped}>
        <div className={styles.turning}>
          <div className={styles.front} inert={flipped}>
            <CardArt cardId={cardId} playable={playable} />
            {halves.map((option) => (
              <button
                aria-label={`${nameOf(option)}: ${option.as[0].toUpperCase()}${option.as.slice(1)} half, ${option.cost === 0 ? "free" : `costs ${option.cost}`}`}
                aria-pressed={chosen?.as === option.as}
                className={styles.half}
                data-side={option.as}
                disabled={busy || !open.some(({ as }) => as === option.as)}
                key={option.as}
                onClick={() => onChoose(option)}
                title={getSpecies(option.face!.species).text}
                type="button"
              />
            ))}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" className={styles.back} src={saplingImage} />
        </div>
        <button aria-label={`Details of ${cardName(cardId)}`} className={styles.read} onClick={() => onRead(cardId)} title="Card details" type="button">i</button>
      </div>
      <Info chosen={chosen} movable={movable} open={open} options={options} payment={payment} worth={worth} />
      {paying ? <PaymentZone onTakeBack={onTakeBack} option={chosen} over={over} payment={payment} /> : null}
    </section>
  );
}

function nameOf({ face }: PlayOption): string {
  return face ? getSpecies(face.species).name : "Sapling";
}

type InfoProps = Pick<PlayStageProps, "chosen" | "movable" | "options" | "payment" | "worth"> & { open: PlayOption[] };

/** Below the card: what it is, what it costs, and what is to be done next. */
function Info({ chosen, open, options, payment, movable, worth }: InfoProps) {
  if (!chosen) {
    const ways = open.map((option) => `${nameOf(option)} ${places[option.as as Side]}`);
    return (
      <Slide as="div" aria-live="polite" className={styles.info}>
        <h2>{open.length > 0 ? "Press a half to choose it" : "This card cannot be played now"}</h2>
        <p>{open.length > 0 ? ways.join(", or ") : (options.find(({ blocked }) => blocked)?.blocked ?? "There is no room for it at this tree")}</p>
      </Slide>
    );
  }
  const { cost, face, blocked } = chosen;
  const bonus = bonusOf(chosen);
  const ribbon = face && ribbons[face.symbol];
  const lights = leavesOf(chosen, payment);
  const lit = lights.filter((light) => light === "lit").length;
  const result = lights.includes("missed") ? "lost" : lit === cost ? "earned" : "open";
  const leaves = ribbon && `${cost} ${ribbon.name} ${cost === 1 ? "leaf" : "leaves"}`;
  return (
    <Slide as="div" aria-live="polite" className={styles.info} style={{ "--ribbon": ribbon?.color, "--ribbon-ink": ribbon?.ink } as React.CSSProperties}>
      <h2>{nameOf(chosen)}</h2>
      <p>{blocked ?? (face ? (cost === 0 ? "Free" : `Costs ${cardsOf(cost)}`) : "Free, face down")}</p>
      {worth ? <p className={styles.worth}><strong>{worth.points} points if played now</strong><span>{worth.reason}</span></p> : null}
      {bonus && leaves && cost > 0 && !blocked ? (
        <div className={styles.bonus} data-result={result}>
          <div aria-label={`${lit} of ${leaves}`} className={styles.leaves} role="img">
            {lights.map((light, index) => <TreeSymbol key={index} light={light} symbol={face!.symbol} />)}
          </div>
          <p>
            <strong>{result === "earned" ? "You get the bonus" : result === "lost" ? "No bonus with these cards" : `Bonus with ${leaves}`}</strong>
            <span>{bonus}</span>
          </p>
        </div>
      ) : null}
      {chosen.treeIds && movable ? <p className={styles.next}>Now press the tree it belongs to</p> : null}
      {chosen.spots && movable ? <p className={styles.next}>Press the ground to choose another place</p> : null}
    </Slide>
  );
}

type PaymentZoneProps = { option: PlayOption; payment: string[]; over: boolean; onTakeBack: (cardId: string) => void };

/** Where cards of the hand are dropped to pay for the card above; nothing is final before it is played. */
function PaymentZone({ option, payment, over, onTakeBack }: PaymentZoneProps) {
  const missing = option.cost - payment.length;
  return (
    <Slide as="section" aria-label="Pay for a card" className={styles.zone} data-full={missing <= 0} data-over={over} style={{ "--count": option.cost } as React.CSSProperties}>
      <p aria-live="polite">{missing > 0 ? `Drop ${missing}${payment.length > 0 ? " more" : ""} card${missing === 1 ? "" : "s"} here to pay` : `${payment.length === 1 ? "This card goes" : "These cards go"} to the clearing`}</p>
      <div className={styles.slots}>
        {payment.map((paid) => (
          <button aria-label={`Take back ${cardName(paid)}`} className={styles.slot} data-card={paid} key={paid} onClick={() => onTakeBack(paid)} title="Take back" type="button"><CardArt cardId={paid} /></button>
        ))}
        {Array.from({ length: Math.max(0, missing) }, (_, index) => <span aria-hidden="true" className={styles.empty} key={index}>+</span>)}
      </div>
    </Slide>
  );
}

/** Whether a card that is dropped at this point of the window is meant to pay. */
export function isOverPayment(x: number, y: number): boolean {
  const stage = document.querySelector("[data-stage]")?.getBoundingClientRect();
  return stage !== undefined && x >= stage.left && x <= stage.right && y >= stage.top && y <= stage.bottom;
}
