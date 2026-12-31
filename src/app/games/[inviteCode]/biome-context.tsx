"use client";

import { createContext, useCallback, useContext } from "react";

import { FIRST_ENVIRONMENT, type Environment } from "../../../game/engine/environment";
import { biomeOf, type Biome } from "./forest-3d/biomes";

/** The code of the room, which decides who gets which colours, and where its forests stand. */
export const Table = createContext<{ game: string; environment: Environment }>({ game: "", environment: FIRST_ENVIRONMENT });

/** The colours of a seat in this game. */
export function useBiomes(): (seat: number) => Biome {
  const { game, environment } = useContext(Table);
  return useCallback((seat: number) => biomeOf(seat, game, environment), [environment, game]);
}
