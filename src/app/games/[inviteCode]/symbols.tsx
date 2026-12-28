import React from "react";

import { getCard, getSpecies, treeSpecies, type TreeSpecies } from "../../../game/engine/cards";
import { countSymbol } from "../../../game/engine/forest";
import type { TreeView } from "../../../game/engine/view";
import styles from "./symbols.module.css";

/** The ribbon behind each symbol on the cards, and what can be read on it. */
export const ribbons: Record<TreeSpecies, { name: string; color: string; ink: string }> = {
  linden: { name: "yellow", color: "#f2cb0d", ink: "#17302c" },
  oak: { name: "brown", color: "#9a5a14", ink: "#ffffff" },
  "silver-fir": { name: "blue", color: "#2d6288", ink: "#ffffff" },
  birch: { name: "light green", color: "#4cb938", ink: "#17302c" },
  beech: { name: "dark green", color: "#244a26", ink: "#ffffff" },
  sycamore: { name: "red", color: "#ab1a27", ink: "#ffffff" },
  "douglas-fir": { name: "pale blue", color: "#b4bede", ink: "#17302c" },
  "horse-chestnut": { name: "orange", color: "#f8741a", ink: "#17302c" }
};

/** The symbol of a tree, cut out of the picture of its card. */
export function TreeSymbol({ symbol, light }: { symbol: TreeSpecies; light?: string }) {
  const card = getCard(`${symbol}-1`);
  const picture = card.kind === "tree" ? card.face.image : undefined;
  return <span className={styles.symbol} data-light={light} style={{ backgroundImage: `url(${picture})` }} />;
}

type SymbolCountsProps = {
  forest: TreeView[];
  owner: string;
  /** The symbols that matter for the card that is being played. */
  lit: TreeSpecies[];
};

/** How often each tree symbol lies in a forest, on trees and on dwellers. A Roe Deer scores for them. */
export function SymbolCounts({ forest, owner, lit }: SymbolCountsProps) {
  return (
    <ul aria-label={`Tree symbols of ${owner}`} className={styles.counts}>
      {treeSpecies.map((symbol) => {
        const count = countSymbol(forest, symbol);
        const { name } = getSpecies(symbol);
        return (
          <li data-lit={lit.includes(symbol)} data-none={count === 0} key={symbol} title={`${name}: ${count}`}>
            <TreeSymbol symbol={symbol} />
            <span className={styles.name}>{name}</span>
            <b>{count}</b>
          </li>
        );
      })}
    </ul>
  );
}
