"use client";

import { Text } from "@mantine/core";
import React, { useEffect, useRef, useState } from "react";

import type { CardFace } from "../../../../game/engine/cards";
import { layoutForest } from "../../../../game/engine/forest-layout";
import type { PlayerView } from "../../../../game/engine/view";
import styles from "../game-board.module.css";
import { createForestWorld, type ForestWorld } from "./world";

type ForestSceneProps = { player: Pick<PlayerView, "id" | "name" | "forest" | "caveCount">; onInspect: (faces: CardFace[]) => void };

/** A 3D picture of one player's forest. Loaded on demand, because three.js is large. */
export default function ForestScene({ player, onInspect }: ForestSceneProps) {
  const container = useRef<HTMLDivElement>(null);
  const world = useRef<ForestWorld | null>(null);
  const framedPlayerId = useRef<string | null>(null);
  const inspect = useRef(onInspect);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    inspect.current = onInspect;
  }, [onInspect]);

  useEffect(() => {
    if (!container.current) {
      return;
    }
    try {
      world.current = createForestWorld(container.current, (face) => inspect.current([face]));
    } catch (error) {
      console.error("The 3D forest could not start", error);
      setUnavailable(true);
    }
    return () => {
      world.current?.dispose();
      world.current = null;
      framedPlayerId.current = null;
    };
  }, []);

  // Only another player's forest starts the camera over; a growing one leaves the player's own angle alone.
  useEffect(() => {
    world.current?.show(layoutForest(player.forest), player.caveCount, framedPlayerId.current !== player.id);
    framedPlayerId.current = player.id;
  }, [player]);

  if (unavailable) {
    return <Text p="lg">This browser cannot show 3D. The table still shows the same forest as cards.</Text>;
  }
  const dwellerCount = player.forest.reduce((total, tree) => total + Object.values(tree.slots).flat().length, 0);
  return (
    <div
      aria-label={`3D forest of ${player.name}: ${player.forest.length} trees and ${dwellerCount} dwellers, and a cave with ${player.caveCount} cards`}
      className={styles.scene}
      ref={container}
      role="img"
    />
  );
}
