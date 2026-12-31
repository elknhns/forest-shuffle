import React from "react";

import type { TreeSpecies } from "../../../game/engine/cards";
import type { GameView, PlayerView } from "../../../game/engine/view";
import { RulesButton } from "../../components/rules-button";
import { FullscreenButton } from "./fullscreen-button";
import { useBiomes } from "./biome-context";
import { MIDDLE } from "./forest-3d/middle";
import { CaveCount, HandCount } from "./hand-count";
import { SymbolCounts } from "./symbols";
import styles from "./game-table.module.css";

type TopBarProps = {
  view: GameView;
  /** A player, or `MIDDLE`. */
  visitedId: string;
  onVisit: (id: string) => void;
  /** Whose turn it is; null for nobody. While a turn is still being watched, it is not the next one's yet. */
  turnId: string | null;
  /** Tree symbols that matter for the card that is being played. */
  lit?: TreeSpecies[];
  logOpen: boolean;
  onLog: () => void;
  /** Absent without a 3D picture. */
  settings?: React.ReactNode;
  ref?: React.Ref<HTMLElement>;
};

/** Everybody at the table. Pressing a name brings you to their island. */
export function TopBar({ view, visitedId, turnId, onVisit, lit = [], logOpen, onLog, settings, ref }: TopBarProps) {
  const biomeOf = useBiomes();
  const visited = view.players.find(({ id }) => id === visitedId);
  return (
    <header className={styles.top} ref={ref}>
      <span className="brand">{view.status === "finished" ? "Final boards" : "Forest Shuffle 3D"}</span>
      <nav aria-label="Islands" className={styles.places}>
        {view.players.map((player, seat) => (
          <button
            aria-label={describe(player, view, turnId)}
            aria-pressed={player.id === visitedId}
            className={styles.place}
            data-current={player.id === turnId}
            key={player.id}
            onClick={() => onVisit(player.id)}
            style={{ "--island": biomeOf(seat).color } as React.CSSProperties}
            type="button"
          >
            <i />
            <span>{player.id === view.viewerId ? "You" : player.name}</span>
            {player.score ? <b>{player.score.total}</b> : null}
            {view.status === "active" ? <><HandCount count={player.handCount} /><CaveCount count={player.caveCount} /></> : null}
          </button>
        ))}
        {view.status === "active" ? (
          <button aria-label={`Deck and clearing, ${view.deckCount} cards in the deck`} aria-pressed={visitedId === MIDDLE} className={styles.place} onClick={() => onVisit(MIDDLE)} type="button">
            <span>Deck</span>
            <b>{view.deckCount}</b>
          </button>
        ) : null}
      </nav>
      {view.status === "active" ? <div className={styles.facts}>
        <span className={styles.winter}>Winter {view.winterCards} of 3</span>
      </div> : null}
      {view.status === "active" && view.winterCards === 2 ? <p className={styles.warning}><span aria-hidden="true">❄</span> The next winter card ends the game</p> : null}
      <div className={styles.tools}>
        <FullscreenButton />
        <RulesButton className={`button ${styles.small} ${styles.iconButton}`}><span aria-hidden="true">?</span></RulesButton>
        {settings}
        <button aria-expanded={logOpen} className={`button ${styles.small}`} onClick={onLog} type="button">Log</button>
      </div>
      {visited && view.status === "active" ? <SymbolCounts forest={visited.forest} lit={lit} owner={visited.name} /> : null}
    </header>
  );
}

const countOf = (player: PlayerView) => `${player.handCount} in hand, ${player.caveCount} in cave`;

function describe(player: PlayerView, view: GameView, turnId: string | null): string {
  const points = player.score ? `, ${player.score.total} point${player.score.total === 1 ? "" : "s"}` : "";
  const current = player.id === turnId ? ", playing now" : "";
  return `${player.name}${player.id === view.viewerId ? " (you)" : ""}${points}, ${countOf(player)}${current}`;
}
