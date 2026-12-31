"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getCard, getSpecies, type CardFace, type Tag } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import { countSymbol } from "../../../game/engine/forest";
import { placeOf, spotsOf } from "../../../game/engine/forest-spots";
import { playOptions, type PlayOption } from "../../../game/engine/options";
import { ROE_DEER_POINTS } from "../../../game/engine/scoring";
import { drawCount, HAND_LIMIT } from "../../../game/engine/state";
import { suggestPayment } from "../../../game/engine/suggest-payment";
import type { GameView } from "../../../game/engine/view";
import { askedOptions, isLearners, lastMove, nextMove, type Move, type Phase } from "../../../game/tutorial";
import { Slide, useSlide } from "../../components/slide";
import { CardArt, cardFaces, cardName } from "./card-art";
import { CardDetails, useReadingHint } from "./card-details";
import { CardsView, type Target } from "./cards-view";
import { Clearing } from "./clearing";
import { Coach } from "./coach";
import { MIDDLE } from "./forest-3d/middle";
import type { ForestWorld, Insets } from "./forest-3d/world";
import styles from "./game-table.module.css";
import { Fading } from "./fading";
import { Gliding } from "./gliding";
import { SettingsButton } from "./settings-panel";
import { Hand, type DragPhase, type DragPoint, type HandRole } from "./hand";
import { LogPanel } from "./log-panel";
import { describe } from "./moments";
import { isReady, missesBonus } from "./play-panel";
import { isOverPayment, PlayStage } from "./play-stage";
import { ShownCards } from "./shown-cards";
import { TopBar } from "./top-bar";
import { TimeWarning, TurnClock } from "./turn-clock";
import type { Game } from "./use-game";
import { FollowedCard, useCover } from "./followed-card";
import { useInsets } from "./use-insets";

/** The card that lies in the middle of the screen. `near` is the tree on which it was dropped. */
type Draft = { cardId: string; turn: number; option: PlayOption | null; near: string | null; treeId: string | null; spot: number | null; payment: string[] };
/** A card on its way from the hand to the ground, or to the cards that pay. */
type Dragged = { cardId: string; x: number; y: number; spot: number | null; paying: boolean };

/** What the 3D world tells whoever plays in it. */
export type SceneHandlers = { onInspect?: (face: CardFace | null) => void; onTake?: (card: "deck" | string) => void; onSpot?: (spot: number) => void };

type GameTableProps = {
  game: Game & { view: GameView };
  visitedId: string;
  onVisit: (id: string) => void;
  /** Whose turn it is on the table; null for nobody. */
  turnId: string | null;
  /** What everybody watches at the moment. Nobody can act meanwhile, but whatever was being prepared stays. */
  watching: EventView | null;
  /** From the first scene to the end of the last one, without a break between them. */
  playing: boolean;
  /** One of the cards on the screen may be the last winter; nothing else is seen meanwhile. */
  suspense?: boolean;
  /** The viewer turns to something else while the next scene is awaited. */
  onLeave?: () => void;
  /** Whether this device asks for less motion. */
  still?: boolean;
  /** False when there is no 3D picture; then the cards are all there is. */
  hasPicture: boolean;
  world: React.RefObject<ForestWorld | null>;
  scene: React.RefObject<SceneHandlers>;
  onCover: (insets: Insets, isBarHidden?: boolean) => void;
  /** From the final boards back to the results; there is no hand any more. */
  onResults: () => void;
  /** Somebody learns the game: a coach says what to do, and only that can be done. */
  teaches?: boolean;
  settings: { open: boolean; onToggle: (open: boolean) => void; struggling: boolean; movesIn3d: boolean; /** Stays in the cards view for good, for a device that is slow. */ onLighten: () => void };
};

const tagNames: Record<Tag, string> = {
  tree: "a tree",
  paw: "a pawed animal",
  bat: "a bat",
  bird: "a bird",
  insect: "an insect",
  butterfly: "a butterfly",
  cloven: "a cloven-hoofed animal",
  deer: "a deer",
  plant: "a plant",
  mushroom: "a mushroom",
  amphibian: "an amphibian"
};

/** Whether the viewer may take a card at this moment. */
export function mayDraw({ status, currentPlayerId, viewerId, pending, hand, choosing }: GameView): boolean {
  return status === "active" && choosing.length === 0 && currentPlayerId === viewerId && (pending === null || pending.type === "draw-second") && hand.length < HAND_LIMIT;
}

function clearSpots(world: React.RefObject<ForestWorld | null>) {
  world.current?.markSpots(null, null);
}

/** The game on top of the world: everything a player reads and presses. */
export function GameTable({ game, visitedId, onVisit, turnId, watching, playing, suspense = false, onLeave, still = false, hasPicture, world, scene, onCover, onResults, teaches = false, settings }: GameTableProps) {
  const { view, deadline, error, sending, send } = game;
  const [chosen, setDraft] = useState<Draft | null>(null);
  const [chosenForCave, setCaveCards] = useState<string[]>([]);
  const [prefersCards, setWantsCards] = useState(false);
  const [pulled, setPulled] = useState<Dragged | null>(null);
  const [showingLog, setShowingLog] = useState(false);
  /** Whoever waits for their turn sees the forests, and their own cards only if they want to. */
  const [peeks, setPeeks] = useState(false);
  /** The lighter view is offered once, to whose device cannot keep up. */
  const [offered, setOffered] = useState(false);
  const [inspected, setInspected] = useState<CardFace[]>([]);
  /** The card of the animal or tree that the camera stays with. */
  const [followed, setFollowed] = useState<CardFace | null>(null);
  /** What the player pressed last, "deck" or a card of the clearing. */
  const [picked, setPicked] = useState<{ turn: number; from: string } | null>(null);
  /** The version in which the player drew. */
  const [drawingSince, setDrawingSince] = useState<number | null>(null);

  const top = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  useSlide(top, "top");
  useSlide(bottom, "bottom");
  const insets = useInsets(top, bottom);

  const ownId = view.viewerId ?? view.players[0].id;
  const finished = view.status === "finished";
  /** Before the first turn, whoever has no tree decides about their cards. */
  const starting = view.choosing.length > 0;
  const swapping = view.viewerId !== null && view.choosing.includes(view.viewerId);
  const myTurn = !finished && !starting && view.currentPlayerId === view.viewerId;
  /** Who is told to be playing: whoever is still watched, although the rules may already wait for the next one. */
  const holderId = turnId ?? view.currentPlayerId;
  const pending = myTurn ? view.pending : null;
  const busy = sending || watching !== null;
  const { hint: readingHint, learned } = useReadingHint(myTurn && !teaches ? view.turn : null);
  const readCard = useCallback((cardId: string) => {
    learned();
    setInspected(cardFaces(cardId));
  }, [learned]);
  /** What a tutorial wants now, and while something is watched, what led to it. */
  const asked = teaches ? nextMove(view.version) : null;
  const [told, setTold] = useState<Move | null>(null);
  // Between two scenes the last hint stays.
  const lesson = !teaches ? null : watching ? lastMove(watching.version) : playing ? told : asked;
  if (lesson !== told) {
    setTold(lesson);
  }
  const toLearn = isLearners(asked) ? asked : null;
  const drawsNow = mayDraw(view) && (!teaches || toLearn?.take != null);
  const canDraw = drawsNow && !busy;
  const optionsOf = useCallback((cardId: string) => (teaches ? askedOptions(playOptions(view, cardId), cardId, asked) : playOptions(view, cardId)), [asked, teaches, view]);
  const canPlay = myTurn && (pending === null || pending.type === "play");
  const choosingCave = pending?.type === "raccoon";
  const drewOne = pending?.type === "draw-second";
  const inMiddle = visitedId === MIDDLE;
  const toDraw = drawCount({ held: view.hand.length, open: view.deckCount + view.clearing.length, drawing: drewOne });
  /** What the player is about to take; it counts only once they confirm it. */
  const toTake = picked && inMiddle && mayDraw(view) && picked.turn === view.turn && (picked.from === "deck" || view.clearing.includes(picked.from)) ? picked.from : null;
  /** With nothing in the clearing there is no second choice to wait for. */
  const takesBoth = toTake === "deck" && toDraw === 2 && view.clearing.length === 0;
  /** The cards view has no camera, so it opens the forest where something happens. */
  const cardsOf = !watching || watching.type === "winter" ? visitedId : happensInMiddle(watching) ? MIDDLE : watching.playerId;

  // What was being prepared stays, unless its turn is over or its card is gone.
  const draft = useMemo(() => {
    const holds = chosen && canPlay && chosen.turn === view.turn && view.hand.includes(chosen.cardId);
    return holds ? { ...chosen, payment: chosen.payment.filter((cardId) => view.hand.includes(cardId)) } : null;
  }, [canPlay, chosen, view]);
  const caveCards = choosingCave ? chosenForCave.filter((cardId) => view.hand.includes(cardId)) : [];
  /** The card can be paid as soon as it is clear where it goes. */
  const bill = !watching && draft?.option && !draft.option.blocked && draft.option.cost > 0 && (draft.option.treeIds === null || draft.treeId) ? draft.option : null;
  const owes = bill !== null && draft !== null && draft.payment.length < bill.cost;
  /** A price is asked for as soon as it is clear where the card goes, also when the player cannot pay it, or has just paid and may change their mind. */
  const isPriced = draft?.option != null && draft.option.cost > 0 && (draft.option.treeIds === null || draft.treeId !== null);
  /** Nothing covers a scene, and beside a card in the middle the hand is only there for its price. */
  const hidesHand = watching !== null || (myTurn ? draft !== null && !isPriced : !peeks && !starting);
  /** Everybody watches in 3D, and afterwards the cards come back to whoever had them open. */
  const borrowed = playing && settings.movesIn3d;
  const showingCards = !hasPicture || (prefersCards && !borrowed);
  /** The camera is with an animal or a tree, and its card is all there is beside it. */
  const reading = followed !== null && !showingCards && watching === null;
  const cover = useCover(reading, insets);
  useEffect(() => onCover(cover, reading), [cover, onCover, reading]);
  /** What the switch offers. While nothing moves but more is to come, it leads straight back to the cards. */
  const offersCards = !prefersCards || (borrowed && !watching);
  const dragged = pulled && canPlay && !watching && view.hand.includes(pulled.cardId) ? pulled : null;
  useEffect(() => {
    // Time ran out or the card is gone: it must not float there again in the next turn.
    if (pulled && !dragged) {
      setPulled(null);
    }
  }, [dragged, pulled]);
  /** Only a card that is to be planted looks for a place in the forest. */
  const planting = dragged?.paying ? null : dragged;
  /** A card that was pressed instead of dragged looks for its place in the same way, until it lies beside a tree. */
  const seeker = planting?.cardId ?? (draft && !draft.near ? draft.cardId : null);
  /** Once its half is chosen, only that one counts. */
  const seekerAs = planting ? null : (draft?.option?.as ?? null);
  /** Where a tree may go right now: for the card in the air, or for the one being prepared. */
  const plantable = useMemo(() => {
    const cardId = planting?.cardId ?? (draft && (draft.option ? draft.option.spots : !draft.near) ? draft.cardId : null);
    return cardId === null ? null : (optionsOf(cardId).find(({ spots, blocked }) => spots && !blocked)?.spots ?? null);
  }, [planting?.cardId, draft, optionsOf]);
  /** The trees beside which that card may go, by the spot on which they stand. */
  const welcoming = useMemo(() => {
    const forest = view.players.find(({ id }) => id === ownId)?.forest ?? [];
    const open = seeker ? optionsOf(seeker).filter(({ as, blocked }) => !blocked && (seekerAs === null || as === seekerAs)) : [];
    return new Map(spotsOf(forest).flatMap((place, index) => (open.some(({ treeIds }) => treeIds?.includes(forest[index].id)) ? [[place, forest[index].id] as const] : [])));
  }, [optionsOf, seeker, seekerAs, ownId, view]);
  /** The trees that have no place for it. They can be pointed at, and say so. A card that becomes a tree looks for open ground instead. */
  const full = useMemo(() => {
    const forest = view.players.find(({ id }) => id === ownId)?.forest ?? [];
    const joins = seeker !== null && getCard(seeker).kind === "split" && seekerAs !== "sapling";
    return joins ? spotsOf(forest).filter((place) => !welcoming.has(place)) : [];
  }, [seeker, seekerAs, ownId, view, welcoming]);
  const marks = useMemo(() => (plantable || welcoming.size > 0 ? [...(plantable ?? []), ...welcoming.keys()] : null), [plantable, welcoming]);
  const chosenTree = draft?.treeId ? ([...welcoming].find(([, treeId]) => treeId === draft.treeId)?.[0] ?? null) : null;
  const spot = planting ? planting.spot : (chosenTree ?? draft?.spot ?? null);
  useEffect(() => world.current?.markSpots(marks, spot, full), [full, marks, spot, world]);
  useEffect(() => () => clearSpots(world), [world]);
  useEffect(() => world.current?.pick(toTake ? [toTake] : []), [toTake, world]);
  useEffect(() => world.current?.lookDown(showingCards), [showingCards, world]);

  /** Whoever takes a card in their hand needs to see the whole forest again. */
  const plays = draft !== null || dragged !== null;
  useEffect(() => {
    if (followed && plays) {
      world.current?.letGo();
    }
  }, [followed, plays, world]);
  useEffect(() => {
    if (!followed) {
      return;
    }
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && world.current?.letGo();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [followed, world]);

  // Somebody with several games open sees from the tab where they are needed.
  useEffect(() => {
    const title = document.title;
    document.title = myTurn ? "Your turn in Forest Shuffle 3D" : title;
    return () => {
      document.title = title;
    };
  }, [myTurn]);

  // After the last card the camera goes home, unless the player already went elsewhere.
  useEffect(() => {
    if (drawingSince !== null && view.version > drawingSince && !drewOne) {
      setDrawingSince(null);
      if (inMiddle) {
        onVisit(ownId);
      }
    }
  }, [drawingSince, drewOne, inMiddle, onVisit, ownId, view.version]);

  /** Pressing the same card again puts it back. */
  function choose(card: "deck" | string) {
    if (canDraw && (!toLearn || card === toLearn.take)) {
      setPicked(card === toTake ? null : { turn: view.turn, from: card });
    }
  }
  async function takeCard(from: string) {
    setDrawingSince(view.version);
    if ((await send({ type: "draw", from: takesBoth ? [from, from] : [from] })) !== "done") {
      setDrawingSince(null);
    }
    setPicked(null);
  }
  const closeSettings = useRef(settings.onToggle);
  closeSettings.current = settings.onToggle;
  useEffect(() => {
    scene.current.onInspect = (face) => {
      setFollowed(face);
      if (face) {
        setShowingLog(false);
        closeSettings.current(false);
      }
    };
  }, [scene]);
  useEffect(() => {
    scene.current.onTake = choose;
    scene.current.onSpot = chooseSpot;
  });

  /** In a tutorial, the parts of a card that this step is about; anywhere, those that an effect allows. */
  function allowedParts(cardId: string): string[] | undefined {
    if (teaches && bill) {
      return toLearn?.play?.payment.includes(cardId) ? undefined : [];
    }
    return teaches || onlySome ? optionsOf(cardId).flatMap(({ as, blocked }) => (blocked ? [] : [as])) : undefined;
  }
  /** Whoever learns the game cannot take a card that the step is not about. */
  const isRefused = (cardId: string) => teaches && allowedParts(cardId)?.length === 0;

  function selectHandCard(cardId: string) {
    if (isRefused(cardId)) {
      return;
    }
    if (choosingCave) {
      setCaveCards(toggle(caveCards, cardId));
    } else if (bill) {
      pay(cardId);
    } else {
      lay({ cardId, turn: view.turn, option: null, near: null, treeId: null, spot: null, payment: [] });
    }
  }

  /** Lays a card in the middle of the screen. Where there is only one way to play its face, that one is chosen. */
  function lay(laid: Draft) {
    const faces = fitting(laid).filter(({ as }) => as !== "sapling");
    const only = getCard(laid.cardId).kind === "tree" ? optionsOf(laid.cardId)[0] : !teaches && laid.near && faces.length === 1 ? faces[0] : null;
    setDraft(only ? choosing(laid, only) : laid);
    onVisit(ownId);
  }

  /** Puts a card down as payment, or takes it back. */
  function pay(cardId: string) {
    if (draft && (owes || draft.payment.includes(cardId))) {
      setDraft({ ...draft, payment: toggle(draft.payment, cardId) });
    }
  }

  /** Pressing a tree or the open ground does the same as dropping the card there. */
  function chooseSpot(place: number) {
    if (!draft || full.includes(place)) {
      return;
    }
    const treeId = welcoming.get(place);
    if (!treeId) {
      setDraft({ ...draft, spot: place });
    } else if (draft.option) {
      setDraft({ ...draft, treeId });
    } else {
      lay({ ...draft, near: treeId, treeId, spot: null });
    }
  }

  function dragHandCard(cardId: string, at: DragPoint, phase: DragPhase) {
    const { x, y, home } = at;
    if (!pulled && isRefused(cardId)) {
      return;
    }
    if (pulled ? pulled.paying : bill) {
      setPulled(phase === "move" ? { cardId, x, y, spot: null, paying: true } : null);
      if (phase === "drop" && dragged && isOverPayment(x, y)) {
        pay(cardId);
      }
      return;
    }
    const over = home ? null : showingCards ? (treeAt(x, y, [...welcoming.keys(), ...full]) ?? (y < window.innerHeight - insets.bottom ? (plantable?.[0] ?? null) : null)) : (world.current?.spotAt(x, y) ?? null);
    if (phase === "move") {
      if (!pulled) {
        setDraft(null);
        onVisit(ownId);
      }
      setPulled({ cardId, x, y, spot: over, paying: false });
      return;
    }
    setPulled(null);
    if (phase === "drop" && dragged && over !== null && !full.includes(over)) {
      const treeId = welcoming.get(over) ?? null;
      lay({ cardId, turn: view.turn, option: null, near: treeId, treeId, spot: treeId ? null : over, payment: [] });
    }
  }

  /** What can be done with a card. One that was dropped on a tree belongs beside that tree, unless it is flipped. */
  function fitting({ cardId, near }: Pick<Draft, "cardId" | "near">): PlayOption[] {
    return optionsOf(cardId).filter(({ blocked, treeIds }) => !blocked && (treeIds === null || near === null || treeIds.includes(near)));
  }

  /** Turns the card over, and back to its face. */
  function flip(sapling: PlayOption) {
    if (draft) {
      if (draft.option?.as === "sapling") {
        lay({ ...draft, option: null, treeId: draft.near });
      } else {
        setDraft(choosing(draft, sapling));
      }
    }
  }

  function choosing(prepared: Draft, option: PlayOption): Draft {
    const others = view.hand.filter((cardId) => cardId !== prepared.cardId);
    const [only, another] = option.treeIds ?? [];
    return {
      ...prepared,
      option,
      treeId: option.treeIds?.find((treeId) => treeId === prepared.treeId) ?? (another ? null : (only ?? null)),
      // A place that was chosen once is kept, also while the card shows a half that needs none.
      spot: option.spots ? (option.spots.find((place) => place === prepared.spot) ?? nearestTo(prepared.near, option.spots)) : prepared.spot,
      payment: option.cost > 0 && !option.blocked && !teaches ? suggestPayment(others, option.cost, option.face?.symbol ?? null) : []
    };
  }

  /** Beside the tree on which the card was dropped, or the usual place. */
  function nearestTo(treeId: string | null, spots: number[]): number {
    const forest = view.players.find(({ id }) => id === ownId)?.forest ?? [];
    const index = forest.findIndex(({ id }) => id === treeId);
    if (index < 0) {
      return spots[0];
    }
    const [x, z] = placeOf(spotsOf(forest)[index]);
    const distance = (place: number) => Math.hypot(placeOf(place)[0] - x, placeOf(place)[1] - z);
    return spots.reduce((best, place) => (distance(place) < distance(best) ? place : best));
  }

  function chooseOption(option: PlayOption) {
    if (draft) {
      setDraft(choosing(draft, option));
      onVisit(ownId);
    }
  }

  async function confirmPlay() {
    if (!draft?.option) {
      return;
    }
    const answer = await send({ type: "play", cardId: draft.cardId, as: draft.option.as, treeId: draft.treeId ?? undefined, spot: draft.option.spots ? (draft.spot ?? undefined) : undefined, payment: draft.payment });
    // What was played is gone, and what the rules do not allow has to be chosen anew; after a lost connection the player can simply try again.
    if (answer !== "offline") {
      setDraft(null);
    }
  }

  function targetFor(treeId: string): Target | null {
    const option = visitedId === ownId ? draft?.option : null;
    if (!draft || !option || option.as === "tree" || option.as === "sapling" || !option.treeIds?.includes(treeId)) {
      return null;
    }
    return { side: option.as, selected: draft.treeId === treeId, onSelect: () => setDraft({ ...draft, treeId }) };
  }

  /** An effect such as the one of a Silver Fir allows only some kinds of cards. */
  const onlySome = canPlay && pending?.type === "play" && pending.reason === "free" && pending.tag !== null;

  function roleOf(cardId: string): HandRole {
    if (draft?.cardId === cardId) {
      return "playing";
    }
    return caveCards.includes(cardId) ? "cave" : null;
  }

  /** Above a tree, the halves of the card in the air that have a place there. */
  const heldOver = planting && planting.spot !== null && (welcoming.has(planting.spot) || full.includes(planting.spot)) ? { treeId: welcoming.get(planting.spot) } : null;
  const playable = planting && heldOver ? optionsOf(planting.cardId).flatMap(({ as, blocked, treeIds }) => (!blocked && heldOver.treeId && treeIds?.includes(heldOver.treeId) ? [as] : [])) : undefined;

  const seat = view.players.findIndex(({ id }) => id === cardsOf);
  const visited = view.players[seat] ?? view.players[0];
  const hint = teaches || watching || draft || starting ? null : promptFor(view, myTurn, inMiddle && canDraw ? { toTake, toDraw, takesBoth } : null);
  const ready = draft !== null && isReady(draft);
  /** The card moves out of the way while one of several trees has to be pressed. */
  const seeksTree = Boolean(draft?.option?.treeIds) && draft?.treeId === null;
  const ways = draft ? optionsOf(draft.cardId) : [];
  const sapling = ways.find(({ as }) => as === "sapling");
  const own = view.players.find(({ id }) => id === ownId);
  const deer = draft && draft.option?.face?.species === "roe-deer" ? draft.option.face.symbol : null;
  /** The symbols for which the card in the middle would score, also while its half is not chosen yet. */
  const wanted = (draft?.option ? [draft.option] : ways).flatMap(({ face }) => (face?.species === "roe-deer" ? [face.symbol] : []));
  const symbols = deer && own ? countSymbol(own.forest, deer) + 1 : 0;
  const phase: Phase = draft ? (ready ? "ready" : bill ? "pay" : !draft.option ? "half" : "start") : inMiddle ? (toTake ? "picked" : "middle") : "start";
  const oneFits = !teaches && !draft && !drewOne && canDraw && view.hand.length === HAND_LIMIT - 1;
  /** Where it would not lie above something more important. */
  const showsReading = readingHint !== null && !hidesHand && !draft && !dragged && !starting && !watching;
  const clock = finished || deadline === null ? null : <TurnClock className={styles.clock} deadline={deadline} />;

  return (
    <Gliding onLeave={(cardId, from) => world.current?.leave(cardId, from)} still={still}>
    <main className={styles.table} data-reading={reading} data-ending={watching?.type === "winter" && watching.stage === 3} data-suspense={suspense} data-watching={watching !== null} style={{ "--cover-top": insets.top > 0 ? `${insets.top}px` : undefined, "--cover-bottom": insets.bottom > 0 ? `${insets.bottom}px` : undefined } as React.CSSProperties}>
      <h1 className={styles.unseen}>{finished ? "Final boards" : "Forest Shuffle 3D"}</h1>
      <Fading>
        {!showingCards ? null : cardsOf === MIDDLE ? (
          <Clearing alone canDraw={canDraw} chosen={toTake} grounded={hasPicture} only={toLearn?.take} onRead={readCard} onTake={choose} view={view} />
        ) : (
          <CardsView
            arriving={watching?.type === "plant" ? watching : null}
            grounded={hasPicture}
            onInspect={setInspected}
            own={visited.id === ownId}
            player={visited}
            plots={marks && visited.id === ownId ? { spots: plantable ?? [], trees: [...welcoming.keys()], chosen: spot, onSelect: chooseSpot } : null}
            seat={Math.max(0, seat)}
            target={targetFor}
            winter={finished ? 0 : view.winterCards}
          />
        )}
      </Fading>
      {!showingCards && inMiddle ? <Clearing alone={false} canDraw={canDraw} chosen={toTake} grounded only={toLearn?.take} onRead={readCard} onTake={choose} view={view} /> : null}

      <TopBar
        settings={<SettingsButton onClick={() => { settings.onToggle(!settings.open); setShowingLog(false); }} open={settings.open} />}
        logOpen={showingLog}
        onLog={() => { setShowingLog(!showingLog); settings.onToggle(false); }}
        lit={visitedId === ownId ? wanted : []} onVisit={onVisit} ref={top} turnId={turnId} view={view} visitedId={visitedId} />
      {showingLog ? <LogPanel onClose={() => setShowingLog(false)} onInspect={setInspected} view={view} /> : null}

      <div aria-live="polite" className={styles.live}>
        {watching && watching.type !== "winter" ? <Slide as="p" className={styles.caption} key={watching.id} way="top">{describe(watching, view)}</Slide> : null}
      </div>
      {deadline !== null && !watching && (myTurn || swapping) ? <TimeWarning deadline={deadline} key={view.turn} /> : null}

      {reading ? <FollowedCard face={followed} key={followed.image} onClose={() => world.current?.letGo()} /> : null}

      {watching && showingCards ? <ShownCards event={watching} /> : null}

      {draft && !watching ? (
        <PlayStage
          aside={seeksTree ? "tree" : !showingCards && draft.option === null && draft.near === null && welcoming.size > 0 ? "half" : null}
          busy={busy}
          cardId={draft.cardId}
          chosen={draft.option}
          fitting={fitting(draft)}
          movable={seeksTree || (!showingCards && (draft.option?.spots?.length ?? 0) > 1)}
          onChoose={chooseOption}
          onRead={readCard}
          onTakeBack={pay}
          options={ways}
          over={Boolean(dragged?.paying && isOverPayment(dragged.x, dragged.y))}
          payment={draft.payment}
          worth={deer ? { points: ROE_DEER_POINTS * symbols, reason: `${symbols} ${getSpecies(deer).name} symbol${symbols === 1 ? "" : "s"} with this card, ${ROE_DEER_POINTS} points each` } : null}
        />
      ) : null}

      <div className={styles.bottom} ref={bottom}>
        <div className={styles.prompts}>
          {lesson && !finished ? <Coach move={lesson} phase={phase} watching={playing || watching !== null} /> : null}
          {error ? <Slide as="p" className={`problem ${styles.prompt}`} key={error} role="alert">{error}</Slide> : null}
          {settings.struggling && !offered && hasPicture && !prefersCards ? (
            <Slide as="div" className={styles.offer} role="status">
              <p>The 3D picture is slow on this device. Cards view is lighter.</p>
              <button className={`button ${styles.small}`} data-main="" onClick={() => { setOffered(true); setWantsCards(true); settings.onLighten(); }} type="button">Use cards view</button>
              <button className={`button ${styles.small}`} data-plain="" onClick={() => setOffered(true)} type="button">Stay in 3D</button>
            </Slide>
          ) : null}
          {swapping && !watching ? (
            <Slide as="section" aria-label="Your first cards" className={styles.swap}>
              <h2 className="display">No tree in your hand</h2>
              <p>Swap all 6 cards once. The old ones leave the game.</p>
              <div>
                <button className="button" data-main="" disabled={busy} onClick={() => void send({ type: "redraw" })} type="button">Draw 6 new cards</button>
                <button className="button" disabled={busy} onClick={() => void send({ type: "keep" })} type="button">Keep hand</button>
              </div>
            </Slide>
          ) : null}
          <div aria-live="polite" className={styles.live} hidden={!hint && !oneFits && !showsReading}>
            {hint || oneFits || showsReading ? (
              <Slide as="p" className={styles.prompt}>
                {hint}
                {oneFits ? <span data-warning="">You hold {HAND_LIMIT - 1} of {HAND_LIMIT} cards, so you can draw only 1</span> : null}
                {showsReading ? <span>{readingHint}</span> : null}
              </Slide>
            ) : null}
          </div>
        </div>
        <div className={styles.moves}>
          {finished ? <Slide as="button" className={`button ${styles.small}`} data-main="" onClick={onResults} type="button">Back to results</Slide> : null}
          {draft ? (
            <>
              <Slide as="button" className={`button ${styles.small}`} onClick={() => setDraft(null)} type="button">Cancel</Slide>
              {sapling ? <Slide as="button" className={`button ${styles.small}`} disabled={busy} onClick={() => flip(sapling)} type="button">{draft.option?.as === "sapling" ? "Flip back" : "Flip to sapling"}</Slide> : null}
              <Slide as="button" className={`button ${styles.small}`} data-main="" disabled={!ready || busy} onClick={() => void confirmPlay()} type="button">{draft.option?.as === "sapling" ? "Plant sapling" : missesBonus(draft) && ready ? "Play without bonus" : "Play card"}</Slide>
            </>
          ) : null}
          {!draft && inMiddle ? <Slide as="button" className={`button ${styles.small}`} onClick={() => { setPicked(null); onVisit(ownId); }} type="button">Back</Slide> : null}
          {!draft && inMiddle && toTake && toTake !== "deck" ? <Slide as="button" className={`button ${styles.small}`} onClick={() => readCard(toTake)} type="button">Card details</Slide> : null}
          {!draft && inMiddle && drawsNow ? <Slide as="button" className={`button ${styles.small}`} data-main="" disabled={!canDraw || !toTake} onClick={() => toTake && void takeCard(toTake)} type="button">{takesBoth ? "Take 2 cards" : "Take card"}</Slide> : null}
          {!draft && !inMiddle && drawsNow ? (
            <Slide as="button" className={`button ${styles.small}`} data-main="" disabled={busy} onClick={() => onVisit(MIDDLE)} type="button">{drewOne ? "Draw second card" : toDraw === 1 ? "Draw 1 card" : "Draw cards"}</Slide>
          ) : null}
          {!draft && pending?.type === "play" ? (
            <Slide as="button" className={`button ${styles.small}`} disabled={busy} onClick={() => void send({ type: "done" })} type="button">{pending.many ? "Done playing cards" : "Skip"}</Slide>
          ) : null}
          {choosingCave ? (
            <Slide as="button" className={`button ${styles.small}`} data-main="" disabled={busy} onClick={() => void send({ type: "raccoon", cardIds: caveCards })} type="button">
              {caveCards.length === 0 ? "Keep all cards" : `Put ${caveCards.length} in the cave`}
            </Slide>
          ) : null}
          {finished ? null : (
            <p className={styles.turn}>{swapping ? "Choose your cards" : !starting && holderId === view.viewerId ? "Your turn" : `Waiting for ${starting ? view.choosing.map((id) => playerName(view, id)).join(", ") : playerName(view, holderId)}`} {clock}{view.extraTurns > 0 ? <span>Another turn follows</span> : null}</p>
          )}
        </div>
        {finished ? null : <Hand allowed={onlySome || (teaches && canPlay && !watching) ? allowedParts : undefined} cards={view.hand} hidden={hidesHand} enabled={!watching && (canPlay || choosingCave) && (!bill || owes)} laidOut={draft && !watching ? [draft.cardId, ...draft.payment] : []} loose={canPlay && !watching && (!draft?.option || owes)} onDrag={dragHandCard} onSelect={selectHandCard} onRead={readCard} pulledId={dragged?.cardId} roleOf={roleOf} />}
        <div className={styles.views}>
          {finished || myTurn || starting ? null : <Slide as="button" className={`button ${styles.small}`} onClick={() => setPeeks(!peeks)} type="button">{peeks ? "Hide hand" : "Show hand"}</Slide>}
          {hasPicture ? <button className={`button ${styles.small}`} onClick={() => { onLeave?.(); setWantsCards(offersCards); }} type="button">{offersCards ? "Cards view" : "3D view"}</button> : null}
        </div>
      </div>

      {dragged ? <div className={styles.dragged} data-card={dragged.cardId} data-carried="" data-over={dragged.paying ? isOverPayment(dragged.x, dragged.y) : dragged.spot !== null && playable?.length !== 0} data-refused={playable?.length === 0} style={{ left: dragged.x, top: dragged.y }}><CardArt cardId={dragged.cardId} playable={playable} /></div> : null}

      <CardDetails faces={inspected} onClose={() => setInspected([])} />
    </main>
    </Gliding>
  );
}

/** A card that is dropped this near to a tree is meant for it. */
const NEAR_TREE_PX = 6;

const happensInMiddle = (event: EventView) => event.type === "draw" || event.type === "reveal" || event.type === "clear" || event.type === "deal" || event.type === "redraw" || (event.type === "cave" && event.from === "clearing");

/** The spot of the tree at this point of the cards view, if it is one of these. */
function treeAt(x: number, y: number, spots: number[]): number | null {
  const tree = [...document.querySelectorAll<HTMLElement>("[data-tree]")].find((element) => {
    if (!spots.includes(Number(element.dataset.spot))) {
      return false;
    }
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return x >= left - NEAR_TREE_PX && x <= right + NEAR_TREE_PX && y >= top - NEAR_TREE_PX && y <= bottom + NEAR_TREE_PX;
  });
  return tree ? Number(tree.dataset.spot) : null;
}

function toggle(cards: string[], cardId: string): string[] {
  return cards.includes(cardId) ? cards.filter((id) => id !== cardId) : [...cards, cardId];
}

function playerName(view: GameView, playerId: string): string {
  return view.players.find(({ id }) => id === playerId)?.name ?? "Someone";
}

/** What the player should do now, where the buttons do not already say it. */
function promptFor(view: GameView, myTurn: boolean, drawing: { toTake: string | null; toDraw: number; takesBoth: boolean } | null): string | null {
  if (!myTurn) {
    return null;
  }
  if (drawing?.toTake) {
    return `${drawing.takesBoth ? "Top 2 cards of the deck" : drawing.toTake === "deck" ? "Top card of the deck" : cardName(drawing.toTake)} chosen`;
  }
  switch (view.pending?.type) {
    case "draw-second":
      return "Pick your second card from the deck or the clearing";
    case "raccoon":
      return "Raccoon: choose any cards from your hand for the cave, then draw as many";
    case "play":
      if (view.pending.reason === "mole") {
        return "Mole: play any number of cards by paying their cost";
      }
      return `Play ${view.pending.many ? "any number of cards" : "a card"} for free: ${view.pending.tag ? tagNames[view.pending.tag] : "anything"}`;
    default:
      if (view.hand.length >= HAND_LIMIT) {
        return "Your hand is full, so play a card";
      }
      if (!drawing) {
        return null;
      }
      return `Pick ${drawing.toDraw === 1 ? "1" : "your first"} card from the deck or the clearing`;
  }
}
