/** Leaves take their full shape between the distance where the detailed tree appears and this share of it. */
const ALL_DETAIL = 0.6;
/** Never faster than this, in milliseconds: before a camera that rests every change shows, on a flight hardly any. */
const [AT_REST_MS, IN_FLIGHT_MS] = [2400, 600];

/** How much of the shape of its leaves a tree shows at this distance: nothing yet where its detailed model replaces the light one. */
export function detailAt(distance: number, closeUp: number): number {
  const share = Math.min(1, Math.max(0, (closeUp - distance) / (closeUp * (1 - ALL_DETAIL) || 1)));
  return share * share * (3 - 2 * share);
}

/** How a tree is seen: from where, and on a flight from where at its end, and how much of the way is done. */
export type LeafView = { isWatched: boolean; distance: number; closeUp: number; flight: { distance: number; done: number } | null };

/**
 * Decides how detailed the leaves of one tree are. Only where the camera comes to rest counts, not what it passes, and
 * all changes happen on the way: nothing is left to change once it has arrived.
 */
export function createLeafDetail(still: boolean) {
  /** Null while nobody can see it. */
  let share: number | null = null;
  let [goal, isSeen] = [0, false];
  let [pace, shownAt] = [AT_REST_MS, 0];
  let flight: { from: number; done: number } | null = null;
  return {
    /** Returns whether the detailed model is needed. */
    aim({ isWatched, distance, closeUp, flight: ahead }: LeafView): boolean {
      isSeen = isWatched && closeUp > 0;
      if (!isSeen) {
        [share, flight, goal] = [null, null, 0];
        return false;
      }
      const end = detailAt(ahead?.distance ?? distance, closeUp);
      if (ahead) {
        const isNew = !flight || ahead.done < flight.done;
        // Whatever comes into the picture on the way looks as it will at the end.
        flight = { from: isNew ? (share ?? end) : flight!.from, done: ahead.done };
      } else {
        flight = null;
      }
      goal = flight ? flight.from + (end - flight.from) * flight.done : end;
      pace = flight ? IN_FLIGHT_MS : AT_REST_MS;
      return end > 0 || goal > 0 || (share ?? 0) > 0;
    },
    /** What the material shows; `isDetailed` tells whether that model has arrived. */
    show(now: number, isDetailed: boolean): number {
      if (!isDetailed) {
        // From here the detailed model has to start, because everybody sees the light one.
        share = isSeen ? 0 : null;
        shownAt = now;
        return 1;
      }
      const step = still || share === null ? 1 : (now - shownAt) / pace;
      const before = share ?? goal;
      share = before + Math.max(-step, Math.min(step, goal - before));
      shownAt = now;
      return share;
    }
  };
}
export type LeafDetail = ReturnType<typeof createLeafDetail>;
