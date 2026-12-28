import type { EventView } from "./engine/events";

/** What everybody watches takes this long. The server knows it too, because nobody can play meanwhile. */

const STILL_MS = 1500;
const LAST_WINTER = 3;
/** Cards follow each other this closely, and no more than this many are shown. */
export const NEXT_CARD_MS = 220;
export const MOST_CARDS = 5;

/** What every further card adds to a scene. */
const more = (count: number) => (Math.min(count, MOST_CARDS) - 1) * NEXT_CARD_MS;

/** How long everybody watches. */
export function sceneMs(event: EventView, still: boolean): number {
  if (event.type === "winter" && event.stage === LAST_WINTER) {
    return still ? STILL_MS : 6000;
  }
  if (still) {
    return STILL_MS;
  }
  switch (event.type) {
    case "pay":
    case "draw":
      return landingMs(event, still) + 100;
    case "reveal":
    case "clear":
      return 3200;
    case "cave":
      return 3000;
    default:
      return 4000;
  }
}

/** When, within its scene, what it brought is there: the tree grows once its card is in the ground. */
export function landingMs(event: EventView, still: boolean): number {
  if (still) {
    return 0;
  }
  switch (event.type) {
    case "pay":
      return 3000 + more(event.cards.length);
    case "draw":
      return 3100 + more(event.cards.length);
    case "plant":
      return 2300;
    case "reveal":
      return 2900;
    case "clear":
      return 2600;
    case "winter":
      return 1500;
    case "cave":
      return 900;
  }
}
