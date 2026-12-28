import type { EventView } from "./engine/events";

/** What everybody watches takes this long. The server knows it too, because nobody can play meanwhile. */

const STILL_MS = 1500;
const LAST_WINTER = 3;
/** Cards follow each other this closely, and no more than this many are shown. */
export const NEXT_CARD_MS = 185;
export const MOST_CARDS = 5;
/** Shown cards need no camera to arrive first. */
export const SHOW_AFTER_MS = 170;
/** A card that is shown to everybody rises to the camera, waits there to be read, and goes on. */
export const SHOWN = { riseMs: 600, holdMs: 1100, leaveMs: 680 };
/** A planted one is known already, or stays a secret, and then goes into the ground. */
export const PLANTED = { riseMs: 560, holdMs: 480, leaveMs: 640, sinkMs: 200 };
const shownMs = SHOW_AFTER_MS + SHOWN.riseMs + SHOWN.holdMs + SHOWN.leaveMs;
/** The full clearing is seen for a moment before the wind takes one card after another. */
export const WIND = { afterMs: 800, nextMs: 65, ms: 1350 };

/**
 * Once two winter cards are out, the next one ends the game. So every card from the deck stays face down for a while:
 * it trembles and only then turns over, one card after the other.
 */
export const TENSE = { trembleMs: 950, flipMs: 420, pauseMs: 700 };
/** From the fourth card on it goes faster. */
const PATIENT_CARDS = 3;
export const paceOf = (index: number) => (index < PATIENT_CARDS ? 1 : 0.5);
/** How long the cards before this one keep it waiting. */
export const tenseBefore = (index: number) => Array.from({ length: index }, (_, card) => (TENSE.trembleMs + TENSE.flipMs) * paceOf(card)).reduce((sum, ms) => sum + ms, 0);
/** Cards that rise with the others but stay face down, because a winter card came before them. */
export const waitingCards = (event: EventView): number => ((event.type === "draw" || event.type === "winter") && event.waiting) || 0;
/** How many cards of this scene are turned over in that way. */
export function tenseCards(event: EventView): number {
  if (event.type === "draw") {
    return event.tense ? event.cards.slice(0, MOST_CARDS).filter(({ from }) => from === "deck").length : 0;
  }
  return (event.type === "reveal" && event.tense) || (event.type === "winter" && event.stage === LAST_WINTER) ? 1 : 0;
}
const tensionMs = (event: EventView) => tenseBefore(tenseCards(event));
/** The last winter card is seen by everybody before the blizzard begins. */
export const blizzardAfterMs = (still: boolean) => (still ? 0 : SHOW_AFTER_MS + SHOWN.riseMs + tenseBefore(1) + TENSE.pauseMs);

/** What every further card adds to a scene. */
const more = (count: number) => (Math.min(count, MOST_CARDS) - 1) * NEXT_CARD_MS;

/** How long everybody watches. */
export function sceneMs(event: EventView, still: boolean): number {
  if (event.type === "winter" && event.stage === LAST_WINTER) {
    return still ? STILL_MS : blizzardAfterMs(still) + 6000;
  }
  if (still) {
    return STILL_MS;
  }
  switch (event.type) {
    case "pay":
    case "reveal":
      return landingMs(event, still) + 100;
    case "draw":
      return landingMs(event, still) + 300;
    case "clear":
      return landingMs(event, still) + 100;
    case "cave":
      return 2550;
    default:
      return 3400;
  }
}

/** When, within its scene, what it brought is there: the tree grows once its card is in the ground. */
export function landingMs(event: EventView, still: boolean): number {
  if (still) {
    return 0;
  }
  switch (event.type) {
    case "pay":
      return shownMs + more(event.cards.length);
    case "draw":
      // It has left the picture by then, and comes up again in the hand.
      return shownMs - 200 + more(event.cards.length) + tensionMs(event);
    case "plant":
      return SHOW_AFTER_MS + PLANTED.riseMs + PLANTED.holdMs + PLANTED.leaveMs + PLANTED.sinkMs / 2;
    case "reveal":
      return shownMs + tensionMs(event);
    case "clear":
      return WIND.afterMs + (event.cards.length - 1) * WIND.nextMs + WIND.ms;
    case "winter":
      return 1280 + (event.stage === LAST_WINTER ? blizzardAfterMs(still) : 0);
    case "cave":
      return 760;
  }
}
