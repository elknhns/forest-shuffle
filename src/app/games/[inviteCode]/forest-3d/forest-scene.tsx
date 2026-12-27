"use client";

import { Text } from "@mantine/core";
import React, { useEffect, useRef, useState } from "react";

import type { CardFace } from "../../../../game/engine/cards";
import { layoutForest } from "../../../../game/engine/forest-layout";
import type { PlayerView } from "../../../../game/engine/view";
import styles from "../game-board.module.css";
import { createForestWorld, type ForestWorld } from "./world";

type ForestSceneProps = {
  /** In the order of their seats. */
  players: Array<Pick<PlayerView, "id" | "name" | "forest" | "caveCount">>;
  visitedId: string;
  onInspect: (faces: CardFace[]) => void;
  onVisit: (playerId: string) => void;
  /** The first picture with every model of the visited island. */
  onReady?: () => void;
  onUnavailable?: () => void;
  /** For whoever tells the world to do more than show the forests. */
  worldRef?: React.RefObject<ForestWorld | null>;
};

/** Islands belong to seats: somebody has another id while waiting than in the game. */
const islandOf = (seat: number) => `seat-${seat}`;

/** A 3D picture of every player's forest, each on an island of its own; one of them is visited. Loaded on demand, because three.js is large. */
export default function ForestScene({ players, visitedId, onInspect, onVisit, onReady, onUnavailable, worldRef }: ForestSceneProps) {
  const container = useRef<HTMLDivElement>(null);
  const world = useRef<ForestWorld | null>(null);
  const handlers = useRef({ onInspect, onVisit, onReady, onUnavailable, players });
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    handlers.current = { onInspect, onVisit, onReady, onUnavailable, players };
  }, [onInspect, onReady, onUnavailable, onVisit, players]);

  useEffect(() => {
    if (!container.current) {
      return;
    }
    try {
      world.current = createForestWorld(container.current, {
        onPick: (face) => handlers.current.onInspect([face]),
        onVisit: (island) => {
          const player = handlers.current.players.find((_, seat) => islandOf(seat) === island);
          if (player) {
            handlers.current.onVisit(player.id);
          }
        },
        onReady: () => handlers.current.onReady?.()
      });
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
  }, [worldRef]);

  useEffect(() => {
    const forests = players.map(({ name, forest, caveCount }, seat) => ({ id: islandOf(seat), name, trees: layoutForest(forest), caveCount }));
    world.current?.show(forests, islandOf(players.findIndex(({ id }) => id === visitedId)));
  }, [players, visitedId]);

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
