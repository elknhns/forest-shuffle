"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";

import type { SignedInUser } from "../../../auth/service";
import type { GameView } from "../../../game/engine/view";
import type { TableSummary } from "../../../game/table-store";
import { Mist } from "../../components/mist";
import type { ForestWorld, Insets } from "./forest-3d/world";
import { GameBoard } from "./game-board";
import { RoomPanel } from "./room-panel";
import styles from "./room.module.css";

const ForestScene = dynamic(() => import("./forest-3d/forest-scene"), { ssr: false });

const REFRESH_MS = 4000;
/** After this long the mist lifts anyway, and the cards take over from the 3D picture. */
const PATIENCE_MS = 10_000;
/** The links above the waiting room, in pixels. */
const HEADER = 60;
const noTrees: never[] = [];
const ignore = () => undefined;

type RoomProps = {
  table: TableSummary;
  user: SignedInUser | null;
  /** Null until the host starts the game. */
  view: GameView | null;
  header: React.ReactNode;
};

/** One 3D world for as long as somebody is in the room. Waiting and playing both happen on top of it. */
export function Room({ table, user, view, header }: RoomProps) {
  const world = useRef<ForestWorld | null>(null);
  const [picture, setPicture] = useState<"growing" | "ready" | "missing">("growing");
  const [visitedId, setVisitedId] = useState<string | null>(null);
  const [insets, setInsets] = useState<Insets>();
  const cover = useCallback((panel: Insets) => setInsets({ ...panel, top: Math.max(panel.top, HEADER) }), []);
  const showWorld = useCallback(() => setPicture("ready"), []);
  const showCards = useCallback(() => setPicture("missing"), []);
  useEffect(() => {
    const timer = setTimeout(() => setPicture((current) => (current === "growing" ? "missing" : current)), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  useRefreshWhile(view === null);

  const players = view?.players ?? table.players.map(({ userId, name }) => ({ id: userId, name, forest: noTrees, caveCount: 0 }));
  const ownId = view ? view.viewerId : user?.id;
  const visited = players.find(({ id }) => id === visitedId) ?? players.find(({ id }) => id === ownId) ?? players[0];

  return (
    <>
      <div className={styles.world}>
        <ForestScene insets={insets} onInspect={ignore} onReady={showWorld} onUnavailable={showCards} onVisit={setVisitedId} players={players} visitedId={visited.id} worldRef={world} />
      </div>
      {view ? (
        <div className={styles.game}><GameBoard initialView={view} inviteCode={table.inviteCode} /></div>
      ) : (
        <>
          <div className={styles.header}>{header}</div>
          {picture === "missing" ? (
            <section aria-label="Cards view" className={styles.cards}>
              <p>This browser cannot show the 3D forest. You can still play: every forest is shown as cards.</p>
            </section>
          ) : null}
          <RoomPanel onCover={cover} table={table} user={user} />
        </>
      )}
      <Mist parted={picture !== "growing"} title="Growing the forest"><p>Entering {table.inviteCode}</p></Mist>
    </>
  );
}

/** Keeps the room current, so everyone enters the game once the host starts it. */
function useRefreshWhile(waiting: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        router.refresh();
      }
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router, waiting]);
}
