"use client";

import { useEffect, useState } from "react";

import type { Rematch } from "./rematch/route";

const ASK_MS = 3000;

/** Who already waits to play again; null while nobody does. */
export function useRematch(inviteCode: string): Rematch | null {
  const [room, setRoom] = useState<Rematch | null>(null);
  useEffect(() => {
    let isOver = false;
    const ask = async () => {
      if (document.hidden) {
        return;
      }
      try {
        const response = await fetch(`/games/${encodeURIComponent(inviteCode)}/rematch`, { cache: "no-store" });
        const next = response.ok ? ((await response.json()) as { room: Rematch | null }).room : undefined;
        if (!isOver && next !== undefined) {
          setRoom(next);
        }
      } catch {
        // The button works without it, and the next answer comes soon.
      }
    };
    void ask();
    const timer = setInterval(() => void ask(), ASK_MS);
    return () => {
      isOver = true;
      clearInterval(timer);
    };
  }, [inviteCode]);
  return room;
}
