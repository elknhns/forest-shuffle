"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { GameAction } from "../../../game/engine/state";
import type { GameView } from "../../../game/engine/view";
import { fetchWithin, useConnection } from "./use-connection";

/** Often enough for everybody to watch a move at about the same time. */
const POLL_MS = 1000;
/** After this long an answer is given up, and the next poll asks again. */
const POLL_PATIENCE_MS = 8000;
const SEND_PATIENCE_MS = 15_000;
const OFFLINE = "The table could not be reached. Check your connection and try again.";

export type Game = Omit<ReturnType<typeof useGame>, "view" | "heard">;

/** Holds the latest view of the game, polls for other players' moves and submits our own. */
export function useGame(inviteCode: string, initialView: GameView | null) {
  const [view, setView] = useState(initialView);
  const { connection, heard } = useConnection(view?.status !== "finished");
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
    const response = await fetchWithin(POLL_PATIENCE_MS, `${url}?version=${version}`, { cache: "no-store" });
    if (response.status < 500) {
      heard();
    }
    if (response.status === 200) {
      accept(((await response.json()) as { view: GameView }).view);
    }
  }, [accept, heard, url, version]);
  // A move whose answer was lost may have been made after all. Then there is nothing to try again.
  useEffect(() => setError((shown) => (shown === OFFLINE ? null : shown)), [version]);

  const status = view?.status;
  const asking = useRef(false);
  useEffect(() => {
    if (status !== "active") {
      return;
    }
    const poll = () => {
      // On a slow connection the answers would otherwise pile up.
      if (!document.hidden && !asking.current) {
        asking.current = true;
        // A missed poll is retried by the next one.
        refresh().catch(() => undefined).finally(() => {
          asking.current = false;
        });
      }
    };
    const timer = setInterval(poll, POLL_MS);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh, status]);

  const send = useCallback(
    async (action: GameAction): Promise<"done" | "refused" | "offline"> => {
      setSending(true);
      setError(null);
      try {
        const response = await fetchWithin(SEND_PATIENCE_MS, url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version, action })
        });
        if (response.status < 500) {
          heard();
        }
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
    [accept, heard, refresh, url, version]
  );

  return { view, heard, connection, deadline, error, sending, send };
}
