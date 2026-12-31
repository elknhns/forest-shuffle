import React from "react";

import type { ExpansionId } from "../../../game/room";
import styles from "./expansion-packs.module.css";

/** Our own pictures of what each expansion is about. A picture of the real pack can take their place. */
const packs: Array<{ id: ExpansionId; name: string; about: string; picture: React.ReactNode }> = [
  {
    id: "alpine",
    name: "Alpine",
    about: "Chamois, eagles and edelweiss",
    picture: (
      <>
        <rect fill="#a9cfe0" height="140" width="100" />
        <circle cx="76" cy="30" fill="#fff4cf" r="11" />
        <path d="M-6 96 22 46l15 22 21-38 26 42 12-16 14 40v44H-6Z" fill="#6f8da1" />
        <path d="M58 30 45 53l9-4 6 8 7-9 8 3Zm-36 16-9 17 7-3 5 5 5-6 4 2ZM96 56l-9 12 7-1 4 5Z" fill="#f6fbfd" />
        <path d="M-4 104c22-16 40-13 58-4s34 6 50-5v45H-4Z" fill="#5f8f57" />
        <path d="M-4 118c26-10 60-3 108-9v31H-4Z" fill="#3f6f45" />
        <g fill="#f8fbf3" transform="translate(30 116)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => <ellipse cx="0" cy="-9" key={turn} rx="3.4" ry="8" transform={`rotate(${turn})`} />)}
          <circle fill="#e2b93b" r="4.5" />
        </g>
      </>
    )
  },
  {
    id: "woodland-edge",
    name: "Woodland Edge",
    about: "Hedges, bees and wild boar",
    picture: (
      <>
        <rect fill="#f1d9a7" height="140" width="100" />
        <circle cx="24" cy="50" fill="#fbf0cf" r="14" />
        <path d="M-4 84c30-12 70-10 108-2v58H-4Z" fill="#a9b95d" />
        <path d="M58-4h46v112c-14 4-22-4-20-18-14 4-26-6-20-20-14-4-16-20-4-28-8-14-10-32-2-46Z" fill="#3f6b3a" />
        <path d="M78-4h26v84c-12 0-18-10-14-20-10-6-12-18-4-26-8-10-10-24-8-38Z" fill="#2c5130" />
        <path d="M-4 112c10-16 22-12 28-4 8-12 24-10 28 2 10-10 26-6 30 4 8-6 16-6 22 0v26H-4Z" fill="#5d8a3c" />
        <g fill="#fffdf4">{[[8, 116], [22, 122], [38, 114], [54, 124], [70, 118], [88, 126]].map(([x, y]) => <circle cx={x} cy={y} key={x} r="3.6" />)}</g>
        <g transform="translate(36 78) rotate(-14)">
          <path d="M0 0c-6-16-24-17-24-4 0 9 12 12 22 9-9 3-14 12-7 16 6 3 10-6 11-14 3 8 9 14 14 9 5-6-3-13-12-14 10 1 20-6 18-14-3-11-18-5-22 12Z" fill="#b4532a" />
          <path d="M0-3v20" stroke="#3a2418" strokeLinecap="round" strokeWidth="3" />
        </g>
      </>
    )
  },
  {
    id: "exploration",
    name: "Exploration",
    about: "New paths through the forest",
    picture: (
      <>
        <rect fill="#33566b" height="140" width="100" />
        <g fill="#f3e6b5">{[[14, 18], [34, 10], [58, 22], [84, 12], [72, 40], [22, 42]].map(([x, y]) => <circle cx={x} cy={y} key={x} r="1.5" />)}</g>
        <path d="M-4 86 10 52l12 30 14-40 15 42 13-34 14 32 12-26 14 32v52H-4Z" fill="#1f4049" />
        <path d="M-4 98c30-12 76-10 108-2v44H-4Z" fill="#2f6250" />
        <path d="M44 140c-6-14 18-18 10-27-5-6-14-6-9-14h7c-3 6 9 7 14 14 8 12-10 14-4 27Z" fill="#e6cd92" />
        <path d="M66 112 80 86l15 26Z" fill="#e08a3c" />
        <path d="m80 86-5 26h10Z" fill="#8f4a1d" />
        <g transform="translate(27 62)">
          <circle fill="#f8f1db" r="16" stroke="#c49a4a" strokeWidth="3.5" />
          <path d="m0-11 4 11H-4Z" fill="#b13d26" />
          <path d="m0 11 4-11H-4Z" fill="#33566b" />
        </g>
      </>
    )
  }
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
        {packs.map(({ id, name, about, picture }) => (
          <li key={id}>
            <svg aria-hidden="true" preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 140">{picture}</svg>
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
