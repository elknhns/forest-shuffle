"use client";

import React, { useState } from "react";

import { baseCards, cardFace, getSpecies, type CardFace, type Side, type SpeciesId } from "../../game/engine/cards";
import type { TreeView } from "../../game/engine/view";
import { ForestTree } from "../games/[inviteCode]/card-art";
import styles from "./learn.module.css";

function cardWith(species: SpeciesId, side: "tree" | Side): string {
  return baseCards.find((card) => cardFace(card, side)?.species === species)!.id;
}

const tree: TreeView = {
  id: "example",
  cardId: cardWith("oak", "tree"),
  slots: {
    top: [cardWith("red-squirrel", "top")],
    bottom: [cardWith("penny-bun", "bottom")],
    left: [cardWith("european-hare", "left")],
    right: [cardWith("red-fox", "right")]
  }
};

/** A full tree made of real cards; choosing a part explains it. */
export function ExampleTree() {
  const [face, setFace] = useState<CardFace>(() => cardFace(baseCards.find(({ id }) => id === tree.cardId)!, "tree")!);
  const species = getSpecies(face.species);
  return (
    <figure className={styles.example}>
      <ForestTree onInspect={([chosen]) => setFace(chosen)} target={null} tree={tree} />
      <figcaption aria-live="polite">
        <strong>{species.name}</strong>
        <span>Costs {species.cost} card{species.cost === 1 ? "" : "s"}. {species.text}</span>
        <span className="hint">Choose any part of the tree to read its card.</span>
      </figcaption>
    </figure>
  );
}
