import React from "react";

import { winterTexts } from "./moments";
import { blizzardAfterMs } from "../../../game/scene-time";
import styles from "./winter-overlay.module.css";

const STREAKS = 44;
/** The same storm for everybody, but no pattern that anyone could see. */
const chance = (index: number, salt: number) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

type WinterOverlayProps = {
  /** The winter card everybody is watching at the moment. */
  stage: number | null;
  still: boolean;
};

/** Announces a winter card. The third one is a blizzard that hides the whole screen, and behind it the game ends. */
export function WinterOverlay({ stage, still }: WinterOverlayProps) {
  if (stage === null) {
    return null;
  }
  const blizzard = stage === 3;
  return (
    <div className={blizzard ? styles.blizzard : styles.announcement} data-still={still} key={stage} role="status" style={{ "--after": `${blizzard ? blizzardAfterMs(still) : 0}ms` } as React.CSSProperties}>
      {blizzard && !still
        ? Array.from({ length: STREAKS }, (_, index) => (
            <i
              aria-hidden
              key={index}
              style={{ "--top": `${chance(index, 1) * 115 - 10}%`, "--long": `${12 + chance(index, 2) * 26}vmax`, "--thick": `${1.5 + chance(index, 3) * 4}px`, "--for": `${0.7 + chance(index, 4) * 0.9}s`, "--since": `${-chance(index, 5) * 1.6}s`, "--shade": index % 3 === 0 ? "#bccfd6" : "#ffffff" } as React.CSSProperties}
            />
          ))
        : null}
      <p className="display">{winterTexts[stage]}</p>
    </div>
  );
}
