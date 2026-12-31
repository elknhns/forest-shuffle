import React from "react";

import type { ExpansionId } from "../../../game/room";
import styles from "./expansion-packs.module.css";

/** Each cover is the front of the real box, from the publisher, Lookout Games. */
const packs: Array<{ id: ExpansionId; name: string; about: string }> = [
  { id: "alpine", name: "Alpine", about: "Chamois, eagles and edelweiss" },
  { id: "woodland-edge", name: "Woodland Edge", about: "Hedges, bees and wild boar" },
  { id: "exploration", name: "Exploration", about: "New paths through the forest" }
];

type ExpansionPacksProps = {
  /** An older room may still have one switched on, which then has to be switched off. */
  on: ExpansionId[];
  editable: boolean;
  onTurnOff: (id: ExpansionId) => void;
};

/** What may come one day. Nothing here can be chosen yet. */
export function ExpansionPacks({ on, editable, onTurnOff }: ExpansionPacksProps) {
  return (
    <section aria-labelledby="expansions-title" className={styles.expansions}>
      <h3 id="expansions-title">Expansions <span>Coming soon</span></h3>
      <ul>
        {packs.map(({ id, name, about }) => (
          <li key={id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" decoding="async" height={400} src={`/assets/boxes/${id}.jpg`} width={400} />
            <strong>{name}</strong>
            <span>{about}</span>
            {on.includes(id) && editable ? <button className="button" onClick={() => onTurnOff(id)} type="button">Turn off {name}</button> : null}
          </li>
        ))}
      </ul>
      <p className="hint">New forests are on their way. Until then every room plays the base game.</p>
    </section>
  );
}
