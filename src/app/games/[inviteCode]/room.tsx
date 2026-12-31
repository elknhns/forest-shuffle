"use client";

import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { SignedInUser } from "../../../auth/service";
import type { CardFace } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";
import { askedCard } from "../../../game/tutorial";
import type { TableSummary } from "../../../game/table-store";
import { Slide } from "../../components/slide";
import { Mist } from "../../components/mist";
import { Table } from "./biome-context";
import { rememberCount, wasCounted } from "./count-timeline";
import { FinalCount } from "./final-count";
import { islandOf, MIDDLE } from "./forest-3d/middle";
import { useSound } from "../../sound/sound-provider";
import { FullscreenButton } from "./fullscreen-button";
import type { ForestWorld, Insets } from "./forest-3d/world";
import { GameTable, mayDraw, type SceneHandlers } from "./game-table";
import { SettingsButton, SettingsPanel } from "./settings-panel";
import { ForestScene } from "./load-forest-scene";
import { RoomPanel } from "./room-panel";
import styles from "./room.module.css";
import { ConnectionNotice } from "./connection-notice";
import { fetchWithin } from "./use-connection";
import { useGame, type Game } from "./use-game";
import { useForestSound } from "./use-forest-sound";
import { useGraphics } from "./use-graphics";
import { Frost } from "./frost";
import { TurnSplash, type Splash } from "./turn-splash";
import { useMoments } from "./use-moments";
import { useTurnHolder } from "./use-turn-holder";
import { WinterOverlay } from "./winter-overlay";

const REFRESH_MS = 4000;
/** After this long the mist lifts anyway, and the cards take over from the 3D picture. */
const PATIENCE_MS = 10_000;
/** The links above the waiting room, in pixels. */
const HEADER = 60;
const noTrees: never[] = [];

type RoomProps = {
  table: TableSummary;
  user: SignedInUser | null;
  /** Null until the host starts the game. */
  view: GameView | null;
  header: React.ReactNode;
};

export function Room({ view: firstView, ...room }: RoomProps) {
  const { view, heard, ...game } = useGame(room.table.inviteCode, firstView);
  useRefreshWhile(view === null, room.table.inviteCode, heard);
  return <World game={game} present={view} {...room} />;
}

type WorldProps = Omit<RoomProps, "view"> & {
  /** The latest view of the game, and how to play in it. */
  present: GameView | null;
  game: Game;
  /** A game that only teaches: a coach leads through it, and nothing of it is remembered. */
  teaches?: boolean;
};

/** One 3D world for as long as somebody is in the room. Waiting and playing both happen on top of it. */
export function World({ table, user, present, game, header, teaches = false }: WorldProps) {
  const world = useRef<ForestWorld | null>(null);
  const scene = useRef<SceneHandlers>({});
  /** After "late" the picture may still come; after "missing" it will not. */
  const [picture, setPicture] = useState<"growing" | "ready" | "late" | "missing">("growing");
  const [visitedId, setVisitedId] = useState<string | null>(null);
  const [insets, setInsets] = useState<Insets>();
  /** The bar at the top always takes its place, except while it is out of sight. */
  const cover = useCallback((panel: Insets, isBarHidden = false) => setInsets(isBarHidden ? panel : { ...panel, top: Math.max(panel.top, HEADER) }), []);
  const showWorld = useCallback(() => setPicture("ready"), []);
  const showCards = useCallback(() => setPicture("missing"), []);
  const inspect = useCallback((face: CardFace | null) => scene.current.onInspect?.(face), []);
  const choose = useCallback((spot: number) => scene.current.onSpot?.(spot), []);
  const take = useCallback((card: string) => scene.current.onTake?.(card), []);
  useEffect(() => {
    const timer = setTimeout(() => setPicture((current) => (current === "growing" ? "late" : current)), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  /** Null until the browser was asked, just like `counted`. */
  const stillness = useStillness();
  const still = stillness ?? false;
  const play = (event: EventView, ms: number) => {
    const seat = present?.players.findIndex(({ id }) => id === event.playerId) ?? 0;
    const spot = event.type === "plant" ? (present?.players[seat]?.forest.find(({ id }) => id === event.treeId)?.spot ?? null) : null;
    return world.current?.watch({ event, islandId: islandOf(seat), spot }, ms) ?? new Promise<void>((resolve) => setTimeout(resolve, ms));
  };
  const stay = () => world.current?.linger();
  const goHome = () => world.current?.endWatch();
  const [counted, setCounted] = useState<boolean | null>(null);
  const [showingBoards, setShowingBoards] = useState(false);
  /** Once the winner is known it stays spring, also while the count is watched again. */
  const [isSpring, setIsSpring] = useState(false);
  const bloom = useCallback(() => setIsSpring(true), []);
  useEffect(() => setCounted(!teaches && wasCounted(table.inviteCode)), [table.inviteCode, teaches]);
  const finishCount = useCallback(() => {
    if (!teaches) {
      rememberCount(table.inviteCode);
    }
    setCounted(true);
  }, [table.inviteCode, teaches]);
  // Everything on the screen comes from what has been watched, so nobody sees a tree before its scene.
  const { shown: view, watching, playing, busy, mood, leave } = useMoments(present, { ready: picture !== "growing", still, skipsPast: counted === true && present?.status === "finished", play, linger: stay, done: goHome });
  const turnId = useTurnHolder(view, { watching, busy });
  const visit = useCallback((id: string) => {
    leave();
    setVisitedId(id);
  }, [leave]);
  // With every new turn, also an extra one, the camera goes to whoever plays. From there everybody is free to look around.
  const followed = useRef<number | null>(null);
  // Before the first turn some players may still choose their first cards.
  const turn = view?.status === "active" && view.choosing.length === 0 ? view.turn : null;
  const playerId = view?.currentPlayerId;
  useEffect(() => {
    if (!busy && playerId && turn !== null && turn !== followed.current) {
      followed.current = turn;
      setVisitedId(playerId);
    }
  }, [busy, playerId, turn]);
  const announced = useRef<{ turn: number; playerId: string } | null>(null);
  const [splash, setSplash] = useState<Splash | null>(null);
  const canSee = picture !== "growing";
  const isMine = view !== null && playerId === view.viewerId;
  const playerName = view?.players.find(({ id }) => id === playerId)?.name ?? "";
  useEffect(() => {
    const last = announced.current;
    if (busy) {
      // It was seen, or the player was faster: it does not come back after the scene.
      setSplash(null);
    } else if (canSee && playerId && turn !== null && turn !== last?.turn) {
      announced.current = { turn, playerId };
      setSplash({ turn, extra: last?.playerId === playerId && last.turn === turn - 1, name: isMine ? null : playerName });
    }
  }, [busy, canSee, isMine, playerId, playerName, turn]);
  const { graphics, pace, change, onPace } = useGraphics(world);
  const [showingSettings, setShowingSettings] = useState(false);

  const { players: seated } = table;
  const players = useMemo(() => view?.players ?? seated.map(({ userId, name }) => ({ id: userId, name, forest: noTrees, caveCount: 0 })), [seated, view]);
  const ownId = view ? view.viewerId : user?.id;
  const visited = visitedId === MIDDLE && view ? MIDDLE : (players.find(({ id }) => id === visitedId) ?? players.find(({ id }) => id === ownId) ?? players[0]).id;
  const sounds = useSound();
  useForestSound({ world, view, visitedId: visited, watching, turnedWinter: mood.winter, suspense: mood.suspense, ownTurn: splash?.name === null ? splash.turn : null, spring: isSpring, still });
  const middle = useMemo(() => (view ? { clearing: view.clearing, deckCount: view.status === "finished" ? null : view.deckCount, open: visited === MIDDLE && !watching && mayDraw(view) && (teaches ? askedCard(view.version) : true) } : undefined), [teaches, view, visited, watching]);

  /** The host may still change it in the waiting room; a new world is made then. */
  const environment = view?.environment ?? table.settings.environment;
  const place = useMemo(() => ({ game: table.inviteCode, environment }), [environment, table.inviteCode]);

  function openBoards() {
    setShowingBoards(true);
    setVisitedId(ownId ?? null);
  }

  return (
    <Table.Provider value={place}>
      <div className={styles.world}>
        {picture === "missing" ? null : (
          <ForestScene key={environment} homeId={ownId} insets={insets} onInspect={inspect} onPace={onPace} onReady={showWorld} onSpot={choose} onTake={take} onUnavailable={showCards} onVisit={visit} players={players} table={middle} turnId={turnId} visitedId={visited} winter={view?.winterCards} worldRef={world} />
        )}
      </div>
      {view?.status === "finished" && !showingBoards ? (
        counted === null || stillness === null ? null : <FinalCount arrived={picture === "ready"} counted={counted} inviteCode={teaches ? undefined : table.inviteCode} onBoards={openBoards} onCounted={finishCount} onCover={cover} onDecided={bloom} ready={picture !== "growing" && !busy} still={still} view={view} world={world} />
      ) : view ? (
        <GameTable game={{ ...game, view }} settings={{ open: showingSettings, onToggle: setShowingSettings, struggling: pace?.struggling ?? false, movesIn3d: graphics?.movesIn3d ?? true, onLighten: () => graphics && change({ ...graphics, movesIn3d: false }) }} hasPicture={picture === "ready" || picture === "growing"} onCover={cover} onLeave={leave} onResults={() => setShowingBoards(false)} onVisit={visit} scene={scene} suspense={mood.suspense} playing={playing} still={still} teaches={teaches} turnId={turnId} visitedId={visited} watching={watching} world={world} />
      ) : (
        <>
          <Slide as="div" className={styles.header} way="top">
            {header}
            <span className={styles.wide}><FullscreenButton /></span>
            <SettingsButton onClick={() => setShowingSettings(!showingSettings)} open={showingSettings} />
          </Slide>
          {picture === "missing" || picture === "late" ? (
            <section aria-label="Cards view" className={styles.cards}>
              <p>This browser cannot show the 3D forest. You can still play: every forest is shown as cards.</p>
            </section>
          ) : null}
          <RoomPanel onCover={cover} table={table} user={user} />
        </>
      )}
      {showingSettings && graphics && sounds?.settings ? <SettingsPanel canLeave={view?.status === "active" && !teaches} graphics={picture === "missing" ? null : graphics} level={pace?.level ?? null} onChange={change} onClose={() => setShowingSettings(false)} onSound={sounds.change} sound={sounds.settings} /> : null}
      {graphics?.showRate && pace && picture !== "missing" ? <output className={styles.rate}>{pace.rate} fps</output> : null}
      {view?.status === "active" && view.winterCards >= 2 ? <Frost /> : null}
      {watching ? null : <TurnSplash splash={splash} />}
      <ConnectionNotice connection={game.connection} sending={game.sending} top={Math.max(insets?.top ?? 0, HEADER)} />
      <WinterOverlay frameRate={graphics?.frameRate} level={pace?.level} stage={watching?.type === "winter" ? watching.stage : mood.winter} still={still} />
      <Mist parted={picture !== "growing"} title="Growing the forest"><p>{teaches ? "Your first trees are waiting" : `Entering ${table.inviteCode}`}</p></Mist>
    </Table.Provider>
  );
}

/** Whether this device asks for less motion. */
function useStillness(): boolean | null {
  const [still, setStill] = useState<boolean | null>(null);
  useEffect(() => setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return still;
}

/** Keeps the room current, so everyone enters the game once it starts. */
function useRefreshWhile(waiting: boolean, inviteCode: string, heard: () => void) {
  const router = useRouter();
  useEffect(() => {
    if (!waiting) {
      return;
    }
    let isOver = false;
    // Without a connection a refresh would leave the room for an error page of the browser, so the table is asked first.
    const ask = async () => {
      if (document.hidden) {
        return;
      }
      try {
        const answer = await fetchWithin(REFRESH_MS, `/games/${encodeURIComponent(inviteCode)}/state`, { cache: "no-store" });
        if (!isOver && answer.status < 500) {
          heard();
          router.refresh();
        }
      } catch {
        // It asks again soon, and whoever waits is told.
      }
    };
    const timer = setInterval(() => void ask(), REFRESH_MS);
    return () => {
      isOver = true;
      clearInterval(timer);
    };
  }, [heard, inviteCode, router, waiting]);
}
