"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import styles from "./mist.module.css";

const CLOSING_MS = 500;
const PARTING_MS = 1900;
/** Nobody stays in the mist for longer, whatever went wrong. */
const PATIENCE_MS = 8000;

type Weather = { cover: (title?: string) => Promise<void>; lift: () => void };
const MistContext = createContext<Weather>({ cover: () => Promise.resolve(), lift: () => undefined });

/** Closes the mist over the whole screen; `cover` resolves once nothing behind it can be seen. */
export const useMist = () => useContext(MistContext);

type MistProps = { parted: boolean; closing?: boolean; title?: string; children?: React.ReactNode };

/** The loading screen of the 3D world: thick mist that drifts apart, and is gone afterwards. */
export function Mist({ parted, closing = false, title, children }: MistProps) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!parted) {
      setGone(false);
      return;
    }
    const timer = setTimeout(() => setGone(true), PARTING_MS);
    return () => clearTimeout(timer);
  }, [parted]);

  if (gone && parted) {
    return null;
  }
  return (
    <div className={styles.mist} data-closing={closing} data-parted={parted}>
      <i /><i /><i />
      <div aria-hidden={parted} className={styles.words} role="status">
        {title ? <p className="display">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

const isRoom = (path: string) => /^\/games\/[^/]+$/.test(path);
const GROWING = "Growing the forest";

/** Hides the change between the 3D world of a room and any other page. */
export function MistProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mist, setMist] = useState<{ parted: boolean; title?: string } | null>(null);
  const patience = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const lift = useCallback(() => {
    clearTimeout(patience.current);
    setMist((current) => current && { ...current, parted: true });
  }, []);
  const cover = useCallback((title?: string) => {
    setMist({ parted: false, title });
    clearTimeout(patience.current);
    patience.current = setTimeout(lift, PATIENCE_MS);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return new Promise<void>((resolve) => setTimeout(resolve, calm ? 0 : CLOSING_MS));
  }, [lift]);
  useEffect(() => {
    lift();
    return () => clearTimeout(patience.current);
  }, [lift, pathname]);

  function followLink(event: React.MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (!link || !plain || link.target || link.hasAttribute("download") || link.origin !== window.location.origin) {
      return;
    }
    const entering = isRoom(link.pathname);
    if (link.pathname === pathname || !(entering || isRoom(pathname))) {
      return;
    }
    event.preventDefault();
    void cover(entering ? GROWING : undefined).then(() => router.push(link.pathname + link.search + link.hash));
  }

  const weather = useMemo(() => ({ cover, lift }), [cover, lift]);
  return (
    <MistContext.Provider value={weather}>
      <div onClickCapture={followLink} style={{ display: "contents" }}>{children}</div>
      {mist ? <Mist closing parted={mist.parted} title={mist.title} /> : null}
    </MistContext.Provider>
  );
}
