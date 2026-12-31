import { useState } from "react";

import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";

type Watching = { watching: EventView | null; /** Something is watched or about to be. */ busy: boolean };

/**
 * Whose turn everybody sees. The rules pass the turn on as soon as somebody has played, but on the table it only ends
 * once its last scene is over. Until then it belongs to whoever is watched. Null before the first turn and after the last.
 */
export function useTurnHolder(view: GameView | null, { watching, busy }: Watching): string | null {
  const [held, setHeld] = useState<string | null>(null);
  const holder = holderOf(view, watching, busy, held);
  if (holder !== held) {
    setHeld(holder);
  }
  return holder;
}

function holderOf(view: GameView | null, watching: EventView | null, busy: boolean, held: string | null): string | null {
  if (view?.status !== "active" || view.choosing.length > 0) {
    return null;
  }
  if (!busy) {
    return view.currentPlayerId;
  }
  if (!watching) {
    return held;
  }
  // First cards are nobody's turn.
  return watching.type === "deal" || watching.type === "redraw" ? null : watching.playerId;
}
