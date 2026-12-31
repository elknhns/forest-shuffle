"use client";

import { Text } from "@mantine/core";
import React, { useContext, useEffect, useRef, useState } from "react";

import type { CardFace } from "../../../../game/engine/cards";
import { layoutForest } from "../../../../game/engine/forest-layout";
import { openSpots, spotsOf } from "../../../../game/engine/forest-spots";
import type { PlayerView } from "../../../../game/engine/view";
import { Table } from "../biome-context";
import styles from "../game-table.module.css";
import { islandOf, MIDDLE } from "./middle";
import { createForestWorld, type ForestWorld, type Insets, type Pace } from "./world";

type ForestSceneProps = {
  /** In the order of their seats. */
  players: Array<Pick<PlayerView, "id" | "name" | "forest" | "caveCount"> & Partial<Pick<PlayerView, "score">>>;
  /** A player, or `MIDDLE`. */
  visitedId: string;
  /** From whose island the cards in the middle are read. */
  homeId?: string | null;
  table?: { clearing: string[]; deckCount: number | null; open: boolean | string };
  /** Whoever is to play stands in the sunlight; null for nobody. */
  turnId?: string | null;
  /** How many winter cards were turned over. */
  winter?: number;
  /** What the panels above the picture cover. */
  insets?: Insets;
  /** What the camera stays with, or null once it has left. */
  onInspect: (face: CardFace | null) => void;
  onVisit: (playerId: string) => void;
  onTake?: (card: "deck" | string) => void;
  onSpot?: (spot: number) => void;
  /** The first picture with every model of the visited island. */
  onReady?: () => void;
  onUnavailable?: () => void;
  onPace?: (pace: Pace) => void;
  /** For whoever tells the world to do more than show the forests. */
  worldRef?: React.RefObject<ForestWorld | null>;
};

const beforeTheGame = { clearing: [], deckCount: null, open: false };

/** A 3D picture of every player's forest, each on an island of its own; one of them is visited. Loaded on demand, because three.js is large. */
export default function ForestScene({ players, visitedId, homeId, table = beforeTheGame, turnId = null, winter = 0, insets, onInspect, onVisit, onTake, onSpot, onReady, onUnavailable, onPace, worldRef }: ForestSceneProps) {
  const { game, environment } = useContext(Table);
  const container = useRef<HTMLDivElement>(null);
  const world = useRef<ForestWorld | null>(null);
  const handlers = useRef({ onInspect, onVisit, onTake, onSpot, onReady, onUnavailable, onPace, players });
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    handlers.current = { onInspect, onVisit, onTake, onSpot, onReady, onUnavailable, onPace, players };
  }, [onInspect, onPace, onReady, onSpot, onTake, onUnavailable, onVisit, players]);

  useEffect(() => {
    if (!container.current) {
      return;
    }
    try {
      world.current = createForestWorld(container.current, {
        onPick: (face) => handlers.current.onInspect(face),
        onTake: (card) => handlers.current.onTake?.(card),
        onSpot: (spot) => handlers.current.onSpot?.(spot),
        onVisit: (island) => {
          if (island === MIDDLE) {
            handlers.current.onVisit(MIDDLE);
            return;
          }
          const player = handlers.current.players.find((_, seat) => islandOf(seat) === island);
          if (player) {
            handlers.current.onVisit(player.id);
          }
        },
        onReady: () => handlers.current.onReady?.(),
        onPace: (pace) => handlers.current.onPace?.(pace),
        onLost: () => handlers.current.onUnavailable?.()
      }, undefined, environment);
      if (worldRef) {
        worldRef.current = world.current;
      }
    } catch (error) {
      console.error("The 3D forest could not start", error);
      setUnavailable(true);
      handlers.current.onUnavailable?.();
    }
    return () => {
      world.current?.dispose();
      world.current = null;
      if (worldRef) {
        worldRef.current = null;
      }
    };
  }, [environment, worldRef]);

  useEffect(() => {
    if (insets) {
      world.current?.frame(insets);
    }
  }, [insets]);

  const opened = useRef(false);
  useEffect(() => {
    // Whoever opens a game in winter finds the snow already there.
    world.current?.winter(winter, { calm: !opened.current });
    opened.current = true;
  }, [winter]);

  useEffect(() => {
    world.current?.table(table.clearing, table.deckCount, table.open);
  }, [table]);

  useEffect(() => {
    const forests = players.map(({ name, forest, caveCount, score }, seat) => ({ id: islandOf(seat), points: score?.total ?? null, name, trees: layoutForest(forest), caveCount, spots: openSpots(spotsOf(forest), environment) }));
    const seatOf = (player: string | null | undefined) => players.findIndex(({ id }) => id === player);
    world.current?.show(forests, visitedId === MIDDLE ? MIDDLE : islandOf(seatOf(visitedId)), islandOf(Math.max(0, seatOf(homeId))), game);
  }, [environment, game, homeId, players, visitedId]);

  const turnSeat = players.findIndex(({ id }) => id === turnId);
  useEffect(() => {
    world.current?.shine(turnSeat < 0 ? null : islandOf(turnSeat));
  }, [turnSeat]);

  if (unavailable) {
    return <Text p="lg">This browser cannot show 3D. The table still shows the same forest as cards.</Text>;
  }
  const player = players.find(({ id }) => id === visitedId) ?? players[0];
  const neighbours = players.filter(({ id }) => id !== player.id).map(({ name }) => name);
  const dwellerCount = player.forest.reduce((total, tree) => total + Object.values(tree.slots).flat().length, 0);
  return (
    <div
      aria-label={`3D forest of ${player.name}: ${player.forest.length} trees and ${dwellerCount} dwellers, and a cave with ${player.caveCount} cards${neighbours.length > 0 ? `. Behind it: the islands of ${neighbours.join(", ")}` : ""}`}
      className={styles.scene}
      ref={container}
      role="img"
    />
  );
}
