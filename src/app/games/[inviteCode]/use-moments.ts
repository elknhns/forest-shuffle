"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { EventView } from "../../../game/engine/events";
import type { GameView } from "../../../game/engine/view";
import { beatsOf, landingMs, sceneMs } from "../../../game/scene-time";
import { queueFor, scoreBefore, viewBefore, type Moment } from "./moments";

/** A world that does not answer holds the game up for no longer than this. */
const GRACE_MS = 1000;

type Watched = { moment: Moment; index: number };
type Progress = {
  /** Everything up to this version was watched or skipped; null when the game has just been opened. */
  seen: number | null;
  current: Watched | null;
  /** The event whose result is already there, although its scene goes on. */
  landed: number | null;
  /** The last view without anything left to watch. */
  settled: GameView | null;
  /** Something was watched and the viewer has not turned away since. */
  attending: boolean;
};
/** What goes on around the cards of a scene: whether everything holds its breath, and which winter card has just been turned over. */
export type Mood = { suspense: boolean; winter: number | null };
const quiet: Mood = { suspense: false, winter: null };
type MomentOptions = {
  /** False while nobody can see the world yet. */
  ready: boolean;
  still: boolean;
  /** Somebody who already saw how it ended goes straight to the result. */
  skipsPast?: boolean;
  /** Shows one event; the next one waits for it. */
  play: (event: EventView, ms: number) => Promise<void>;
  /** After a scene that the same player is about to continue. */
  linger: () => void;
  /** Once, after the last scene. */
  done: () => void;
};

/** Somebody else took one card and still thinks about the second one. */
const isAwaited = (view: GameView | null) => view?.status === "active" && view.pending?.type === "draw-second" && view.currentPlayerId !== view.viewerId;

/** Lets everybody watch the moves one after another. `shown` is the game up to what has been watched. */
export function useMoments<View extends GameView | null>(view: View, { ready, still, skipsPast = false, play, linger, done }: MomentOptions): { shown: View; watching: EventView | null; /** Until the last scene of a row is over, also between two of them. */ playing: boolean; /** Something is watched or about to be. */ busy: boolean; mood: Mood; /** The viewer does not wait for what comes next. */ leave: () => void } {
  const [{ seen, current, landed, settled, attending }, setProgress] = useState<Progress>({ seen: null, current: null, landed: null, settled: null, attending: false });
  const [mood, setMood] = useState(quiet);
  const queue = useMemo(() => (view && !(skipsPast && seen === null && !current) ? queueFor(view, current ? current.moment.version : seen) : []), [current, seen, skipsPast, view]);
  const event = current?.moment.events[current.index] ?? null;
  const calls = useRef({ play, linger, done, view });
  useEffect(() => {
    calls.current = { play, linger, done, view };
  });

  const [next] = queue;
  useEffect(() => {
    if (!view || current) {
      return;
    }
    if (next && !document.hidden) {
      if (ready) {
        setProgress((known) => ({ ...known, current: { moment: next, index: 0 }, landed: null, attending: true }));
      }
    } else if (settled !== view) {
      setProgress((known) => ({ seen: view.version, current: null, landed: null, settled: view, attending: known.attending && isAwaited(view) }));
    }
  }, [current, next, ready, settled, view]);

  // Nobody watches in a hidden tab, so the game is simply there when they return.
  useEffect(() => {
    const skip = () => {
      const { view: present, done: finish } = calls.current;
      if (document.hidden && present) {
        setProgress((known) => ({ ...known, seen: present.version, current: null, landed: null, settled: present, attending: false }));
        finish();
      }
    };
    document.addEventListener("visibilitychange", skip);
    return () => document.removeEventListener("visibilitychange", skip);
  }, []);

  const eventId = event?.id;
  useEffect(() => {
    if (!event) {
      return;
    }
    let over = false;
    const ms = sceneMs(event, still);
    const end = () => {
      if (over) {
        return;
      }
      over = true;
      setProgress((known) => {
        if (!known.current) {
          return known;
        }
        const { moment, index } = known.current;
        return index + 1 < moment.events.length ? { ...known, current: { moment, index: index + 1 }, landed: null } : { ...known, seen: moment.version, current: null, landed: null };
      });
    };
    const landing = setTimeout(() => setProgress((known) => ({ ...known, landed: event.id })), landingMs(event, still));
    const guard = setTimeout(end, ms + GRACE_MS);
    setMood(quiet);
    const beats = beatsOf(event, still).map(({ at, ...change }) => setTimeout(() => setMood((known) => ({ ...known, ...change })), at));
    calls.current.play(event, ms).then(end, end);
    return () => {
      over = true;
      clearTimeout(landing);
      clearTimeout(guard);
      beats.forEach(clearTimeout);
      setMood(quiet);
    };
    // The same event comes again with every new view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, still]);

  // The camera only goes home once nothing else follows, now or after the player's second card.
  const wasWatching = useRef(false);
  const busy = current !== null || queue.length > 0;
  const playing = busy || (attending && isAwaited(view));
  const leave = useCallback(() => setProgress((known) => (known.attending && !known.current ? { ...known, attending: false } : known)), []);
  useEffect(() => {
    if (wasWatching.current && !busy) {
      if (playing) {
        calls.current.linger();
      } else {
        calls.current.done();
      }
    }
    wasWatching.current = current !== null || (wasWatching.current && playing);
  }, [busy, current, playing]);

  const shown = useMemo(() => {
    if (!view) {
      return view;
    }
    const rest = current ? current.moment.events.slice(current.index).filter(({ id }) => id !== landed) : [];
    const waiting = [...rest, ...queue.flatMap(({ events }) => events)];
    const before = viewBefore(view, waiting, settled ?? undefined, event?.id);
    // The points and the end of the game wait for the very last scene. Only the storm hides them itself.
    const isStorm = event?.type === "winter";
    // Snow falls as soon as its card is open.
    const winterCards = Math.max(before.winterCards, mood.winter ?? 0);
    return current && waiting.length === 0 && !(isStorm && !still) ? { ...view, status: "active", players: view.players.map((player) => ({ ...player, score: scoreBefore(player, view, settled) })) } : winterCards === before.winterCards ? before : { ...before, winterCards };
  }, [current, event?.id, event?.type, landed, mood.winter, queue, settled, still, view]) as View;

  return { shown, watching: event, playing, busy, mood, leave };
}
