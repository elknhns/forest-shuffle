"use client";

import { useCallback, useEffect, useState } from "react";

import type { GameAction } from "../../../game/engine/state";
import type { GameView } from "../../../game/engine/view";

const POLL_MS = 3000;
const OFFLINE = "The table could not be reached. Check your connection and try again.";

/** Holds the latest view of the game, polls for other players' moves and submits our own. */
export function useGame(inviteCode: string, initialView: GameView) {
  const [view, setView] = useState(initialView);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The server sends the time that is left, so a wrong clock on this device does not matter.
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    setDeadline(view.turnSecondsLeft === null ? null : Date.now() + view.turnSecondsLeft * 1000);
  }, [view]);
  const url = `/games/${encodeURIComponent(inviteCode)}/state`;

  // A slow poll may arrive after our own move, so an older view never replaces a newer one.
  const accept = useCallback((next: GameView) => {
    setView((current) => (next.version > current.version ? next : current));
  }, []);

  const refresh = useCallback(async () => {
    const response = await fetch(`${url}?version=${view.version}`, { cache: "no-store" });
    if (response.status === 200) {
      accept(((await response.json()) as { view: GameView }).view);
    }
  }, [accept, url, view.version]);

  useEffect(() => {
    if (view.status === "finished") {
      return;
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        // A missed poll is retried by the next one.
        refresh().catch(() => undefined);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, view.status]);

  const send = useCallback(
    async (action: GameAction) => {
      setSending(true);
      setError(null);
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: view.version, action })
        });
        const result = (await response.json()) as { view?: GameView; error?: string };
        if (result.view) {
          accept(result.view);
        } else {
          setError(result.error ?? OFFLINE);
          if (response.status === 409) {
            await refresh();
          }
        }
      } catch {
        setError(OFFLINE);
      } finally {
        setSending(false);
      }
    },
    [accept, refresh, url, view.version]
  );

  return { view, deadline, error, sending, send };
}
