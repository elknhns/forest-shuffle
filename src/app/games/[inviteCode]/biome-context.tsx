"use client";

import { createContext, useCallback, useContext } from "react";

import { biomeOf, type Biome } from "./forest-3d/biomes";

/** The code of the room, which decides who gets which colours. */
export const GameCode = createContext("");

/** The colours of a seat in this game. */
export function useBiomes(): (seat: number) => Biome {
  const game = useContext(GameCode);
  return useCallback((seat: number) => biomeOf(seat, game), [game]);
}
