"use client";

import { useCallback, useEffect, useState } from "react";

import { readGraphics, saveGraphics, type Graphics } from "./forest-3d/graphics";
import type { ForestWorld, Pace } from "./forest-3d/world";

/** The graphics settings of this device, and how the world is doing with them. */
export function useGraphics(world: React.RefObject<ForestWorld | null>) {
  /** Null on the server, which does not know the device. */
  const [graphics, setGraphics] = useState<Graphics | null>(null);
  const [pace, setPace] = useState<Pace | null>(null);
  useEffect(() => setGraphics(readGraphics(window.matchMedia("(pointer: coarse)").matches)), []);
  const showRate = graphics?.showRate ?? false;

  const change = useCallback((next: Graphics) => {
    setGraphics(next);
    saveGraphics(next);
    world.current?.graphics(next);
  }, [world]);
  const onPace = useCallback((next: Pace) => {
    // Without the number on the screen, only a real change is worth drawing the page again.
    setPace((known) => (!showRate && known?.level === next.level && known.struggling === next.struggling ? known : next));
  }, [showRate]);
  return { graphics, pace, change, onPace };
}
