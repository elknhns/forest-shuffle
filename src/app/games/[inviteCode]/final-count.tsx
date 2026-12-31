"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { scoreGroups, type ScoreGroup } from "../../../game/engine/scoring";
import type { GameView } from "../../../game/engine/view";
import { SubmitButton } from "../../components/submit-button";
import { createRoom } from "../actions";
import { count, countAt, groupLabels, pointsOf, ranked, verdict, winnersOf } from "./count-timeline";
import styles from "./final-count.module.css";
import { useSlide } from "../../components/slide";
import { playAgain } from "./actions";
import { useBiomes } from "./biome-context";
import { islandOf } from "./forest-3d/middle";
import type { ForestWorld, Insets } from "./forest-3d/world";
import { useRematch } from "./use-rematch";
import { useInsets } from "./use-insets";

const colors: Record<ScoreGroup, string> = { cave: "#8c8374", trees: "#3d8b4c", above: "#5a8fc6", below: "#a7658c", beside: "#cb762c" };

type FinalCountProps = {
  view: GameView;
  still: boolean;
  world: React.RefObject<ForestWorld | null>;
  /** False while mist still covers the screen. */
  ready: boolean;
  /** Whether the 3D picture is there. It may still come after the mist has gone. */
  arrived: boolean;
  /** Whoever saw the count before starts with the table. */
  counted: boolean;
  /** The winner is known. */
  onDecided?: () => void;
  onCounted: () => void;
  onBoards: () => void;
  onCover: (insets: Insets) => void;
  /** The game whose players may go on together; absent when there is nobody to go on with. */
  inviteCode?: string;
};

/** Counts one group after another for everybody at once, and then shows who won. */
export function FinalCount({ view: { players }, still, world, ready, arrived, counted, onDecided, onCounted, onBoards, onCover, inviteCode }: FinalCountProps) {
  const [startsAtTable] = useState(counted);
  const { seconds, skip, replay } = useSeconds(ready, startsAtTable || still ? count.table : 0);
  const scores = useMemo(() => players.map(pointsOf), [players]);
  const { phase, group, totals, share } = countAt(seconds, scores);
  const { title, lead } = verdict(players);
  const top = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const insets = useInsets(top, bottom);
  useEffect(() => onCover(insets), [insets, onCover]);
  useEffect(() => {
    if (phase === "table") {
      onCounted();
    }
  }, [onCounted, phase]);

  const decided = phase === "winner" || phase === "table";
  useEffect(() => {
    if (decided && ready) {
      onDecided?.();
    }
  }, [decided, onDecided, ready]);
  useEffect(() => {
    const winners = winnersOf(players).map((player) => islandOf(players.indexOf(player)));
    world.current?.lookDown(false);
    world.current?.overview(decided && winners.length === 1 ? { islandId: winners[0] } : "all");
    world.current?.bloom(decided ? winners : null);
  }, [arrived, decided, players, ready, world]);
  useEffect(() => {
    world.current?.highlight(group, group ? Object.fromEntries(scores.map((points, seat) => [islandOf(seat), `+${points[group]}`])) : undefined);
  }, [arrived, group, ready, scores, world]);
  useEffect(() => {
    const { current } = world;
    return () => {
      current?.highlight(null);
      current?.overview(null);
    };
  }, [world]);

  const biomeOf = useBiomes();
  const most = Math.max(1, ...players.map(({ score }) => score?.total ?? 0)) * 1.06;
  const heading = phase === "winner" ? title : phase === "pause" ? "One left" : group ? groupLabels[group] : "";
  return (
    <main className={styles.count} data-phase={phase}>
      <h1 className={styles.unseen}>Final count</h1>
      <header className={styles.head} ref={top}>
        {phase === "table" ? null : (
          <>
            <h2 aria-live="polite" className="display" key={heading}>{heading}</h2>
            {phase === "winner" ? <p>{lead}</p> : (
              <div aria-hidden className={styles.dots} hidden={phase === "opening"}>
                {scoreGroups.map((name) => <i data-lit={share[name] > 0 || group === name} key={name} style={{ "--color": colors[name] } as React.CSSProperties} />)}
              </div>
            )}
          </>
        )}
      </header>
      {phase === "table" ? null : <button className={`button ${styles.skip}`} onClick={skip} type="button">Skip</button>}

      <div className={styles.foot} ref={bottom}>
      <ol aria-label="Points so far" className={styles.bars}>
        {players.map((player, seat) => (
          <li key={player.id}>
            <span className={styles.name}><i style={{ background: biomeOf(seat).color }} />{player.name}</span>
            <span aria-hidden className={styles.bar}>
              {scoreGroups.map((name) => <i data-now={group === name} key={name} style={{ width: `${((scores[seat][name] * share[name]) / most) * 100}%`, background: colors[name] }} />)}
            </span>
            <b>{totals[seat]}</b>
          </li>
        ))}
      </ol>
      </div>

      {phase === "table" ? <Results inviteCode={inviteCode} onBoards={onBoards} onReplay={replay} players={players} title={title} /> : null}
    </main>
  );
}

type ResultsProps = { players: GameView["players"]; title: string; inviteCode?: string; onBoards: () => void; onReplay: () => void };

function Results({ players, title, inviteCode, onBoards, onReplay }: ResultsProps) {
  const biomeOf = useBiomes();
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  useSlide(panel, "near", { enters: false });
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const ranking = ranked(players);
  return (
    <section aria-label="Results" className={styles.results} ref={panel}>
      <h2 className="display" ref={heading} tabIndex={-1}>{title}</h2>
      <div className={styles.scroll}>
        <table data-many={players.length > 3}>
          <thead>
            <tr>
              <td />
              {ranking.map((player) => <th key={player.id} scope="col" title={player.name}><i style={{ background: biomeOf(players.indexOf(player)).color }} /><span>{player.name}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {scoreGroups.map((group) => (
              <tr key={group}>
                <th scope="row"><i style={{ background: colors[group] }} />{groupLabels[group]}</th>
                {ranking.map((player) => <td key={player.id}>{pointsOf(player)[group]}</td>)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {ranking.map((player) => <td key={player.id}>{player.score?.total ?? 0}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      <div className={styles.next}>
        {inviteCode ? <Rematch inviteCode={inviteCode} /> : null}
        <form action={createRoom}><SubmitButton main={!inviteCode} mist="enter" pending="Creating the room…">{inviteCode ? "New room" : "Create a room"}</SubmitButton></form>
        <button className="button" onClick={onBoards} type="button">View final boards</button>
        <button className="button" onClick={onReplay} type="button">Watch the count again</button>
        <Link className="button" href="/">Home</Link>
      </div>
    </section>
  );
}

/** Everybody who presses it is ready for the next game, which starts with the last of them. */
function Rematch({ inviteCode }: { inviteCode: string }) {
  const room = useRematch(inviteCode);
  return (
    <form action={playAgain.bind(null, inviteCode)} className={styles.rematch}>
      <SubmitButton main mist="enter" pending="Going on…">{room ? "Join the rematch" : "Rematch"}</SubmitButton>
      <p aria-live="polite">{room ? `Ready: ${room.ready.join(", ")} (${room.ready.length} of ${room.players})` : "Same players, same settings. It starts once everybody is ready."}</p>
    </form>
  );
}

/** No frames come while the tab is hidden, so the count waits there instead of running on. */
const LONGEST_STEP_MS = 250;

/** Seconds of the count that were watched. It stops at the table. */
function useSeconds(ready: boolean, from: number) {
  const [seconds, setSeconds] = useState(from);
  const [run, setRun] = useState(0);
  const isOver = seconds >= count.table;
  useEffect(() => {
    if (!ready || isOver) {
      return;
    }
    let before = performance.now();
    let frame = requestAnimationFrame(function tick() {
      const now = performance.now();
      const step = Math.min(LONGEST_STEP_MS, now - before) / 1000;
      before = now;
      setSeconds((watched) => watched + step);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [isOver, ready, run]);
  return {
    seconds,
    skip: () => setSeconds(count.table),
    replay: () => {
      setSeconds(0);
      setRun((runs) => runs + 1);
    }
  };
}
