import { baseCards, cardFace, earnsBonus, getCard, getSpecies, sides, winterCardIds, type Ability, type Card, type Side, type Tag } from "./cards";
import { record, type DrawCause, type DrawnCard, type Turned } from "./events";
import { canOccupy, countSpecies, countTag, dwellersIn, hasTag } from "./forest";
import { FIRST_ENVIRONMENT, type Environment } from "./environment";
import { openSpots, spotsOf } from "./forest-spots";
import { seededRandom } from "./random";
import {
  CLEARING_LIMIT,
  HAND_LIMIT,
  RuleError,
  drawCount,
  STARTING_HAND,
  type GameAction,
  type GamePlayer,
  type GameState,
  type LoggedCards,
  type PlayAs,
  type Step
} from "./state";

/** Returns an integer from 0 up to, but not including, the limit. */
export type RandomInt = (limit: number) => number;

const LOG_LENGTH = 100;
const removedCards: Record<number, number> = { 2: 30, 3: 20, 4: 10, 5: 0 };

/** Bots never look at a hand without a tree for long: they swap it at once. */
export function createGame(seats: Array<{ id: string; name: string; isBot?: boolean }>, random: RandomInt, environment: Environment = FIRST_ENVIRONMENT): GameState {
  const removed = removedCards[seats.length];
  if (removed === undefined) {
    throw new RuleError("Forest Shuffle needs 2 to 5 players");
  }

  const deck = buildDeck(removed, random);
  const state: GameState = {
    rules: "base",
    environment,
    status: "active",
    version: 1,
    turn: 1,
    players: seats.map(({ id, name }) => ({ id, name, hand: deck.splice(0, STARTING_HAND), forest: [], cave: [] })),
    currentPlayer: random(seats.length),
    deck,
    clearing: [],
    winterCards: 0,
    extraTurns: 0,
    drawing: false,
    steps: [],
    activeMushrooms: {},
    nextTreeId: 1,
    log: []
  };
  log(state, "starts the game");
  record(state, { type: "deal", hands: state.players.map(({ id, hand }) => ({ playerId: id, cards: [...hand] })) });
  for (const player of state.players.filter(({ hand }) => !hasTree(hand))) {
    if (seats.some(({ id, isBot }) => isBot && id === player.id)) {
      redraw(state, player);
    } else {
      state.choosing = [...(state.choosing ?? []), player.id];
    }
  }
  return state;
}

const hasTree = (hand: string[]) => hand.some((cardId) => getCard(cardId).kind === "tree");

/** The old cards leave the game. The first cards of the deck are never winter cards. */
function redraw(state: GameState, player: GamePlayer): void {
  const old = player.hand;
  player.hand = state.deck.splice(0, STARTING_HAND);
  record(state, { type: "redraw", old, cards: [...player.hand] }, player.id);
  log(state, "had no tree and drew 6 new cards", { cards: [...player.hand], secret: true }, player);
}

/** Once, before the first turn. All players without a tree decide at the same time. */
function chooseHand(state: GameState, playerId: string, swaps: boolean): void {
  const player = state.players.find(({ id }) => id === playerId);
  if (!player || !state.choosing?.includes(playerId)) {
    throw new RuleError("You cannot change your first cards any more");
  }
  state.choosing = state.choosing.filter((id) => id !== playerId);
  if (swaps) {
    redraw(state, player);
  } else {
    log(state, "kept a hand without a tree", {}, player);
  }
}

/** The lower third holds the winter cards: one on top of it, two shuffled in. */
function buildDeck(removed: number, random: RandomInt): string[] {
  const cards = shuffle(baseCards.map(({ id }) => id), random).slice(removed);
  const lowerThird = cards.splice(cards.length - Math.floor(cards.length / 3));
  const [first, ...others] = winterCardIds;
  return [...cards, first, ...shuffle([...lowerThird, ...others], random)];
}

function shuffle<T>(items: T[], random: RandomInt): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = random(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** Applies one player decision. The given state is never changed; an illegal action throws a RuleError. */
export function applyAction(previous: GameState, playerId: string, action: GameAction): GameState {
  if (previous.status === "finished") {
    throw new RuleError("This game is over");
  }
  const choosesHand = action.type === "redraw" || action.type === "keep";
  if (!choosesHand && previous.choosing?.length) {
    throw new RuleError("Wait until everybody has chosen their first cards");
  }
  if (!choosesHand && previous.players[previous.currentPlayer].id !== playerId) {
    throw new RuleError("It is not your turn");
  }

  const state = structuredClone(previous);
  state.version += 1;

  if (action.type === "redraw" || action.type === "keep") {
    chooseHand(state, playerId, action.type === "redraw");
    return state;
  }

  if (action.type === "draw") {
    drawAction(state, action);
    return state;
  }

  if (action.type === "play") {
    playAction(state, action);
  } else if (action.type === "raccoon") {
    raccoonAction(state, action.cardIds);
  } else {
    finishPlaying(state);
  }

  resolveSteps(state);
  if (state.status === "active" && state.steps.length === 0) {
    endTurn(state);
  }
  return state;
}

/** Ends a turn that took too long: open effects are declined, and whoever did nothing yet draws two cards. */
export function runOutOfTime(previous: GameState): GameState {
  if (previous.status === "finished") {
    throw new RuleError("This game is over");
  }

  const state = structuredClone(previous);
  state.version += 1;
  if (state.choosing?.length) {
    // Whoever did not choose keeps their cards, and the first turn begins.
    [...state.choosing].forEach((playerId) => chooseHand(state, playerId, false));
    return state;
  }
  log(state, "ran out of time");

  if (state.steps.length === 0) {
    takeFromDeck(state, state.drawing ? 1 : 2, "time", state.drawn);
  }
  while (state.status === "active" && state.steps.length > 0) {
    if (state.steps[0].type === "play") {
      finishPlaying(state);
    } else if (state.steps[0].type === "raccoon") {
      state.steps.shift();
    }
    resolveSteps(state);
  }
  if (state.status === "active") {
    endTurn(state);
  }
  return state;
}

function currentPlayer(state: GameState): GamePlayer {
  return state.players[state.currentPlayer];
}

function log(state: GameState, text: string, shown: LoggedCards = {}, { id }: GamePlayer = currentPlayer(state)): void {
  state.log = [...state.log, { version: state.version, playerId: id, text, ...shown }].slice(-LOG_LENGTH);
}

const countOf = (cards: string[]) => `${cards.length} card${cards.length === 1 ? "" : "s"}`;

function removeFrom(cards: string[], cardId: string, message: string): void {
  const index = cards.indexOf(cardId);
  if (index < 0) {
    throw new RuleError(message);
  }
  cards.splice(index, 1);
}

// --- Drawing -----------------------------------------------------------------

function drawAction(state: GameState, action: Extract<GameAction, { type: "draw" }>): void {
  if (state.steps.length > 0) {
    throw new RuleError("Finish the card you played first");
  }

  const player = currentPlayer(state);
  if (player.hand.length >= HAND_LIMIT) {
    throw new RuleError("You already hold 10 cards, so you must play one");
  }

  const count = drawCount({ held: player.hand.length, open: state.deck.length + state.clearing.length, drawing: state.drawing });
  // One by one, or both at once as browsers did that still have an older page open.
  if (action.from.length < 1 || action.from.length > count) {
    throw new RuleError(count === 1 ? "Take exactly 1 card" : `Take 1 or ${count} cards`);
  }

  const taken: DrawnCard[] = state.drawn ?? [];
  const open = action.from.filter((from) => from !== "deck");
  for (const cardId of open) {
    removeFrom(state.clearing, cardId, "That card is no longer in the clearing");
    player.hand.push(cardId);
    taken.push({ cardId, from: "clearing" });
    log(state, `took ${describeCard(cardId)} from the clearing`, { cards: [cardId] });
  }
  takeFromDeck(state, action.from.length - open.length, "turn", taken);
  if (state.status !== "active") {
    return;
  }
  if (action.from.length < count) {
    state.drawing = true;
  } else {
    endTurn(state);
  }
}

const LAST_WINTER = winterCardIds.length;
/** Once two winter cards are out, at least one card in this many keeps everybody waiting, and some more by chance. */
const SUSPENSE = { every: 4, percent: 30 };

/**
 * Whether everybody has to wait for this card, because it may be the one that ends the game. The one that does always lets them wait.
 * It is the same for everybody and follows from the deck, which nobody knows, so a game can still be played again move by move.
 */
function isTense(state: GameState, cardId: string): boolean {
  if (state.winterCards < LAST_WINTER - 1) {
    return false;
  }
  const calm = state.calm ?? 0;
  const seed = [...state.deck, state.version].join().split("").reduce((hash, sign) => (Math.imul(hash, 31) + sign.charCodeAt(0)) | 0, 7);
  const tense = getCard(cardId).kind === "winter" || calm >= SUSPENSE.every - 1 || seededRandom(seed)(100) < SUSPENSE.percent;
  state.calm = tense ? 0 : calm + 1;
  return tense;
}

/** Only what there is to tell. */
const told = ({ winters, tense }: Required<Turned>): Turned => ({ ...(winters.length > 0 ? { winters } : {}), ...(tense.length > 0 ? { tense } : {}) });

/** The third winter card brings the storm, after everybody has seen it. */
function storm(state: GameState): void {
  if (state.status === "finished" && state.winterCards === LAST_WINTER) {
    record(state, { type: "winter", stage: LAST_WINTER });
  }
}

/** Takes the top card for a `slot`. Winter cards are set aside and replaced; the third one ends the game. `turn` counts all cards turned over before. */
function takeTopCard(state: GameState, turned: Required<Turned>, { slot, turn }: { slot: number; turn: number }): string | null {
  for (let next = turn; ; next += 1) {
    const cardId = state.deck.shift();
    if (cardId === undefined) {
      finishGame(state);
      return null;
    }
    if (isTense(state, cardId)) {
      turned.tense.push(next);
    }
    if (getCard(cardId).kind !== "winter") {
      return cardId;
    }

    state.winterCards += 1;
    log(state, `revealed winter card ${state.winterCards} of 3`, { cards: [cardId] });
    turned.winters.push({ slot, stage: state.winterCards });
    if (state.winterCards === LAST_WINTER) {
      finishGame(state);
      return null;
    }
  }
}

function finishGame(state: GameState): void {
  state.status = "finished";
  state.steps = [];
  state.drawing = false;
  state.extraTurns = 0;
  delete state.drawn;
}

/** Draws for the current player and lets everybody watch it as one scene, together with what they had `taken` before. */
function takeFromDeck(state: GameState, count: number, cause: DrawCause, taken: DrawnCard[] = []): void {
  const player = currentPlayer(state);
  const wanted = Math.min(count, HAND_LIMIT - player.hand.length);
  const cards = [...taken];
  const turned: Required<Turned> = { winters: [], tense: [] };
  let drawn = 0;
  while (drawn < wanted) {
    const cardId = takeTopCard(state, turned, { slot: cards.length, turn: drawn + turned.winters.length });
    if (cardId === null) {
      break;
    }
    player.hand.push(cardId);
    cards.push({ cardId, from: "deck" });
    drawn += 1;
  }
  const isOver = state.status === "finished" && state.winterCards === LAST_WINTER;
  if (cards.length > 0 || turned.winters.length > 0) {
    // The last winter card has left the deck by now, but it takes the place of one of those everybody waits for.
    const slots = taken.length + Math.min(wanted, drawn + 1 + state.deck.length);
    record(state, { type: "draw", cause, cards, ...(isOver ? { slots } : {}), ...told(turned) });
  }
  storm(state);
  if (drawn > 0) {
    log(state, `drew ${drawn} card${drawn === 1 ? "" : "s"} from the deck`, { cards: cards.slice(taken.length).map(({ cardId }) => cardId), secret: true });
  }
}

// --- Playing cards -----------------------------------------------------------

function playAction(state: GameState, action: Extract<GameAction, { type: "play" }>): void {
  if (state.drawing) {
    throw new RuleError("Draw your second card first");
  }
  const step = state.steps[0];
  if (step && step.type !== "play") {
    throw new RuleError("Finish the current effect first");
  }

  const free = step?.reason === "free";
  if (free && step.tag && !matchesTag(action.cardId, action.as, step.tag)) {
    throw new RuleError("That card cannot be played with this effect");
  }

  const cardSteps = placeCard(state, action, free);
  if (!step) {
    state.steps = cardSteps;
    return;
  }

  // Everything this step plays is placed first; effects follow once the player is done.
  step.deferred.push(...cardSteps);
  if (step.remaining !== null) {
    step.remaining -= 1;
  }
  if (step.remaining === 0) {
    finishPlaying(state);
  }
}

function finishPlaying(state: GameState): void {
  const step = state.steps[0];
  if (step?.type !== "play") {
    throw new RuleError("There is nothing to finish");
  }
  state.steps = [...step.deferred, ...state.steps.slice(1)];
}

function placeCard(state: GameState, action: Extract<GameAction, { type: "play" }>, free: boolean): Step[] {
  const player = currentPlayer(state);
  removeFrom(player.hand, action.cardId, "That card is not in your hand");

  const card = getCard(action.cardId);
  const sapling = action.as === "sapling";
  const face = action.as === "sapling" ? undefined : cardFace(card, action.as);
  if (!sapling && !face) {
    throw new RuleError("That card cannot be played this way");
  }

  const definition = face && getSpecies(face.species);
  const cost = free ? 0 : (definition?.cost ?? 0);
  if (action.payment.length !== cost) {
    throw new RuleError(`Pay exactly ${cost} card${cost === 1 ? "" : "s"}`);
  }
  for (const paidCardId of action.payment) {
    removeFrom(player.hand, paidCardId, "Pay with other cards from your hand");
    state.clearing.push(paidCardId);
  }

  if (action.payment.length > 0) {
    record(state, { type: "pay", cards: action.payment });
    log(state, `paid with ${countOf(action.payment)}`, { cards: action.payment });
  }

  const isTree = action.as === "tree" || action.as === "sapling";
  if (action.as === "tree" || action.as === "sapling") {
    const open = openSpots(spotsOf(player.forest), state.environment);
    const spot = action.spot ?? open[0];
    if (!open.includes(spot)) {
      throw new RuleError("Plant next to your forest");
    }
    player.forest.push({
      id: `t${state.nextTreeId}`,
      cardId: action.cardId,
      sapling,
      spot,
      slots: { top: [], bottom: [], left: [], right: [] }
    });
    state.nextTreeId += 1;
  } else if (face) {
    const tree = player.forest.find(({ id }) => id === action.treeId);
    if (!tree) {
      throw new RuleError("Choose a tree in your forest");
    }
    if (!canOccupy(tree, action.as, face.species)) {
      throw new RuleError("That spot is already occupied");
    }
    tree.slots[action.as].push(action.cardId);
  }
  const treeId = isTree ? player.forest[player.forest.length - 1].id : (action.treeId ?? "");
  record(state, { type: "plant", cardId: action.cardId, as: action.as, treeId });
  log(state, sapling ? "planted a sapling" : `played ${definition?.name}${free ? " for free" : ""}`, { cards: [sapling ? null : action.cardId], as: action.as });

  const steps: Step[] = isTree ? [{ type: "reveal" }] : [];
  const mushroomDraws = countMushroomDraws(state, action.cardId, action.as);
  if (mushroomDraws > 0) {
    steps.push({ type: "ability", ability: { type: "draw", count: mushroomDraws } });
  }
  if (!free && face && definition) {
    const bonusEarned = earnsBonus(face.symbol, action.payment);
    const abilities = [...(definition.effect ?? []), ...(bonusEarned ? (definition.bonus ?? []) : [])];
    steps.push(...abilities.map((ability): Step => ({ type: "ability", ability })));
  }
  return steps;
}

function countMushroomDraws(state: GameState, cardId: string, as: PlayAs): number {
  const mushrooms = state.activeMushrooms;
  if (as === "tree" || as === "sapling") {
    return mushrooms.chanterelle ?? 0;
  }
  return (
    (as === "top" ? (mushrooms["penny-bun"] ?? 0) : 0) +
    (as === "bottom" ? (mushrooms["parasol-mushroom"] ?? 0) : 0) +
    (matchesTag(cardId, as, "paw") ? (mushrooms["fly-agaric"] ?? 0) : 0)
  );
}

function matchesTag(cardId: string, as: PlayAs, tag: Tag): boolean {
  const face = as === "sapling" ? undefined : cardFace(getCard(cardId), as);
  return face !== undefined && hasTag(face, tag);
}

function raccoonAction(state: GameState, cardIds: string[]): void {
  if (state.steps[0]?.type !== "raccoon") {
    throw new RuleError("Play a Raccoon first");
  }
  const player = currentPlayer(state);
  for (const cardId of cardIds) {
    removeFrom(player.hand, cardId, "That card is not in your hand");
    player.cave.push(cardId);
  }
  if (cardIds.length > 0) {
    record(state, { type: "cave", count: cardIds.length, from: "hand" });
    log(state, `put ${countOf(cardIds)} in the cave`, { cards: cardIds, secret: true });
  }
  state.steps[0] = { type: "ability", ability: { type: "draw", count: cardIds.length } };
}

// --- Effects and turn flow ---------------------------------------------------

/** Resolves automatic steps until the player has a decision to make or nothing is left. */
function resolveSteps(state: GameState): void {
  while (state.status === "active" && state.steps.length > 0) {
    const step = state.steps[0];
    if (needsDecision(state, step)) {
      return;
    }

    state.steps.shift();
    if (step.type === "reveal") {
      const turned: Required<Turned> = { winters: [], tense: [] };
      const cardId = takeTopCard(state, turned, { slot: 0, turn: 0 });
      if (cardId !== null) {
        state.clearing.push(cardId);
        log(state, `turned over ${describeCard(cardId)} for the clearing`, { cards: [cardId] });
      }
      if (cardId !== null || turned.winters.length > 0) {
        record(state, { type: "reveal", cardId, ...told(turned) });
      }
      storm(state);
    } else if (step.type === "play") {
      state.steps.unshift(...step.deferred);
    } else if (step.type === "ability") {
      const next = resolveAbility(state, step.ability);
      if (next) {
        state.steps.unshift(next);
      }
    }
  }
}

function resolveAbility(state: GameState, ability: Ability): Step | null {
  const player = currentPlayer(state);
  switch (ability.type) {
    case "draw":
      takeFromDeck(state, ability.count, "effect");
      return null;
    case "draw-per":
      takeFromDeck(state, ability.per === "deer" ? countTag(player.forest, "deer") : countSpecies(player.forest, ability.per), "effect");
      return null;
    case "extra-turn":
      state.extraTurns += 1;
      return null;
    case "bear":
      if (state.clearing.length > 0) {
        record(state, { type: "cave", count: state.clearing.length, from: "clearing", cards: state.clearing });
      }
      log(state, `moved ${state.clearing.length} clearing cards to the cave`, { cards: state.clearing });
      player.cave.push(...state.clearing);
      state.clearing = [];
      return null;
    case "raccoon":
      return { type: "raccoon" };
    case "free-play":
      return { type: "play", reason: "free", tag: ability.tag, remaining: ability.any ? null : 1, deferred: [] };
    case "mole":
      return { type: "play", reason: "mole", remaining: null, deferred: [] };
  }
}

function endTurn(state: GameState): void {
  state.drawing = false;
  delete state.drawn;
  if (state.clearing.length >= CLEARING_LIMIT) {
    record(state, { type: "clear", cards: state.clearing });
    log(state, "emptied the clearing", { cards: state.clearing });
    state.clearing = [];
  }

  if (state.extraTurns > 0) {
    state.extraTurns -= 1;
    log(state, "takes another turn");
  } else {
    state.currentPlayer = (state.currentPlayer + 1) % state.players.length;
  }
  state.turn += 1;

  // Mushrooms work from the turn after they were played.
  state.activeMushrooms = {};
  for (const { face } of dwellersIn(currentPlayer(state).forest)) {
    if (hasTag(face, "mushroom")) {
      state.activeMushrooms[face.species] = (state.activeMushrooms[face.species] ?? 0) + 1;
    }
  }
}

function needsDecision(state: GameState, step: Step): boolean {
  const player = currentPlayer(state);
  if (step.type === "raccoon") {
    return player.hand.length > 0;
  }
  if (step.type !== "play") {
    return false;
  }
  return step.tag === undefined ? player.hand.length > 0 : hasFreePlay(player, step.tag);
}

function hasFreePlay(player: GamePlayer, tag: Tag): boolean {
  return player.hand.some((cardId) =>
    sides.some((side: Side) => {
      const face = cardFace(getCard(cardId), side);
      return face !== undefined && hasTag(face, tag) && player.forest.some((tree) => canOccupy(tree, side, face.species));
    })
  );
}

function describeCard(cardId: string): string {
  const card: Card = getCard(cardId);
  if (card.kind === "winter") {
    return "a winter card";
  }
  const faces = card.kind === "tree" ? [card.face] : Object.values(card.faces);
  return faces.map((face) => getSpecies(face.species).name).join(" / ");
}
