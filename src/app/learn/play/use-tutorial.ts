"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { applyAction } from "../../../game/engine/engine";
import { RuleError, type GameAction } from "../../../game/engine/state";
import { viewGame, type GameView } from "../../../game/engine/view";
import { isAsked, isLearners, LEARNER, nextMove, playNeighbour, startTutorial } from "../../../game/tutorial";
import type { Game } from "../../games/[inviteCode]/use-game";

/** The neighbour seems to think for a moment. */
const THINKING_MS = 900;

/** The same as `useGame`, without a server: the story decides what the neighbour does and what the learner may do. */
export function useTutorial(name: string): Game & { view: GameView } {
  const [state, setState] = useState(() => startTutorial(name));
  const view = useMemo(() => viewGame(state, LEARNER), [state]);

  useEffect(() => {
    const move = nextMove(state.version);
    if (!move || isLearners(move)) {
      return;
    }
    const timer = setTimeout(() => setState(playNeighbour), move.waitMs ?? THINKING_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const send = useCallback(
    async (action: GameAction): Promise<"done" | "refused" | "offline"> => {
      if (!isAsked(nextMove(state.version), action)) {
        return "refused";
      }
      try {
        setState(applyAction(state, LEARNER, action));
        return "done";
      } catch (error) {
        if (error instanceof RuleError) {
          return "refused";
        }
        throw error;
      }
    },
    [state]
  );

  return { view, connection: "good", deadline: null, error: null, sending: false, send };
}
