"use client";

import { useCallback, useEffect, useState } from "react";

import type { GameAction } from "../../../game/engine/state";
import type { GameView } from "../../../game/engine/view";

/** Often enough for everybody to watch a move at about the same time. */
const POLL_MS = 1000;
const OFFLINE = "The table could not be reached. Check your connection and try again.";

export type Game = Omit<ReturnType<typeof useGame>, "view">;

/** Holds the latest view of the game, polls for other players' moves and submits our own. */
export function useGame(inviteCode: string, initialView: GameView | null) {
  const [view, setView] = useState(initialView);
  // The host started the game while this page was open.
  if (initialView && !view) {
    setView(initialView);
  }
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The server sends the time that is left, so a wrong clock on this device does not matter.
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    const left = view?.turnSecondsLeft ?? null;
    setDeadline(left === null ? null : Date.now() + left * 1000);
  }, [view]);
  const url = `/games/${encodeURIComponent(inviteCode)}/state`;

  // A slow poll may arrive after our own move, so an older view never replaces a newer one.
  const accept = useCallback((next: GameView) => {
    setView((current) => (!current || next.version > current.version ? next : current));
  }, []);

  const version = view?.version;
  const refresh = useCallback(async () => {
    const response = await fetch(`${url}?version=${version}`, { cache: "no-store" });
    if (response.status === 200) {
      accept(((await response.json()) as { view: GameView }).view);
    }
  }, [accept, url, version]);

  const status = view?.status;
  useEffect(() => {
    if (status !== "active") {
      return;
    }
    const timer = setInterval(() => {
      if (!document.hidden) {
        // A missed poll is retried by the next one.
        refresh().catch(() => undefined);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, status]);

  const send = useCallback(
    async (action: GameAction): Promise<"done" | "refused" | "offline"> => {
      setSending(true);
      setError(null);
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version, action })
        });
        const result = (await response.json()) as { view?: GameView; error?: string };
        if (result.view) {
          accept(result.view);
          return "done";
        } else {
          setError(result.error ?? OFFLINE);
          if (response.status === 409) {
            await refresh();
          }
          return result.error ? "refused" : "offline";
        }
      } catch {
        setError(OFFLINE);
        return "offline";
      } finally {
        setSending(false);
      }
    },
    [accept, refresh, url, version]
  );

  return { view, deadline, error, sending, send };
}
