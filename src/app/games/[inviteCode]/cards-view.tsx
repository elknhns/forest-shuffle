import React, { useEffect, useRef } from "react";

import type { CardFace, Side } from "../../../game/engine/cards";
import { placeOf, spotsOf } from "../../../game/engine/forest-spots";
import type { PlayAs } from "../../../game/engine/state";
import type { PlayerView } from "../../../game/engine/view";
import { ForestTree } from "./card-art";
import { biomeOf } from "./forest-3d/biomes";
import styles from "./game-table.module.css";

export type Target = { side: Side; selected: boolean; onSelect: () => void };

/** The honeycomb of the forest in widths of a card, just wide enough for the cards beside and below a tree. */
const SCALE = { x: 0.34, z: 0.58 };
/** From the middle of a tree to the end of its widest cards, in widths of a card. */
const REACH = { x: 1.2, z: 1.75 };

/** Where a tree may be planted, while the player is choosing. */
export type Plots = { spots: number[]; /** Spots of trees that have room for the card in the air. */ trees: number[]; chosen: number | null; onSelect: (spot: number) => void };

type CardsViewProps = { player: PlayerView; seat: number; own: boolean; target: (treeId: string) => Target | null; /** How many winter cards were turned over; the ground turns white, the cards never do. */ winter: number; plots: Plots | null; /** What everybody watches being planted. */ arriving: { treeId: string; as: PlayAs } | null; onInspect: (faces: CardFace[]) => void };

/** A forest from above, with every tree as its real cards in the place where it grows. */
export function CardsView({ player, seat, own, target, winter, plots, arriving, onInspect }: CardsViewProps) {
  const ground = useRef<HTMLElement>(null);
  const { soil, grass } = biomeOf(seat);
  const inCards = (spot: number) => {
    const [x, z] = placeOf(spot);
    return { x: x * SCALE.x, z: z * SCALE.z };
  };
  const taken = spotsOf(player.forest);
  const planted = taken.map(inCards);
  const free = plots?.spots ?? [];
  const places = [...planted, ...free.map(inCards)];
  const [xs, zs] = [places.map(({ x }) => x), places.map(({ z }) => z)];
  const [left, top] = [Math.min(...xs) - REACH.x, Math.min(...zs) - REACH.z];
  const size = { width: Math.max(...xs) + REACH.x - left, height: Math.max(...zs) + REACH.z - top };
  const choosing = player.forest.some((tree) => target(tree.id) !== null);

  // The forest scrolls on its own, so bring the first free side into view.
  useEffect(() => {
    ground.current?.querySelector(choosing ? "[data-target]" : "[data-tree]")?.scrollIntoView({ block: "center", inline: "center" });
  }, [choosing, player.id]);
  const arrived = arriving !== null && player.forest.some(({ id }) => id === arriving.treeId);
  useEffect(() => {
    if (arriving && arrived) {
      ground.current?.querySelector(`[data-tree="${arriving.treeId}"]`)?.scrollIntoView({ block: "center", inline: "center" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, arriving?.treeId]);

  return (
    <section aria-label={`Cards of ${player.name}`} className={styles.cards} data-winter={winter} data-small={player.forest.length <= 4} ref={ground} style={{ "--soil": soil.earth, "--grass": grass.lush } as React.CSSProperties}>
      {places.length === 0 ? (
        <p className={styles.empty}>{own ? "Your land is still bare. Play a tree, or plant any card face down as a sapling." : `${player.name} has not planted anything yet.`}</p>
      ) : (
        <div className={styles.map} style={{ width: `calc(var(--tree) * ${size.width})`, height: `calc(var(--tree) * ${size.height})` }}>
          {player.forest.map((tree, index) => (
            <div className={styles.planted} data-arriving={tree.id === arriving?.treeId ? arriving.as : undefined} data-spot={plots?.trees.includes(taken[index]) ? taken[index] : undefined} data-tree={tree.id} data-welcome={plots?.trees.includes(taken[index]) ? (taken[index] === plots.chosen ? "chosen" : "open") : undefined} key={tree.id} style={{ left: `calc(var(--tree) * ${planted[index].x - left})`, top: `calc(var(--tree) * ${planted[index].z - top})` }}>
              <ForestTree onInspect={onInspect} target={target(tree.id)} tree={tree} />
            </div>
          ))}
          {free.map((spot, index) => (
            <button
              aria-label={`Plant at place ${index + 1} of ${free.length}`}
              aria-pressed={spot === plots?.chosen}
              className={`${styles.planted} ${styles.plot}`}
              data-spot={spot}
              key={spot}
              onClick={() => plots?.onSelect(spot)}
              style={{ left: `calc(var(--tree) * ${inCards(spot).x - left})`, top: `calc(var(--tree) * ${inCards(spot).z - top})` }}
              type="button"
            >
              +
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
