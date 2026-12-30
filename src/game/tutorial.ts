import { applyAction } from "./engine/engine";
import { baseCards, winterCardIds } from "./engine/cards";
import type { PlayOption } from "./engine/options";
import type { GameAction, GameState, PlayAs } from "./engine/state";

export const LEARNER = "learner";
const NEIGHBOUR = "neighbour";
const NEIGHBOUR_NAME = "Hazel";

/** The cards that the story is about. */
const card = {
  oak: "oak-1",
  beech: "beech-1",
  hareOrFox: "lr-3",
  squirrel: "tb-7",
  /** Both show the symbol of the Oak. */
  oakSymbols: ["tb-5", "tb-13"],
  /** The learner needs neither of these. */
  spare: ["horse-chestnut-1", "tb-9"],
  birch: "birch-1"
};

/** From the top of the deck, in the order in which the story turns them over. */
const topOfDeck = [
  card.squirrel, // the learner's second card
  "linden-1", "sycamore-2", // the Birch: one for the clearing, one for the neighbour
  "douglas-fir-1", "tb-15", // the Beech: one for the clearing, one for the learner
  "beech-2", // the neighbour's second card
  winterCardIds[0], "linden-2", "lr-5", // two more for the neighbour
  winterCardIds[1], "silver-fir-1", // the Oak: one for the clearing
  winterCardIds[2]
];

/** What the learner is doing: nothing yet, looking at the deck and the clearing, choosing a half, paying, or about to confirm. */
export type Phase = "start" | "middle" | "picked" | "half" | "pay" | "ready";

type Lesson = { lesson: number; title: string };
/** One decision of the learner. Nothing else can be done meanwhile. */
export type LearnerMove = Lesson & {
  say: { start: string } & Partial<Record<Phase, string>>;
  /** While everybody watches what came of it. */
  after: string;
  /** "deck" or the card of the clearing to take. */
  take: string | null;
  /** The card to play. `payment` are the cards it may be paid with. */
  play: { cardId: string; as: PlayAs; treeId?: string; payment: string[] } | null;
};
type NeighbourMove = Lesson & {
  after: string;
  /** How long the neighbour waits, where there is something to read first. */
  waitMs?: number;
  act: (state: GameState) => GameAction;
};
export type Move = LearnerMove | NeighbourMove;

const draw = { lesson: 1, title: "Draw two cards" };
const plant = { lesson: 2, title: "Plant a tree" };
const invite = { lesson: 3, title: "Invite an animal" };
const bonus = { lesson: 4, title: "Earn a bonus" };
const again = { lesson: 5, title: "Use your extra turn" };
const winter = { lesson: 6, title: "Winter ends the game" };
export const LESSONS = 6;

/** The whole story. Every move makes one new version of the game, so the version tells which one is next. */
const moves: Move[] = [
  {
    ...draw, take: card.oak, play: null,
    say: {
      start: "On your turn you either draw two cards or play one. Press Draw cards.",
      middle: "The open cards are the clearing. Choose the Oak.",
      picked: "Press Take card."
    },
    after: "The Oak is yours."
  },
  {
    ...draw, take: "deck", play: null,
    say: {
      start: "Press Draw second card.",
      middle: "Now choose the deck. It is a surprise what you get.",
      picked: "Press Take card."
    },
    after: "A Red Squirrel. It will come in handy later."
  },
  {
    ...plant,
    after: `${NEIGHBOUR_NAME} plants a Birch. Every new tree also turns over a card for the clearing.`,
    act: () => ({ type: "play", cardId: card.birch, as: "tree", payment: [] })
  },
  {
    ...plant, take: null, play: { cardId: card.beech, as: "tree", payment: card.spare },
    say: {
      start: "Drag the Beech from your hand to the ground, or just press it.",
      pay: "It costs 1 other card. Pay with one you do not need, the Horse Chestnut or the Tawny Owl.",
      ready: "Press Play card. What you paid with goes to the clearing."
    },
    after: "Your first tree! A Beech also lets you draw a card."
  },
  {
    ...plant,
    after: `${NEIGHBOUR_NAME} takes the card you paid with. Think about what you leave for the others.`,
    act: ({ clearing }) => ({ type: "draw", from: [clearing.find((cardId) => card.spare.includes(cardId)) ?? "deck"] })
  },
  { ...plant, after: `${NEIGHBOUR_NAME} takes the card you paid with. Think about what you leave for the others.`, act: () => ({ type: "draw", from: ["deck"] }) },
  {
    ...invite, take: null, play: { cardId: card.hareOrFox, as: "left", payment: [] },
    say: {
      start: "One of your cards is both a European Hare and a Red Fox. Drag it onto your Beech.",
      half: "Only one of them can move in. Press the European Hare, which is free.",
      ready: "Press Play card. The other half disappears under the tree."
    },
    after: "The Hare lives on the left. A tree has room on four sides."
  },
  {
    ...invite,
    after: "A winter card! There are three in the deck, and the third one ends the game.",
    act: () => ({ type: "draw", from: ["deck", "deck"] })
  },
  {
    ...bonus, take: null, play: { cardId: card.oak, as: "tree", payment: card.oakSymbols },
    say: {
      start: "Now plant your Oak. Paying for it the right way brings a bonus.",
      pay: "Pay with the two cards that show an Oak leaf. If all symbols match, you get the bonus.",
      ready: "Both leaves light up, so you get another turn. Press Play card."
    },
    after: "All symbols matched, so it is your turn again."
  },
  {
    ...again, take: null, play: { cardId: card.squirrel, as: "top", treeId: "t3", payment: [] },
    say: {
      start: "Drag the Red Squirrel onto your Oak. Only on an Oak is it worth 5 points.",
      half: "Press the Red Squirrel.",
      ready: "Press Play card."
    },
    after: "5 points! Every card tells how it scores."
  },
  {
    ...winter,
    waitMs: 6000,
    after: "Two winter cards are out. The third one ends the game at once, even in the middle of a turn.",
    act: () => ({ type: "draw", from: ["deck", "deck"] })
  }
];

const FIRST_VERSION = 1;

/** A game that has gone on for a while, so that there is something in the clearing. */
export function startTutorial(name: string): GameState {
  const hand = [card.beech, card.hareOrFox, ...card.oakSymbols, ...card.spare];
  const theirs = [card.birch, "tb-20", "lr-14", "horse-chestnut-2"];
  const clearing = [card.oak, "sycamore-1"];
  const told = new Set([...hand, ...theirs, ...clearing, ...topOfDeck]);
  const rest = baseCards.map(({ id }) => id).filter((id) => !told.has(id));
  return {
    rules: "base",
    status: "active",
    version: FIRST_VERSION,
    turn: 1,
    players: [
      { id: LEARNER, name, hand, forest: [], cave: [] },
      { id: NEIGHBOUR, name: NEIGHBOUR_NAME, hand: theirs, forest: [], cave: [] }
    ],
    currentPlayer: 0,
    // The game ends long before the rest is reached.
    deck: [...topOfDeck, ...rest.slice(0, 40)],
    clearing,
    winterCards: 0,
    extraTurns: 0,
    drawing: false,
    steps: [],
    activeMushrooms: {},
    nextTreeId: 1,
    log: []
  };
}

export const isLearners = (move: Move | null): move is LearnerMove => move !== null && "say" in move;

/** What happens next in a game of this version; null once the story is over. */
export const nextMove = (version: number): Move | null => moves[version - FIRST_VERSION] ?? null;
/** What led to this version. */
export const lastMove = (version: number): Move | null => moves[version - FIRST_VERSION - 1] ?? null;

/** The only thing that may be drawn in a game of this version, "deck" or a card of the clearing; false where nothing may. */
export function askedCard(version: number): string | false {
  const move = nextMove(version);
  return (isLearners(move) && move.take) || false;
}

/** Lets the neighbour do what the story wants. Without anything to do for them the game stays the same. */
export function playNeighbour(state: GameState): GameState {
  const move = nextMove(state.version);
  return state.status === "active" && move && !isLearners(move) ? applyAction(state, NEIGHBOUR, move.act(state)) : state;
}

/** Whether the learner does what this step is about. */
export function isAsked(move: Move | null, action: GameAction): boolean {
  if (!isLearners(move)) {
    return false;
  }
  if (action.type === "draw") {
    return move.take !== null && action.from.length === 1 && action.from[0] === move.take;
  }
  const { play } = move;
  return action.type === "play" && play !== null && action.cardId === play.cardId && action.as === play.as && (!play.treeId || action.treeId === play.treeId) && action.payment.every((cardId) => play.payment.includes(cardId));
}

/** The ways to play a card that are left in this step. */
export function askedOptions(options: PlayOption[], cardId: string, move: Move | null): PlayOption[] {
  const play = isLearners(move) ? move.play : null;
  return options
    .filter(({ as }) => as !== "sapling")
    .map((option) => {
      if (play?.cardId !== cardId || play.as !== option.as) {
        return { ...option, blocked: "Not in this step" };
      }
      return play.treeId ? { ...option, treeIds: option.treeIds?.filter((treeId) => treeId === play.treeId) ?? null } : option;
    });
}
