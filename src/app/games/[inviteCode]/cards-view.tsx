import React, { useEffect, useRef } from "react";

import type { CardFace, Side } from "../../../game/engine/cards";
import { placeOf, spotsOf } from "../../../game/engine/forest-spots";
import type { PlayerView } from "../../../game/engine/view";
import { ForestTree } from "./card-art";
import { biomeOf } from "./forest-3d/biomes";
import styles from "./game-table.module.css";

export type Target = { side: Side; selected: boolean; onSelect: () => void };

/** The honeycomb of the forest in widths of a card, just wide enough for the cards beside and below a tree. */
const SCALE = { x: 0.34, z: 0.58 };
/** From the middle of a tree to the end of its widest cards, in widths of a card. */
const REACH = { x: 1.2, z: 1.75 };

type CardsViewProps = { player: PlayerView; seat: number; own: boolean; target: (treeId: string) => Target | null; onInspect: (faces: CardFace[]) => void };

/** A forest from above, with every tree as its real cards in the place where it grows. */
export function CardsView({ player, seat, own, target, onInspect }: CardsViewProps) {
  const ground = useRef<HTMLElement>(null);
  const { soil, grass } = biomeOf(seat);
  const spots = spotsOf(player.forest);
  const places = spots.map((spot) => placeOf(spot)).map(([x, z]) => ({ x: x * SCALE.x, z: z * SCALE.z }));
  const [xs, zs] = [places.map(({ x }) => x), places.map(({ z }) => z)];
  const [left, top] = [Math.min(...xs) - REACH.x, Math.min(...zs) - REACH.z];
  const size = { width: Math.max(...xs) + REACH.x - left, height: Math.max(...zs) + REACH.z - top };
  const choosing = player.forest.some((tree) => target(tree.id) !== null);

  // The forest scrolls on its own, so bring the first free side into view.
  useEffect(() => {
    ground.current?.querySelector(choosing ? "[data-target]" : "[data-tree]")?.scrollIntoView({ block: "center", inline: "center" });
  }, [choosing, player.id]);

  return (
    <section aria-label={`Cards of ${player.name}`} className={styles.cards} data-small={player.forest.length <= 4} ref={ground} style={{ "--soil": soil.earth, "--grass": grass.lush } as React.CSSProperties}>
      {player.forest.length === 0 ? (
        <p className={styles.empty}>{own ? "Your land is still bare. Play a tree, or plant any card face down as a sapling." : `${player.name} has not planted anything yet.`}</p>
      ) : (
        <div className={styles.map} style={{ width: `calc(var(--tree) * ${size.width})`, height: `calc(var(--tree) * ${size.height})` }}>
          {player.forest.map((tree, index) => (
            <div className={styles.planted} data-tree="" key={tree.id} style={{ left: `calc(var(--tree) * ${places[index].x - left})`, top: `calc(var(--tree) * ${places[index].z - top})` }}>
              <ForestTree onInspect={onInspect} target={target(tree.id)} tree={tree} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
