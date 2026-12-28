import React from "react";

import { getCard, getSpecies, type TreeSpecies } from "../../../game/engine/cards";
import type { PlayOption } from "../../../game/engine/options";
import { CardArt, cardName } from "./card-art";
import styles from "./payment-zone.module.css";
import { bonusOf, leavesOf } from "./play-panel";

/** The ribbon behind each symbol on the cards, and what can be read on it. */
const ribbons: Record<TreeSpecies, { name: string; color: string; ink: string }> = {
  linden: { name: "yellow", color: "#f2cb0d", ink: "#17302c" },
  oak: { name: "brown", color: "#9a5a14", ink: "#ffffff" },
  "silver-fir": { name: "blue", color: "#2d6288", ink: "#ffffff" },
  birch: { name: "light green", color: "#4cb938", ink: "#17302c" },
  beech: { name: "dark green", color: "#244a26", ink: "#ffffff" },
  sycamore: { name: "red", color: "#ab1a27", ink: "#ffffff" },
  "douglas-fir": { name: "pale blue", color: "#b4bede", ink: "#17302c" },
  "horse-chestnut": { name: "orange", color: "#f8741a", ink: "#17302c" }
};

const leaves = (count: number, name: string) => `${count} ${name} ${count === 1 ? "leaf" : "leaves"}`;

/** The picture of a tree card, from which its symbol is cut out. */
function pictureOf(symbol: TreeSpecies): string | undefined {
  const card = getCard(`${symbol}-1`);
  return card.kind === "tree" ? card.face.image : undefined;
}

type PaymentZoneProps = {
  cardId: string;
  option: PlayOption;
  payment: string[];
  /** Whether a card of the hand is held above it. */
  over: boolean;
  onTakeBack: (cardId: string) => void;
};

/** Where cards of the hand are dropped to pay for the card above; nothing is final before it is played. */
export function PaymentZone({ cardId, option, payment, over, onTakeBack }: PaymentZoneProps) {
  const missing = option.cost - payment.length;
  const bonus = bonusOf(option);
  const symbol = option.face?.symbol;
  const ribbon = symbol && ribbons[symbol];
  const lights = leavesOf(option, payment);
  const lit = lights.filter((light) => light === "lit").length;
  const result = lights.includes("missed") ? "lost" : lit === option.cost ? "earned" : "open";

  return (
    <section aria-label="Pay for a card" className={styles.panel} style={{ "--count": option.cost, "--ribbon": ribbon?.color, "--ribbon-ink": ribbon?.ink } as React.CSSProperties}>
      <div className={styles.playing}>
        <div className={styles.card} data-card={cardId}><CardArt cardId={cardId} side={option.as === "sapling" ? undefined : option.as} /></div>
        <div>
          <h2>{option.face ? getSpecies(option.face.species).name : "Sapling"}</h2>
          <p className={styles.cost}>Costs {option.cost} card{option.cost === 1 ? "" : "s"}</p>
          {bonus && ribbon ? (
            <>
              <div aria-label={`${lit} of ${leaves(option.cost, ribbon.name)}`} className={styles.leaves} role="img">
                {lights.map((light, index) => <span data-light={light} key={index} style={{ backgroundImage: `url(${pictureOf(symbol)})` }} />)}
              </div>
              <p className={styles.bonus} data-result={result}>
                <strong>{result === "earned" ? "You get the bonus" : result === "lost" ? "No bonus with these cards" : `Bonus with ${leaves(option.cost, ribbon.name)}`}</strong>
                <span>{bonus}</span>
              </p>
            </>
          ) : <p>Any card will do.</p>}
        </div>
      </div>
      <div className={styles.zone} data-full={missing <= 0} data-over={over} data-payment="">
        <p aria-live="polite">{missing > 0 ? `Drop ${missing}${payment.length > 0 ? " more" : ""} card${missing === 1 ? "" : "s"} here to pay` : `${payment.length === 1 ? "This card goes" : "These cards go"} to the clearing`}</p>
        <div className={styles.slots}>
          {payment.map((paid) => (
            <button aria-label={`Take back ${cardName(paid)}`} className={styles.card} data-card={paid} key={paid} onClick={() => onTakeBack(paid)} title="Take back" type="button"><CardArt cardId={paid} /></button>
          ))}
          {Array.from({ length: Math.max(0, missing) }, (_, index) => <span aria-hidden="true" className={styles.empty} key={index}>+</span>)}
        </div>
      </div>
    </section>
  );
}

/** Whether this point of the window lies above the zone, or on the panel around it. */
export function isOverPayment(x: number, y: number): boolean {
  const panel = document.querySelector("[data-payment]")?.parentElement?.getBoundingClientRect();
  return panel !== undefined && x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom;
}
