"use client";

import { useEffect, useRef } from "react";

import type { EventView } from "../../../game/engine/events";
import { layoutForest } from "../../../game/engine/forest-layout";
import type { GameView } from "../../../game/engine/view";
import { DEAL, openingsOf, SHOW_AFTER_MS, WIND } from "../../../game/scene-time";
import { useSound } from "../../sound/sound-provider";
import { voices } from "../../sound/voices";
import { islandOf, MIDDLE } from "./forest-3d/middle";
import type { ForestWorld } from "./forest-3d/world";

/** An animal comes from the edge of the forest before it calls, in seconds. */
const ARRIVES = 1.1;
/** Whoever needs a seat for it has to land first. */
const LANDS = 3;
/** The leaves fly as the crown opens. */
const BURSTS = 0.4;
/** More at once are not heard as single cards. */
const MOST_SWISHES = 6;
/** The wind is heard before it takes the first card, in seconds. */
const GUST_AHEAD = 0.45;
/** With this winter card the window freezes over. */
const FREEZES_AT = 2;

type Heard = { focus: string; trees: Set<string>; dwellers: Set<string> };
type Options = {
  world: React.RefObject<ForestWorld | null>;
  view: GameView | null;
  /** A player, or `MIDDLE`, from where every forest is heard. */
  visitedId: string;
  watching: EventView | null;
  /** The winter card that has just been turned over. */
  turnedWinter: number | null;
  /** A card trembles that may be the last winter. */
  suspense: boolean;
  /** The number of a turn that has just been announced to the player as their own. */
  ownTurn: number | null;
  /** The winner is known, and the forest blooms. */
  spring: boolean;
  still: boolean;
};

/** When cards are heard within a scene, in seconds. */
function swishesOf(event: EventView, still: boolean): number[] {
  if (still) {
    return event.type === "clear" ? [] : [0];
  }
  switch (event.type) {
    case "draw":
    case "reveal":
      return openingsOf(event).map(({ comesAt }) => comesAt / 1000);
    case "deal":
      return Array.from({ length: Math.max(...event.hands.map(({ cards }) => cards.length)) }, (_, round) => (DEAL.afterMs + round * DEAL.roundMs) / 1000);
    case "pay":
    case "plant":
    case "redraw":
    case "cave":
      return [SHOW_AFTER_MS / 1000];
    // The wind takes them, and it has a sound of its own.
    case "clear":
    case "winter":
      return [];
  }
}

/** Lets the forest be heard that is looked at, and what happens in it. */
export function useForestSound({ world, view, visitedId, watching, turnedWinter, suspense, ownTurn, spring, still }: Options) {
  const sounds = useSound();
  const forest = sounds?.forest;
  const settle = sounds?.settle;
  const islands = useRef(new Map<string, string>());
  const heard = useRef<Heard | null>(null);

  const players = view?.players;
  const focus = watching && visitedId !== MIDDLE ? watching.playerId : visitedId;
  const leave = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => leave.current?.(), []);
  useEffect(() => {
    // Nobody lives on the bare ground of a waiting room, so nobody sings, not even far away.
    if (!players) {
      leave.current = settle?.([], () => null);
      return;
    }
    const near = players.flatMap((player, seat) => (focus === MIDDLE || player.id === focus ? layoutForest(player.forest).map((tree) => ({ tree, island: islandOf(seat) })) : []));
    const singers = near.flatMap(({ tree, island }) => tree.dwellers.map(({ key, face }) => ({ id: key, species: face.species, island })));
    islands.current = new Map(singers.map(({ id, island }) => [id, island]));
    leave.current = settle?.(
      singers,
      (id) => world.current?.hear(islands.current.get(id) ?? "", id) ?? null,
      (id, startsIn, lasts) => world.current?.call(islands.current.get(id) ?? "", id, startsIn, lasts)
    );
    const now: Heard = { focus, trees: new Set(near.map(({ tree }) => tree.id)), dwellers: new Set(singers.map(({ id }) => id)) };
    const before = heard.current;
    heard.current = now;
    // Only what comes while the player looks on is new; everything else was there before.
    if (before?.focus === focus) {
      if ([...now.trees].some((id) => !before.trees.has(id))) {
        forest?.cue("leaves", still ? 0 : BURSTS);
      }
      singers.filter(({ id }) => !before.dwellers.has(id)).slice(0, 2).forEach(({ id, species }) => forest?.greet(id, species, still ? 0 : voices[species]?.seated ? LANDS : ARRIVES));
    }
  }, [focus, forest, players, settle, still, world]);

  const winter = view?.winterCards ?? 0;
  useEffect(() => {
    forest?.season(winter);
    return () => forest?.season(0);
  }, [forest, winter]);
  useEffect(() => {
    if (spring) {
      forest?.spring(true);
      return () => forest?.spring(false);
    }
  }, [forest, spring]);
  useEffect(() => {
    if (watching) {
      swishesOf(watching, still).slice(0, MOST_SWISHES).forEach((delay) => forest?.cue("card", delay));
      if (watching.type === "clear") {
        forest?.cue("gust", still ? 0 : WIND.afterMs / 1000 - GUST_AHEAD);
      }
    }
  }, [forest, still, watching]);
  // Whoever comes back to a frozen window does not hear it freeze again.
  const seenWinter = useRef<number | null>(null);
  const known = view === null ? null : winter;
  useEffect(() => {
    if (known !== null && seenWinter.current !== null && seenWinter.current < FREEZES_AT && known >= FREEZES_AT) {
      forest?.cue("freeze");
    }
    seenWinter.current = known;
  }, [forest, known]);
  const watchedId = watching?.id ?? null;
  const watched = useRef(watchedId);
  watched.current = watchedId;
  useEffect(() => {
    if (!suspense) {
      return;
    }
    const heldFor = watched.current;
    forest?.suspense(true);
    // It ends within its scene when it was nothing. After the last winter card it lasts until the storm.
    return () => forest?.suspense(false, watched.current === heldFor);
  }, [forest, suspense]);
  const isCold = turnedWinter !== null || watching?.type === "winter";
  useEffect(() => {
    if (isCold) {
      forest?.cue("winter");
    }
  }, [forest, isCold]);
  useEffect(() => {
    if (ownTurn !== null) {
      forest?.cue("turn");
    }
  }, [forest, ownTurn]);
}
