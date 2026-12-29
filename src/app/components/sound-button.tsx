"use client";

import React, { useRef } from "react";

import { useSound } from "../sound/sound-provider";

/** Shows whether the forest can be heard, and turns it on or off. */
export function SoundButton() {
  const sounds = useSound();
  /** What was heard before the press: the press itself already lets the browser begin. */
  const wasHeard = useRef(false);
  if (!sounds) {
    return null;
  }
  const { settings, isHeard, change } = sounds;
  const isOn = Boolean(settings?.on && settings.volume > 0 && isHeard);
  const remember = () => {
    wasHeard.current = isOn;
  };
  function toggle() {
    if (settings) {
      change({ ...settings, on: !wasHeard.current, volume: settings.volume || 0.6 });
    }
  }
  return (
    <button aria-label={isOn ? "Turn sound off" : "Turn sound on"} className="sound-button" onClick={toggle} onKeyDown={remember} onPointerDown={remember} type="button">
      <svg aria-hidden fill="none" height="22" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 22 22" width="22">
        <path d="M3 8.5v5h3.5L11 17V5L6.5 8.5z" />
        <path d={isOn ? "M14 8.5a4 4 0 0 1 0 5M16.5 6a7.5 7.5 0 0 1 0 10" : "M14.5 9l4.5 4.5M19 9l-4.5 4.5"} />
      </svg>
    </button>
  );
}
