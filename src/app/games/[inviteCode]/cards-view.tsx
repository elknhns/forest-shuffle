import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { CardFace, Side } from "../../../game/engine/cards";
import { spotsOf } from "../../../game/engine/forest-spots";
import type { PlayAs } from "../../../game/engine/state";
import type { PlayerView } from "../../../game/engine/view";
import { ForestTree } from "./card-art";
import { rowsOf } from "./card-rows";
import { useBiomes } from "./biome-context";
import styles from "./game-table.module.css";

export type Target = { side: Side; selected: boolean; onSelect: () => void };

/** Everything in pixels; `edge` is what `.cards` keeps free at the sides. A small forest gets larger cards. */
const desktop = { tree: 88, few: 118, gap: 16, edge: 24 };
const phone = { tree: 58, few: 78, gap: 8, edge: 8 };
const PHONE_WIDTH = 760;
const FEW = 4;

/** Where a tree may be planted, while the player is choosing. */
export type Plots = { spots: number[]; /** Spots of trees that have room for the card in the air. */ trees: number[]; chosen: number | null; onSelect: (spot: number) => void };

type CardsViewProps = {
  player: PlayerView;
  seat: number;
  own: boolean;
  /** Without a 3D ground to lie on, the cards bring their own. */
  grounded: boolean;
  target: (treeId: string) => Target | null;
  /** How many winter cards were turned over; the ground turns white, the cards never do. */
  winter: number;
  plots: Plots | null;
  /** What everybody watches being planted. */
  arriving: { treeId: string; as: PlayAs } | null;
  onInspect: (faces: CardFace[]) => void;
};

/** A forest as its real cards, tree beside tree in the order in which they were planted. */
export function CardsView({ player, seat, own, grounded, target, winter, plots, arriving, onInspect }: CardsViewProps) {
  const ground = useRef<HTMLElement>(null);
  const width = useWidth(ground);
  const { soil, grass } = useBiomes()(seat);
  const taken = spotsOf(player.forest);
  const targets = player.forest.map(({ id }) => target(id));
  const choosing = targets.some((side) => side !== null);
  // Where exactly it will stand only matters in 3D, so here it simply joins the end.
  const free = plots && plots.spots.length > 0 ? (plots.spots.find((spot) => spot === plots.chosen) ?? plots.spots[0]) : null;

  const sizes = width <= PHONE_WIDTH ? phone : desktop;
  const tree = player.forest.length <= FEW ? sizes.few : sizes.tree;
  const has = (index: number, side: Side) => targets[index]?.side === side || (player.forest[index]?.slots[side].length ?? 0) > 0;
  const widths = player.forest.map((_, index) => tree * (1 + (has(index, "left") ? 0.5 : 0) + (has(index, "right") ? 0.5 : 0)));
  const rows = rowsOf(free === null ? widths : [...widths, tree], width - 2 * sizes.edge, sizes.gap);

  // The forest scrolls on its own, so bring what the player has to press into view.
  const planting = free !== null;
  useEffect(() => {
    const wanted = choosing ? "[data-target]" : planting ? "[data-plot]" : null;
    if (wanted) {
      ground.current?.querySelector(wanted)?.scrollIntoView({ block: "center", inline: "center" });
    }
  }, [choosing, planting]);
  const arrived = arriving !== null && player.forest.some(({ id }) => id === arriving.treeId);
  useEffect(() => {
    if (arriving && arrived) {
      ground.current?.querySelector(`[data-tree="${arriving.treeId}"]`)?.scrollIntoView({ block: "center", inline: "center" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, arriving?.treeId]);

  return (
    <section aria-label={`Cards of ${player.name}`} className={styles.cards} data-grounded={grounded} data-winter={winter} ref={ground} style={{ "--soil": soil.earth, "--grass": grass.lush, "--tree": `${tree}px` } as React.CSSProperties}>
      {rows.length === 0 ? (
        <p className={styles.empty}>{own ? "Your land is still bare. Play a tree, or plant any card face down as a sapling." : `${player.name} has not planted anything yet.`}</p>
      ) : (
        // All trees are siblings, so that one that moves to another row stays the same element.
        <div className={styles.rows} key={player.id} style={{ columnGap: sizes.gap }}>
          {rows.flatMap((row, line) => {
            // Halves above and below only take room in a row that has some; the trunks always form a line.
            const room = { "--up": row.some((index) => has(index, "top")) ? 1 : 0, "--down": row.some((index) => has(index, "bottom")) ? 1 : 0 } as React.CSSProperties;
            const cards = row.map((index) => {
              const planted = player.forest[index];
              if (!planted) {
                return (
                  <button aria-label="Plant here" aria-pressed={free === plots?.chosen} className={`${styles.planted} ${styles.plot}`} data-plot="" data-spot={free!} key="plot" onClick={() => plots?.onSelect(free!)} style={room} type="button">
                    +
                  </button>
                );
              }
              const spot = taken[index];
              const welcome = plots?.trees.includes(spot) ?? false;
              return (
                <div className={styles.planted} data-arriving={planted.id === arriving?.treeId ? arriving.as : undefined} data-spot={spot} data-tree={planted.id} data-welcome={welcome ? (spot === plots?.chosen ? "chosen" : "open") : undefined} key={planted.id} style={{ ...room, "--turn": index } as React.CSSProperties}>
                  <ForestTree onInspect={onInspect} target={targets[index]} tree={planted} />
                </div>
              );
            });
            return line === 0 ? cards : [<span aria-hidden="true" className={styles.rowEnd} key={`row-${line}`} />, ...cards];
          })}
        </div>
      )}
    </section>
  );
}

function useWidth(element: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(1280);
  useLayoutEffect(() => {
    const { current } = element;
    if (!current) {
      return;
    }
    // jsdom and hidden pages have no width at all.
    const measure = () => setWidth((known) => current.clientWidth || known);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(current);
    return () => observer.disconnect();
  }, [element]);
  return width;
}
