"use client";

import { useEffect, useRef } from "react";

import type { EventView } from "../../../game/engine/events";
import { layoutForest } from "../../../game/engine/forest-layout";
import type { GameView } from "../../../game/engine/view";
import { DEAL, openingsOf, SHOW_AFTER_MS } from "../../../game/scene-time";
import { useSound } from "../../sound/sound-provider";
import { islandOf, MIDDLE } from "./forest-3d/middle";
import type { ForestWorld } from "./forest-3d/world";

/** An animal comes from the edge of the forest before it calls, in seconds. */
const ARRIVES = 1.1;
/** The leaves fly as the crown opens. */
const BURSTS = 0.4;
/** More at once are not heard as single cards. */
const MOST_SWISHES = 6;

type Heard = { focus: string; trees: Set<string>; dwellers: Set<string> };
type Options = {
  world: React.RefObject<ForestWorld | null>;
  view: GameView | null;
  /** A player, or `MIDDLE`, from where every forest is heard. */
  visitedId: string;
  watching: EventView | null;
  /** The winter card that has just been turned over. */
  turnedWinter: number | null;
  /** The number of a turn that has just been announced to the player as their own. */
  ownTurn: number | null;
  still: boolean;
};

/** When cards are heard within a scene, in seconds. */
function swishesOf(event: EventView, still: boolean): number[] {
  if (still) {
    return [0];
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
    case "clear":
    case "cave":
      return [SHOW_AFTER_MS / 1000];
    case "winter":
      return [];
  }
}

/** Lets the forest be heard that is looked at, and what happens in it. */
export function useForestSound({ world, view, visitedId, watching, turnedWinter, ownTurn, still }: Options) {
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
    // Before the game the birds from afar are heard.
    if (!players) {
      return;
    }
    const near = players.flatMap((player, seat) => (focus === MIDDLE || player.id === focus ? layoutForest(player.forest).map((tree) => ({ tree, island: islandOf(seat) })) : []));
    const singers = near.flatMap(({ tree, island }) => tree.dwellers.map(({ key, face }) => ({ id: key, species: face.species, island })));
    islands.current = new Map(singers.map(({ id, island }) => [id, island]));
    leave.current = settle?.(singers, (id) => world.current?.hear(islands.current.get(id) ?? "", id) ?? null);
    const now: Heard = { focus, trees: new Set(near.map(({ tree }) => tree.id)), dwellers: new Set(singers.map(({ id }) => id)) };
    const before = heard.current;
    heard.current = now;
    // Only what comes while the player looks on is new; everything else was there before.
    if (before?.focus === focus) {
      if ([...now.trees].some((id) => !before.trees.has(id))) {
        forest?.cue("leaves", still ? 0 : BURSTS);
      }
      singers.filter(({ id }) => !before.dwellers.has(id)).slice(0, 2).forEach(({ id, species }) => forest?.greet(id, species, still ? 0 : ARRIVES));
    }
  }, [focus, forest, players, settle, still, world]);

  const winter = view?.winterCards ?? 0;
  useEffect(() => {
    forest?.season(winter);
    return () => forest?.season(0);
  }, [forest, winter]);
  useEffect(() => {
    if (watching) {
      swishesOf(watching, still).slice(0, MOST_SWISHES).forEach((delay) => forest?.cue("card", delay));
    }
  }, [forest, still, watching]);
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
