import type { Level } from "./graphics";

/** Screens are never exactly on time. */
const SLACK_MS = 1.5;
const order: Level[] = ["low", "medium", "high"];
const SLOW_SHARE = 0.8;
const SLOW_SECONDS = 3;
const SMOOTH_SECONDS = 20;
/** After loading, a scene or a change of level the first seconds say nothing. */
const REST_MS = 2000;

/** Decides which of the screen's turns become a picture. */
export function createPacer() {
  let gap = 0;
  let next = -Infinity;
  let drawn: number[] = [];
  return {
    limit(frameRate: 30 | 60 | null) {
      gap = frameRate === null ? 0 : 1000 / frameRate;
      next = -Infinity;
      drawn = [];
    },
    /** Follows a fixed timetable: counting from the last picture would skip turns on a screen as fast as the limit. */
    isDue(now: number): boolean {
      if (now < next - SLACK_MS) {
        return false;
      }
      // Whoever is late by a whole picture starts a new timetable instead of catching up.
      next = now - next > gap ? now + gap : next + gap;
      drawn = [...drawn.filter((at) => now - at <= 1000), now];
      return true;
    },
    /** Pictures a second, over the last second. */
    rate: () => (drawn.length < 2 ? 0 : ((drawn.length - 1) * 1000) / (drawn.at(-1)! - drawn[0]))
  };
}

/** Finds the most detail that stays smooth, at most `start`. */
export function createAutoLevel(start: Level) {
  let level = start;
  let best = start;
  let raised = false;
  let [slow, smooth] = [0, 0];
  let restUntil = -Infinity;

  function change(step: 1 | -1, now: number) {
    level = order[order.indexOf(level) + step];
    [slow, smooth] = [0, 0];
    restUntil = now + REST_MS;
  }

  return {
    level: () => level,
    /** Once a second. `calm` is false while nothing can be judged: models are loading, or a scene is being watched. */
    measure(rate: number, target: number, now: number, calm: boolean): Level {
      if (!calm) {
        [slow, smooth] = [0, 0];
        restUntil = now + REST_MS;
      } else if (now >= restUntil) {
        const isSlow = rate < target * SLOW_SHARE;
        slow = isSlow ? slow + 1 : 0;
        smooth = isSlow ? 0 : smooth + 1;
        if (slow >= SLOW_SECONDS && level !== "low") {
          change(-1, now);
          // More detail was tried and failed, so the picture does not keep going up and down.
          best = raised ? level : best;
          raised = false;
        } else if (smooth >= SMOOTH_SECONDS && level !== best) {
          change(1, now);
          raised = true;
        }
      }
      return level;
    },
    /** Slow although nothing is left to spare. */
    isStruggling: () => level === "low" && slow >= SLOW_SECONDS
  };
}
