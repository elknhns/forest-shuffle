import type { EventView } from "./engine/events";

/** What everybody watches takes this long. The server knows it too, because nobody can play meanwhile. */

const STILL_MS = 1500;
const LAST_WINTER = 3;
/** Cards follow each other this closely. */
export const NEXT_CARD_MS = 185;
/** Nobody holds or draws more, so all of them can be shown; more than fit beside each other lie in two rows. */
export const MOST_CARDS = 10;
export const ROW_CARDS = 5;
export const rowsOf = (count: number) => (count > ROW_CARDS ? 2 : 1);
/** Shown cards need no camera to arrive first. */
export const SHOW_AFTER_MS = 170;
/** A card that is shown to everybody rises to the camera, waits there to be read, and goes on. */
export const SHOWN = { riseMs: 600, holdMs: 1100, leaveMs: 680 };
/** A planted one is known already, or stays a secret. It is pressed into the ground, and before it is all in, what it brings begins to come up. */
export const PLANTED = { riseMs: 560, holdMs: 480, leaveMs: 640, pressMs: 920, wakesMs: 740, /** Enough for a tree, and for most of the way of an animal. */ growsMs: 1650 };
const shownMs = SHOW_AFTER_MS + SHOWN.riseMs + SHOWN.holdMs + SHOWN.leaveMs;
/** The full clearing is seen for a moment before the wind takes one card after another. */
export const WIND = { afterMs: 800, nextMs: 65, ms: 1350 };

/**
 * Every card from the deck rises face down and is turned over when its turn comes. Once two winter cards are out, some of them tremble
 * first, because the next winter card ends the game.
 */
export const TURN = { flipMs: 400, restMs: 200, trembleMs: 1500, /** What a card that kept everybody waiting then needs to be seen. */ reliefMs: 450 };
/** From the fourth card on it goes faster. */
const PATIENT_CARDS = 3;
/** A winter card is seen, fades away, and another card comes from the deck to its place. The last one simply stays. */
export const WINTER = { seenMs: 1150, fadeMs: 450, nextMs: 520, lastMs: 1100 };
/** The last card is seen for this long before all of them go on. */
const READ_MS = 650;

/** One card that is turned over. All times count from the beginning of its scene. */
export type Opening = {
  slot: number;
  /** Which winter card it is. */
  winter: number | null;
  tense: boolean;
  /** When it leaves the deck, and how long it takes to its place. */
  comesAt: number;
  comesMs: number;
  /** When it begins to tremble or to turn, when it is open, and when the next one may begin. */
  at: number;
  flipAt: number;
  openAt: number;
  overAt: number;
};

/** The places of a scene: of cards that are there, and of those that never came because the game ended first. */
export const slotsOf = (event: EventView): number => (event.type === "draw" ? Math.max(event.cards.length, event.slots ?? 0) : event.type === "reveal" ? 1 : 0);
const risenAt = (slots: number) => SHOW_AFTER_MS + (slots - 1) * NEXT_CARD_MS + SHOWN.riseMs;

/** All cards of a scene that come from the deck, in the order in which they are turned over. */
export function openingsOf(event: EventView): Opening[] {
  if (event.type !== "draw" && event.type !== "reveal") {
    return [];
  }
  const slots = slotsOf(event);
  // Events from before cards were turned over one by one only say that all of them are tense.
  const tense = Array.isArray(event.tense) ? event.tense : [];
  const isThere = (slot: number) => (event.type === "draw" ? event.cards[slot]?.from === "deck" : event.cardId !== null);
  const openings: Opening[] = [];
  let clock = risenAt(slots);
  for (let slot = 0; slot < slots; slot += 1) {
    const here = [...(event.winters ?? []).filter((winter) => winter.slot === slot).map(({ stage }) => stage), ...(isThere(slot) ? [null] : [])];
    here.forEach((winter, index) => {
      const turn = openings.length;
      const isTense = tense.includes(turn);
      const pace = turn < PATIENT_CARDS || winter !== null ? 1 : 0.6;
      const comes = index === 0 ? { comesAt: SHOW_AFTER_MS + slot * NEXT_CARD_MS, comesMs: SHOWN.riseMs } : { comesAt: clock, comesMs: WINTER.nextMs };
      const at = index === 0 ? clock : clock + WINTER.nextMs;
      const flipAt = at + (isTense ? TURN.trembleMs : 0);
      const openAt = flipAt + TURN.flipMs * pace;
      const rest = winter === LAST_WINTER ? WINTER.lastMs : winter !== null ? WINTER.seenMs + WINTER.fadeMs : isTense ? TURN.reliefMs : TURN.restMs * pace;
      openings.push({ slot, winter, tense: isTense, ...comes, at, flipAt, openAt, overAt: openAt + rest });
      clock = openAt + rest;
    });
  }
  return openings;
}

/** The last winter card stays where it was turned over, and everything else with it. */
export const endsGame = (event: EventView) => openingsOf(event).some(({ winter }) => winter === LAST_WINTER);
/** When all cards of a scene have been seen and go on to where they belong. */
export function leavesAt(event: EventView): number {
  const last = openingsOf(event).at(-1);
  return last ? last.overAt + (last.winter === null ? READ_MS : 0) : risenAt(slotsOf(event)) + SHOWN.holdMs;
}

/** Everybody gets their cards one round after the other. */
export const DEAL = { /** The mist of the opening has to clear first. */ afterMs: 1000, roundMs: 340, flyMs: 520, flipMs: 260, restMs: 900 };
/** The old cards sink away first. */
export const REDRAW = { sinkMs: 520, nextMs: 150 };
export const dealtAt = (round: number, seat: number, seats: number) => DEAL.afterMs + (round + seat / seats) * DEAL.roundMs;
export const redrawnAt = (index: number) => SHOW_AFTER_MS + REDRAW.sinkMs + index * REDRAW.nextMs;

/** The storm: how it covers the screen, then its words, then what comes after it. */
export const STORM = { ms: 7000, whiteFrom: 1500, whiteBy: 2700, wordsFrom: 2900, wordsBy: 4200, overFrom: 6200 };

/** What every further card adds to a scene. */
const more = (count: number) => (Math.min(count, MOST_CARDS) - 1) * NEXT_CARD_MS;

/** How long everybody watches. */
export function sceneMs(event: EventView, still: boolean): number {
  if (event.type === "winter" && event.stage === LAST_WINTER) {
    return still ? STILL_MS : STORM.ms;
  }
  if (still) {
    return STILL_MS;
  }
  switch (event.type) {
    case "pay":
      return landingMs(event, still) + 100;
    case "reveal":
      return endsGame(event) ? leavesAt(event) : landingMs(event, still) + 100;
    case "draw":
      return endsGame(event) ? leavesAt(event) : landingMs(event, still) + 300;
    case "deal":
    case "redraw":
      return landingMs(event, still) + 200;
    case "clear":
      return landingMs(event, still) + 100;
    case "plant":
      return landingMs(event, still) + PLANTED.growsMs;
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
      return endsGame(event) ? leavesAt(event) - 100 : leavesAt(event) + SHOWN.leaveMs - 200;
    case "deal":
      return dealtAt(Math.max(...event.hands.map(({ cards }) => cards.length)), 0, 1) + DEAL.flyMs + DEAL.restMs;
    case "redraw":
      return redrawnAt(event.cards.length) + DEAL.flyMs + DEAL.restMs;
    case "plant":
      return SHOW_AFTER_MS + PLANTED.riseMs + PLANTED.holdMs + PLANTED.leaveMs + PLANTED.wakesMs;
    case "reveal":
      return endsGame(event) ? leavesAt(event) - 100 : leavesAt(event) + SHOWN.leaveMs;
    case "clear":
      return WIND.afterMs + (event.cards.length - 1) * WIND.nextMs + WIND.ms;
    case "winter":
      // Behind the last storm the final count takes its place, before anybody can see it.
      return event.stage === LAST_WINTER ? STORM.whiteBy + 150 : 1280;
    case "cave":
      return 760;
  }
}

/** What changes around the cards within a scene: everything else is hidden while one of them trembles, and a winter card is announced once it is open. */
export type Beat = { at: number; suspense?: boolean; winter?: number };
export function beatsOf(event: EventView, still: boolean): Beat[] {
  return openingsOf(event).flatMap(({ tense, winter, at, openAt }): Beat[] => {
    if (still) {
      return winter === null || winter === LAST_WINTER ? [] : [{ at: 0, winter }];
    }
    return [
      ...(tense ? [{ at, suspense: true }] : []),
      // After the last one nothing comes back.
      ...(winter === LAST_WINTER ? [] : [{ at: openAt, suspense: false, ...(winter === null ? {} : { winter }) }])
    ];
  });
}
