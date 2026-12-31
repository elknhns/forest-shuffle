"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** "weak": the table has not answered for a while. "lost": there is no use in waiting without telling. */
export type Connection = "good" | "weak" | "lost";

const WEAK_AFTER_MS = 6000;
const LOST_AFTER_MS = 14_000;

export function connectionAfter(silenceMs: number, isOnline: boolean): Connection {
  return !isOnline || silenceMs >= LOST_AFTER_MS ? "lost" : silenceMs >= WEAK_AFTER_MS ? "weak" : "good";
}

/** A request that never waits longer than this. An answer that takes forever is worse than none, because nothing is tried again. */
export async function fetchWithin(ms: number, url: string, init: RequestInit = {}): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Judges the connection by how long ago the table was heard; `heard` has to be called with every answer. */
export function useConnection(listens: boolean): { connection: Connection; heard: () => void } {
  const [connection, setConnection] = useState<Connection>("good");
  const last = useRef(0);
  const heard = useCallback(() => {
    last.current = Date.now();
    setConnection("good");
  }, []);
  useEffect(() => {
    if (!listens) {
      setConnection("good");
      return;
    }
    last.current = Date.now();
    const judge = () => {
      if (document.hidden) {
        // Nobody asks from a hidden page, so its silence means nothing.
        last.current = Date.now();
      } else {
        setConnection(connectionAfter(Date.now() - last.current, navigator.onLine));
      }
    };
    const timer = setInterval(judge, 1000);
    window.addEventListener("offline", judge);
    return () => {
      clearInterval(timer);
      window.removeEventListener("offline", judge);
    };
  }, [listens]);
  return { connection, heard };
}
