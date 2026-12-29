"use client";

import React, { useEffect, useRef } from "react";

import type { Graphics, Level } from "./forest-3d/graphics";
import { createPacer } from "./forest-3d/pacer";
import { winterTexts } from "./moments";
import { createStorm, stormAt } from "./storm";
import styles from "./winter-overlay.module.css";

const LAST_WINTER = 3;
/** Flakes in the storm. */
const FLAKES: Record<Level, number> = { low: 450, medium: 900, high: 1500 };

type WinterOverlayProps = {
  /** The winter card everybody is watching at the moment. */
  stage: number | null;
  still: boolean;
  /** As many pictures a second as the forest, and no more snow than this device can move. */
  frameRate?: Graphics["frameRate"];
  level?: Level;
};

/** Announces a winter card. The third one is a storm that hides the whole screen, and behind it the game ends. */
export function WinterOverlay({ stage, still, frameRate = 30, level = "medium" }: WinterOverlayProps) {
  if (stage === null) {
    return null;
  }
  if (stage === LAST_WINTER && !still) {
    return <Storm frameRate={frameRate} level={level} />;
  }
  return (
    <div className={stage === LAST_WINTER ? styles.blizzard : styles.announcement} data-still={still} key={stage} role="status">
      <p className="display">{winterTexts[stage]}</p>
    </div>
  );
}

function Storm({ frameRate, level }: { frameRate: Graphics["frameRate"]; level: Level }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const whole = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLParagraphElement>(null);
  // The storm goes on as it began, also when the forest finds another level meanwhile.
  const settings = useRef({ frameRate, level });
  useEffect(() => {
    const [picture, screen, text] = [canvas.current!, whole.current!, words.current!];
    const context = picture.getContext("2d");
    const draw = context && createStorm(context, FLAKES[settings.current.level]);
    // The same timetable as the forest's, for everything here: the words too.
    const pacer = createPacer();
    pacer.limit(settings.current.frameRate);
    let began: number | null = null;
    let frame = requestAnimationFrame(function paint(now) {
      frame = requestAnimationFrame(paint);
      if (!pacer.isDue(now)) {
        return;
      }
      began ??= now;
      const ms = now - began;
      const { clientWidth: width, clientHeight: height } = screen;
      if (picture.width !== width || picture.height !== height) {
        // Snow is soft, so one point for each pixel of the page is enough.
        Object.assign(picture, { width, height });
      }
      const { left, width: long, top, height: high } = text.getBoundingClientRect();
      draw?.(ms, width, height, { left, width: long, middle: top + high / 2, height: high * 0.8 });
      const { words: uncovered, over } = stormAt(ms);
      text.style.setProperty("--bare", String(uncovered));
      screen.style.opacity = String(1 - over);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className={styles.storm} ref={whole} role="status">
      <canvas aria-hidden="true" ref={canvas} />
      <p className="display" ref={words}>{winterTexts[LAST_WINTER]}</p>
    </div>
  );
}
