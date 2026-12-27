"use client";

import React, { useEffect, useState } from "react";

const HURRY_SECONDS = 20;

/** Counts down to the end of the turn. The server decides when it is really over. */
export function TurnClock({ deadline, className }: { deadline: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <time className={className} data-hurry={seconds <= HURRY_SECONDS}>{timeLeft(seconds)}</time>;
}

export function timeLeft(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    return `${Math.floor(hours / 24)} d ${hours % 24} h`;
  }
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
