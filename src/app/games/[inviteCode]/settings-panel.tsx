import Link from "next/link";
import React, { useEffect, useRef } from "react";

import { useSlide } from "../../components/slide";

import type { Graphics, Level } from "./forest-3d/graphics";
import styles from "./game-table.module.css";
import type { SoundSettings } from "../../sound/settings";

const qualities: Array<[Graphics["quality"], string]> = [["auto", "Auto"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]];
const frameRates: Array<[Graphics["frameRate"], string]> = [[30, "30"], [60, "60"], [null, "No limit"]];

type SettingsPanelProps = {
  sound: SoundSettings;
  onSound: (sound: SoundSettings) => void;
  /** Null without a 3D picture. */
  graphics: Graphics | null;
  /** What Auto uses at the moment; null before the first pictures. */
  level: Level | null;
  onChange: (graphics: Graphics) => void;
  onClose: () => void;
  /** Somebody plays, and may want to do something else meanwhile. */
  canLeave?: boolean;
};

/** What this device plays and how it draws the world. Nobody else at the table notices. */
export function SettingsPanel({ sound, onSound, graphics, level, onChange, onClose, canLeave = false }: SettingsPanelProps) {
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useSlide(panel, "sheet");
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  return (
    <aside aria-label="Settings" className={styles.panel} onKeyDown={({ key }) => key === "Escape" && onClose()} ref={panel}>
      <div className={styles.panelTitle}>
        <h2>Settings</h2>
        <button className={`button ${styles.small}`} data-plain="" onClick={onClose} ref={close} type="button">Close</button>
      </div>
      <div className={styles.settings}>
        <h3>Sound</h3>
        <label className={styles.check}>
          <input checked={sound.on} onChange={({ target }) => onSound({ ...sound, on: target.checked })} type="checkbox" />
          Forest sounds
        </label>
        {sound.on ? (
          <>
            <label className={styles.volume}>
              Volume
              <input max={100} min={0} onChange={({ target }) => onSound({ ...sound, volume: Number(target.value) / 100 })} step={5} type="range" value={Math.round(sound.volume * 100)} />
            </label>
            <label className={styles.check}>
              <input checked={sound.music} onChange={({ target }) => onSound({ ...sound, music: target.checked })} type="checkbox" />
              Soft music
            </label>
          </>
        ) : null}
        <p>The animals of the forest you look at call to each other.</p>
        {graphics ? <GraphicsChoices graphics={graphics} level={level} onChange={onChange} /> : null}
        {canLeave ? (
          <>
            <h3>This game</h3>
            <p>Your seat stays yours. You find this game again under Rooms.</p>
            <Link className={`button ${styles.small}`} href="/games">Go to Rooms</Link>
          </>
        ) : null}
      </div>
    </aside>
  );
}

function GraphicsChoices({ graphics, level, onChange }: { graphics: Graphics; level: Level | null; onChange: (graphics: Graphics) => void }) {
  return (
    <>
      <h3>Graphics</h3>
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
    </>
  );
}

/** Opens the panel: a word where there is room, a picture on a phone. */
export function SettingsButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button aria-expanded={open} aria-label="Settings" className={`button ${styles.small} ${styles.settingsButton}`} onClick={onClick} type="button">
      <span>Settings</span>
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
