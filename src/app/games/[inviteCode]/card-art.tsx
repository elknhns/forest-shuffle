import React from "react";

import { cardFace, getCard, getSpecies, saplingImage, sides, winterImage, type CardFace, type Side } from "../../../game/engine/cards";
import type { TreeView } from "../../../game/engine/view";
import styles from "./game-table.module.css";

export function cardName(cardId: string): string {
  return cardFaces(cardId).map((face) => getSpecies(face.species).name).join(" / ");
}

export function cardFaces(cardId: string): CardFace[] {
  const card = getCard(cardId);
  if (card.kind === "winter") {
    return [];
  }
  return card.kind === "tree" ? [card.face] : sides.flatMap((side) => cardFace(card, side) ?? []);
}

type CardArtProps = {
  cardId: string;
  /** The half that is played; the other one is faded. */
  side?: "tree" | Side;
  /** The halves that can be played where the card is held; any other one is grey. */
  playable?: ReadonlyArray<string>;
};

/** A whole card as it looks in a hand or in the clearing. */
export function CardArt({ cardId, side, playable }: CardArtProps) {
  const card = getCard(cardId);
  const axis = card.kind === "split" ? card.axis : "single";
  const played = side && cardFace(card, side)?.image;
  const open = playable && (["tree", ...sides] as const).filter((half) => playable.includes(half)).map((half) => cardFace(card, half)?.image);
  return (
    <span className={styles.art} data-axis={axis}>
      {card.kind === "winter" ? <Art src={winterImage} /> : cardFaces(cardId).map((face, index) => <Art blocked={open !== undefined && !open.includes(face.image)} faded={played !== undefined && played !== face.image} key={index} src={face.image} />)}
    </span>
  );
}

/** A card that nobody here may see. */
export function CardBack() {
  return <span className={styles.art} data-back=""><Art src={saplingImage} /></span>;
}

// The sliced artwork is already small, so it is served as is.
function Art({ src, faded = false, blocked = false }: { src: string; faded?: boolean; blocked?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" data-blocked={blocked || undefined} data-faded={faded || undefined} decoding="sync" draggable={false} src={src} />;
}

type ForestTreeProps = {
  tree: TreeView;
  /** Set while the player is choosing where to place a card. */
  target: { side: Side; selected: boolean; onSelect: () => void } | null;
  onInspect: (faces: CardFace[]) => void;
};

/** A tree with its dwellers tucked under the four sides, as on a real table. */
export function ForestTree({ tree, target, onInspect }: ForestTreeProps) {
  const treeFace = tree.cardId ? cardFaces(tree.cardId)[0] : null;
  const name = treeFace ? getSpecies(treeFace.species).name : "Sapling";

  return (
    <div className={styles.tree} data-target={target ? "" : undefined}>
      <button
        aria-label={treeFace ? `${name}: details` : "Sapling"}
        className={styles.trunk}
        disabled={!treeFace}
        onClick={() => treeFace && onInspect([treeFace])}
        title={name}
        type="button"
      >
        <Art src={treeFace?.image ?? saplingImage} />
      </button>
      {sides.map((side) => {
        const faces = tree.slots[side].flatMap((cardId) => cardFace(getCard(cardId), side) ?? []);
        const top = faces.at(-1);
        if (target?.side === side) {
          return (
            <button
              aria-label={`Place on the ${side} of ${name}`}
              aria-pressed={target.selected}
              className={`${styles.slot} ${styles.target}`}
              data-side={side}
              key={side}
              onClick={target.onSelect}
              type="button"
            >
              {top ? <Art src={top.image} /> : "+"}
            </button>
          );
        }
        if (!top) {
          return null;
        }
        const dweller = getSpecies(top.species).name;
        return (
          <button
            aria-label={`${dweller}${faces.length > 1 ? ` ×${faces.length}` : ""}: details`}
            className={styles.slot}
            data-side={side}
            key={side}
            onClick={() => onInspect([top])}
            title={dweller}
            type="button"
          >
            <Art src={top.image} />
            {faces.length > 1 ? <span className={styles.stack}>×{faces.length}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
