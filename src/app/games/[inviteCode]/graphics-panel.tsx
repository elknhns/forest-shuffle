import React, { useEffect, useRef } from "react";

import type { Graphics, Level } from "./forest-3d/graphics";
import styles from "./game-table.module.css";

const qualities: Array<[Graphics["quality"], string]> = [["auto", "Auto"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]];
const frameRates: Array<[Graphics["frameRate"], string]> = [[30, "30"], [60, "60"], [null, "No limit"]];

type GraphicsPanelProps = {
  graphics: Graphics;
  /** What Auto uses at the moment; null before the first pictures. */
  level: Level | null;
  onChange: (graphics: Graphics) => void;
  onClose: () => void;
};

/** How this device draws the world. Nobody else at the table notices. */
export function GraphicsPanel({ graphics, level, onChange, onClose }: GraphicsPanelProps) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <aside aria-label="Graphics" className={styles.panel} onKeyDown={({ key }) => key === "Escape" && onClose()}>
      <div className={styles.panelTitle}>
        <h2>Graphics</h2>
        <button className={`button ${styles.small}`} data-plain="" onClick={onClose} ref={close} type="button">Close</button>
      </div>
      <div className={styles.graphics}>
        <Choice legend="Quality" onChange={(quality) => onChange({ ...graphics, quality })} options={qualities} value={graphics.quality} />
        {graphics.quality === "auto" ? <p>Auto lowers the detail when the picture slows down.{level ? ` Now: ${qualities.find(([id]) => id === level)?.[1]}.` : ""}</p> : null}
        <Choice legend="Frame rate" onChange={(frameRate) => onChange({ ...graphics, frameRate })} options={frameRates} value={graphics.frameRate} />
        <p>A lower limit saves battery.</p>
        <label className={styles.check}>
          <input checked={graphics.movesIn3d} onChange={({ target }) => onChange({ ...graphics, movesIn3d: target.checked })} type="checkbox" />
          Always watch moves in 3D
        </label>
        <p>Turn this off to stay in Cards view while cards are played.</p>
        <label className={styles.check}>
          <input checked={graphics.showRate} onChange={({ target }) => onChange({ ...graphics, showRate: target.checked })} type="checkbox" />
          Show frame rate
        </label>
      </div>
    </aside>
  );
}

/** Opens the panel: a word where there is room, a picture on a phone. */
export function GraphicsButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button aria-expanded={open} aria-label="Graphics" className={`button ${styles.small} ${styles.graphicsButton}`} onClick={onClick} type="button">
      <span>Graphics</span>
      <svg aria-hidden fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 20 20" width="18">
        <path d="M2 6h8m6 0h2M2 14h2m6 0h8" />
        <circle cx="13" cy="6" r="2.5" />
        <circle cx="7" cy="14" r="2.5" />
      </svg>
    </button>
  );
}

type ChoiceProps<Value> = { legend: string; options: Array<[Value, string]>; value: Value; onChange: (value: Value) => void };

function Choice<Value extends string | number | null>({ legend, options, value, onChange }: ChoiceProps<Value>) {
  return (
    <fieldset className={styles.choice}>
      <legend>{legend}</legend>
      {options.map(([option, label]) => (
        <label key={label}>
          <input checked={option === value} name={legend} onChange={() => onChange(option)} type="radio" />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
