"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import type { Singer } from "./chorus";
import { createForestSound, type Bearing, type ForestSound, type OnCall } from "./forest-sound";
import { readSound, saveSound, type SoundSettings } from "./settings";

type Hear = (id: string) => Bearing | null;
type Sounds = {
  /** Null until the device was asked. */
  settings: SoundSettings | null;
  change: (next: SoundSettings) => void;
  /** Whether anything can be heard now. Browsers keep a page silent until it was touched. */
  isHeard: boolean;
  forest: ForestSound;
  /** Whoever lives in the forest on the screen, and where; `onCall` is told before one of them calls. The function gives the place back to the birds far away. */
  settle: (singers: Singer[], hear: Hear, onCall?: OnCall) => () => void;
};
const SoundContext = createContext<Sounds | null>(null);

/** On pages without a forest a few birds are heard from afar. */
const farAway: Singer[] = (["chaffinch", "chaffinch", "bullfinch", "great-spotted-woodpecker"] as const).map((species, index) => ({ id: `far-${index}`, species }));
const FAR: Record<string, Bearing> = Object.fromEntries(farAway.map(({ id }, index) => [id, { pan: [-0.7, 0.6, -0.2, 0.9][index], near: 0.25 }]));
/** Different browsers count different ones as a touch. */
const gestures = ["pointerup", "touchend", "click", "keydown"] as const;

/** Plays the forest on every page. It lives around all of them, so going to another page never interrupts it. */
export function SoundProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SoundSettings | null>(null);
  const [isHeard, setIsHeard] = useState(false);
  const hear = useRef<Hear>(() => null);
  const watch = useRef<OnCall | undefined>(undefined);
  const [forest] = useState(() => {
    const made = createForestSound({ on: false, volume: 0, music: false }, (id) => hear.current(id) ?? FAR[id] ?? { pan: 0, near: 0.6 }, setIsHeard, (...call) => watch.current?.(...call));
    made.gather(farAway);
    return made;
  });

  useEffect(() => {
    const saved = readSound();
    setSettings(saved);
    forest.settings(saved);
    // Some browsers allow it at once, for pages that are visited often. The others wait for the first touch.
    forest.start();
    const start = () => forest.start();
    const rest = () => forest.rest(document.hidden);
    gestures.forEach((gesture) => window.addEventListener(gesture, start));
    document.addEventListener("visibilitychange", rest);
    return () => {
      gestures.forEach((gesture) => window.removeEventListener(gesture, start));
      document.removeEventListener("visibilitychange", rest);
      forest.dispose();
    };
  }, [forest]);

  const change = useCallback((next: SoundSettings) => {
    setSettings(next);
    saveSound(next);
    forest.settings(next);
    forest.start();
  }, [forest]);
  const settle = useCallback((singers: Singer[], next: Hear, onCall?: OnCall) => {
    hear.current = next;
    watch.current = onCall;
    forest.gather(singers);
    return () => {
      if (hear.current === next) {
        hear.current = () => null;
        watch.current = undefined;
        forest.gather(farAway);
      }
    };
  }, [forest]);

  const sounds = useMemo(() => ({ settings, change, isHeard, forest, settle }), [settings, change, isHeard, forest, settle]);
  return <SoundContext.Provider value={sounds}>{children}</SoundContext.Provider>;
}

/** Null outside of the provider, where nothing is played. */
export const useSound = () => useContext(SoundContext);
