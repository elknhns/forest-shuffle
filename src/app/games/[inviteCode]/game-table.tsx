"use client";

import { Modal } from "@mantine/core";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { getSpecies, type CardFace, type Tag } from "../../../game/engine/cards";
import type { EventView } from "../../../game/engine/events";
import { spotsOf } from "../../../game/engine/forest-spots";
import { playOptions, type PlayOption } from "../../../game/engine/options";
import { drawCount, HAND_LIMIT } from "../../../game/engine/state";
import { suggestPayment } from "../../../game/engine/suggest-payment";
import type { GameView } from "../../../game/engine/view";
import { CardArt, cardName } from "./card-art";
import { CardsView, type Target } from "./cards-view";
import { Clearing } from "./clearing";
import { MIDDLE } from "./forest-3d/middle";
import type { ForestWorld, Insets } from "./forest-3d/world";
import styles from "./game-table.module.css";
import { GraphicsButton } from "./graphics-panel";
import { Hand, type DragPhase, type DragPoint, type HandRole } from "./hand";
import { LogPanel } from "./log-panel";
import { describe } from "./moments";
import { isOverPayment, PaymentZone } from "./payment-zone";
import { missesBonus, nextDecision, PlayOptions } from "./play-panel";
import { ShownCards } from "./shown-cards";
import { TopBar } from "./top-bar";
import { TurnClock } from "./turn-clock";
import type { Game } from "./use-game";
import { useInsets } from "./use-insets";

type Draft = { cardId: string; turn: number; option: PlayOption | null; treeId: string | null; spot: number | null; payment: string[] };
/** A card on its way from the hand to the ground, or to the cards that pay. */
type Dragged = { cardId: string; x: number; y: number; spot: number | null; paying: boolean };

/** What the 3D world tells whoever plays in it. */
export type SceneHandlers = { onInspect?: (faces: CardFace[]) => void; onTake?: (card: "deck" | string) => void; onSpot?: (spot: number) => void };

type GameTableProps = {
  game: Game & { view: GameView };
  visitedId: string;
  onVisit: (id: string) => void;
  /** What everybody watches at the moment. Nobody can act meanwhile, but whatever was being prepared stays. */
  watching: EventView | null;
  /** False when there is no 3D picture; then the cards are all there is. */
  hasPicture: boolean;
  world: React.RefObject<ForestWorld | null>;
  scene: React.RefObject<SceneHandlers>;
  onCover: (insets: Insets) => void;
  /** From the final boards back to the results; there is no hand any more. */
  onResults: () => void;
  graphics: { open: boolean; onToggle: (open: boolean) => void; struggling: boolean };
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
export function mayDraw({ status, currentPlayerId, viewerId, pending, hand }: GameView): boolean {
  return status === "active" && currentPlayerId === viewerId && (pending === null || pending.type === "draw-second") && hand.length < HAND_LIMIT;
}

function clearSpots(world: React.RefObject<ForestWorld | null>) {
  world.current?.markSpots(null, null);
}

/** The game on top of the world: everything a player reads and presses. */
export function GameTable({ game, visitedId, onVisit, watching, hasPicture, world, scene, onCover, onResults, graphics }: GameTableProps) {
  const { view, deadline, error, sending, send } = game;
  const [chosen, setDraft] = useState<Draft | null>(null);
  const [chosenForCave, setCaveCards] = useState<string[]>([]);
  /** Null follows the draft: the cards open by themselves for a card that goes beside a tree. */
  const [wantsCards, setWantsCards] = useState<boolean | null>(null);
  const [pulled, setPulled] = useState<Dragged | null>(null);
  const [showingLog, setShowingLog] = useState(false);
  /** The lighter view is offered once, to whose device cannot keep up. */
  const [offered, setOffered] = useState(false);
  const [inspected, setInspected] = useState<CardFace[]>([]);
  /** Where the player wants to take cards from this turn, "deck" or a card of the clearing. The last one sends them all. */
  const [picked, setPicked] = useState<{ turn: number; from: string[] } | null>(null);
  /** The version in which the player drew. */
  const [drawingSince, setDrawingSince] = useState<number | null>(null);

  const top = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const insets = useInsets(top, bottom);
  useEffect(() => onCover(insets), [insets, onCover]);

  const ownId = view.viewerId ?? view.players[0].id;
  const finished = view.status === "finished";
  const myTurn = !finished && view.currentPlayerId === view.viewerId;
  const pending = myTurn ? view.pending : null;
  const busy = sending || watching !== null;
  const canDraw = mayDraw(view) && !busy;
  const canPlay = myTurn && (pending === null || pending.type === "play");
  const choosingCave = pending?.type === "raccoon";
  const drewOne = pending?.type === "draw-second";
  const inMiddle = visitedId === MIDDLE;
  const toDraw = drawCount({ held: view.hand.length, open: view.deckCount + view.clearing.length, drawing: drewOne });
  const picks = useMemo(() => (picked && inMiddle && mayDraw(view) && picked.turn === view.turn ? picked.from.filter((from) => from === "deck" || view.clearing.includes(from)) : []), [inMiddle, picked, view]);
  /** The cards view has no camera, so it opens the forest where something happens. */
  const cardsOf = !watching || watching.type === "winter" ? visitedId : happensInMiddle(watching) ? MIDDLE : watching.playerId;

  // What was being prepared stays, unless its turn is over or its card is gone.
  const draft = useMemo(() => {
    const holds = chosen && canPlay && chosen.turn === view.turn && view.hand.includes(chosen.cardId);
    return holds ? { ...chosen, payment: chosen.payment.filter((cardId) => view.hand.includes(cardId)) } : null;
  }, [canPlay, chosen, view]);
  const caveCards = choosingCave ? chosenForCave.filter((cardId) => view.hand.includes(cardId)) : [];
  const decision = draft && nextDecision(draft);
  /** The card can be paid as soon as it is clear where it goes. */
  const bill = !watching && draft?.option && draft.option.cost > 0 && (draft.option.treeIds === null || draft.treeId) ? draft.option : null;
  const owes = bill !== null && draft !== null && draft.payment.length < bill.cost;
  const besideTree = Boolean(draft?.option?.treeIds);
  const showingCards = !hasPicture || (wantsCards ?? besideTree);
  useEffect(() => {
    if (!besideTree) {
      setWantsCards((wanted) => (wanted === false ? null : wanted));
    }
  }, [besideTree]);
  const dragged = pulled && canPlay && !watching && view.hand.includes(pulled.cardId) ? pulled : null;
  useEffect(() => {
    // Time ran out or the card is gone: it must not float there again in the next turn.
    if (pulled && !dragged) {
      setPulled(null);
    }
  }, [dragged, pulled]);
  /** Only a card that is to be planted looks for a place in the forest. */
  const planting = dragged?.paying ? null : dragged;
  /** Where a tree may go right now: for the card in the air, or for the one being prepared. */
  const plantable = useMemo(() => {
    const cardId = planting?.cardId ?? (draft && (draft.option ? draft.option.spots : draft.spot !== null) ? draft.cardId : null);
    return cardId === null ? null : (playOptions(view, cardId).find(({ spots, blocked }) => spots && !blocked)?.spots ?? null);
  }, [planting?.cardId, draft, view]);
  /** The trees beside which the card in the air may be dropped, by the spot on which they stand. */
  const welcoming = useMemo(() => {
    const forest = view.players.find(({ id }) => id === ownId)?.forest ?? [];
    const open = planting ? playOptions(view, planting.cardId).filter(({ blocked }) => !blocked) : [];
    return new Map(spotsOf(forest).flatMap((place, index) => (open.some(({ treeIds }) => treeIds?.includes(forest[index].id)) ? [[place, forest[index].id] as const] : [])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planting?.cardId, ownId, view]);
  const marks = useMemo(() => (plantable || welcoming.size > 0 ? [...(plantable ?? []), ...welcoming.keys()] : null), [plantable, welcoming]);
  const spot = planting ? planting.spot : (draft?.spot ?? null);
  useEffect(() => world.current?.markSpots(marks, spot), [marks, spot, world]);
  useEffect(() => () => clearSpots(world), [world]);
  useEffect(() => world.current?.pick(picks), [picks, world]);
  useEffect(() => world.current?.lookDown(showingCards), [showingCards, world]);

  // Somebody with several games open sees from the tab where they are needed.
  useEffect(() => {
    const title = document.title;
    document.title = myTurn ? "Your turn in Forest Shuffle" : title;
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

  function take(card: "deck" | string) {
    if (!canDraw) {
      return;
    }
    // A card of the clearing can be put back by pressing it again; from the deck one may take two.
    const from = card !== "deck" && picks.includes(card) ? picks.filter((other) => other !== card) : [...picks, card];
    setPicked({ turn: view.turn, from });
    if (from.length >= toDraw) {
      void drawFrom(from);
    }
  }
  async function drawFrom(from: string[]) {
    setDrawingSince(view.version);
    if ((await send({ type: "draw", from })) !== "done") {
      setDrawingSince(null);
    }
    setPicked(null);
  }
  useEffect(() => {
    scene.current.onInspect = setInspected;
  }, [scene]);
  useEffect(() => {
    scene.current.onTake = take;
    scene.current.onSpot = chooseSpot;
  });

  function selectHandCard(cardId: string) {
    if (choosingCave) {
      setCaveCards(toggle(caveCards, cardId));
    } else if (bill) {
      pay(cardId);
    } else {
      setDraft(cardId === draft?.cardId ? null : { cardId, turn: view.turn, option: null, treeId: null, spot: null, payment: [] });
    }
  }

  /** Puts a card down as payment, or takes it back. */
  function pay(cardId: string) {
    if (draft && (owes || draft.payment.includes(cardId))) {
      setDraft({ ...draft, payment: toggle(draft.payment, cardId) });
    }
  }

  function chooseSpot(place: number) {
    if (draft) {
      setDraft({ ...draft, spot: place });
    }
  }

  function dragHandCard(cardId: string, at: DragPoint, phase: DragPhase) {
    const { x, y, home } = at;
    if (pulled ? pulled.paying : bill) {
      setPulled(phase === "move" ? { cardId, x, y, spot: null, paying: true } : null);
      if (phase === "drop" && dragged && isOverPayment(x, y)) {
        pay(cardId);
      }
      return;
    }
    const over = home ? null : showingCards ? plotAt(x, y) : (world.current?.spotAt(x, y) ?? null);
    if (phase === "move") {
      if (!pulled) {
        setDraft(null);
        onVisit(ownId);
      }
      setPulled({ cardId, x, y, spot: over, paying: false });
      return;
    }
    setPulled(null);
    if (phase === "drop" && dragged && over !== null) {
      const treeId = welcoming.get(over) ?? null;
      const dropped: Draft = { cardId, turn: view.turn, option: null, treeId, spot: treeId ? null : over, payment: [] };
      const ways = waysToPlay(dropped);
      setDraft(ways.length === 1 ? choosing(dropped, ways[0]) : dropped);
    }
  }

  /** A card that was dropped on a tree can only be played beside that tree, and one on open ground only as a tree. */
  function waysToPlay({ cardId, treeId, spot: place }: Draft): PlayOption[] {
    const options = playOptions(view, cardId);
    if (treeId) {
      return options.filter(({ blocked, treeIds }) => !blocked && treeIds?.includes(treeId));
    }
    return place === null ? options : options.filter(({ spots }) => spots !== null);
  }

  function choosing(prepared: Draft, option: PlayOption): Draft {
    const others = view.hand.filter((cardId) => cardId !== prepared.cardId);
    const [only, another] = option.treeIds ?? [];
    return {
      ...prepared,
      option,
      treeId: option.treeIds?.find((treeId) => treeId === prepared.treeId) ?? (another ? null : (only ?? null)),
      spot: option.spots ? (option.spots.find((place) => place === prepared.spot) ?? option.spots[0]) : null,
      payment: option.cost > 0 ? suggestPayment(others, option.cost, option.face?.symbol ?? null) : []
    };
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
    const answer = await send({ type: "play", cardId: draft.cardId, as: draft.option.as, treeId: draft.treeId ?? undefined, spot: draft.spot ?? undefined, payment: draft.payment });
    // What the rules do not allow has to be chosen anew; after a lost connection the player can simply try again.
    if (answer === "refused") {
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

  function roleOf(cardId: string): HandRole {
    if (draft?.cardId === cardId) {
      return "playing";
    }
    return caveCards.includes(cardId) ? "cave" : null;
  }

  const seat = view.players.findIndex(({ id }) => id === cardsOf);
  const visited = view.players[seat] ?? view.players[0];
  const hint = watching || (bill && !(decision?.ready && draft?.option?.spots && draft.option.spots.length > 1)) ? null : decision?.text ?? promptFor(view, myTurn, inMiddle && canDraw ? { picks, toDraw } : null);
  const oneFits = !draft && !drewOne && canDraw && view.hand.length === HAND_LIMIT - 1;
  const clock = finished || deadline === null ? null : <TurnClock className={styles.clock} deadline={deadline} />;

  return (
    <main className={styles.table} data-ending={watching?.type === "winter" && watching.stage === 3}>
      <h1 className={styles.unseen}>{finished ? "Final boards" : "Forest Shuffle"}</h1>
      {showingCards && cardsOf !== MIDDLE ? <CardsView winter={finished ? 0 : view.winterCards} arriving={watching?.type === "plant" ? watching : null} onInspect={setInspected} own={visited.id === ownId} player={visited} seat={Math.max(0, seat)} plots={marks && visited.id === ownId ? { spots: plantable ?? [], trees: [...welcoming.keys()], chosen: spot, onSelect: chooseSpot } : null} target={targetFor} /> : null}
      {(showingCards ? cardsOf === MIDDLE : inMiddle) ? <Clearing alone={showingCards} canDraw={canDraw} onTake={take} picks={picks} view={view} /> : null}

      <TopBar
        graphics={hasPicture ? <GraphicsButton onClick={() => { graphics.onToggle(!graphics.open); setShowingLog(false); }} open={graphics.open} /> : null}
        logOpen={showingLog}
        onLog={() => { setShowingLog(!showingLog); graphics.onToggle(false); }}
        onVisit={onVisit} ref={top} view={view} visitedId={visitedId} />
      {showingLog ? <LogPanel onClose={() => setShowingLog(false)} view={view} /> : null}

      <p aria-live="polite" className={styles.caption} hidden={!watching || watching.type === "winter"}>{watching && watching.type !== "winter" ? describe(watching, view) : null}</p>

      {watching && showingCards ? <ShownCards event={watching} /> : null}

      {bill && draft ? <PaymentZone cardId={draft.cardId} onTakeBack={pay} option={bill} over={Boolean(dragged?.paying && isOverPayment(dragged.x, dragged.y))} payment={draft.payment} /> : null}

      <div className={styles.bottom} ref={bottom}>
        <div className={styles.prompts}>
          {error ? <p className={`problem ${styles.prompt}`} role="alert">{error}</p> : null}
          {graphics.struggling && !offered && hasPicture && !showingCards ? (
            <div className={styles.offer} role="status">
              <p>The 3D picture is slow on this device. Cards view is lighter.</p>
              <button className={`button ${styles.small}`} data-main="" onClick={() => { setOffered(true); setWantsCards(true); }} type="button">Use cards view</button>
              <button className={`button ${styles.small}`} data-plain="" onClick={() => setOffered(true)} type="button">Stay in 3D</button>
            </div>
          ) : null}
          {draft && !draft.option ? <PlayOptions onChoose={chooseOption} options={waysToPlay(draft)} /> : null}
          <p aria-live="polite" className={styles.prompt} hidden={!hint && !oneFits}>
            {hint}
            {oneFits ? <span data-warning="">You hold {HAND_LIMIT - 1} of {HAND_LIMIT} cards, so you can draw only 1</span> : null}
            {!draft && inMiddle && canDraw && toDraw === 2 && picks.length === 0 ? <span>Press the deck twice to take both from it</span> : null}
          </p>
        </div>
        <div className={styles.moves}>
          {finished ? <button className={`button ${styles.small}`} data-main="" onClick={onResults} type="button">Back to results</button> : null}
          {draft ? (
            <>
              <button className={`button ${styles.small}`} onClick={() => setDraft(null)} type="button">Cancel</button>
              {draft.option ? <button className={`button ${styles.small}`} data-main="" disabled={!decision?.ready || busy} onClick={() => void confirmPlay()} type="button">{draft.option.as === "sapling" ? "Plant sapling" : missesBonus(draft) && decision?.ready ? "Play without bonus" : "Play card"}</button> : null}
            </>
          ) : null}
          {!draft && picks.length > 0 && canDraw ? <button className={`button ${styles.small}`} onClick={() => setPicked(null)} type="button">Choose again</button> : null}
          {!draft && inMiddle && !drewOne && picks.length === 0 ? <button className={`button ${styles.small}`} onClick={() => onVisit(ownId)} type="button">Back</button> : null}
          {!draft && !inMiddle && mayDraw(view) ? (
            <button className={`button ${styles.small}`} data-main="" disabled={busy} onClick={() => onVisit(MIDDLE)} type="button">{drewOne ? "Draw second card" : toDraw === 1 ? "Draw 1 card" : "Draw cards"}</button>
          ) : null}
          {!draft && pending?.type === "play" ? (
            <button className={`button ${styles.small}`} disabled={busy} onClick={() => void send({ type: "done" })} type="button">{pending.many ? "Done playing cards" : "Skip"}</button>
          ) : null}
          {choosingCave ? (
            <button className={`button ${styles.small}`} data-main="" disabled={busy} onClick={() => void send({ type: "raccoon", cardIds: caveCards })} type="button">
              {caveCards.length === 0 ? "Keep all cards" : `Put ${caveCards.length} in the cave`}
            </button>
          ) : null}
          {finished ? null : (
            <p className={styles.turn}>{myTurn ? "Your turn" : `Waiting for ${playerName(view, view.currentPlayerId)}`} {clock}{view.extraTurns > 0 ? <span>Another turn follows</span> : null}</p>
          )}
        </div>
        {finished ? null : <Hand cards={view.hand} enabled={!watching && (canPlay || choosingCave) && (!bill || owes)} laidOut={bill && draft ? [draft.cardId, ...draft.payment] : []} loose={canPlay && !watching && (!draft?.option || owes)} onDrag={dragHandCard} onSelect={selectHandCard} pulledId={dragged?.cardId} roleOf={roleOf} />}
        <div className={styles.views}>
          {hasPicture ? <button className={`button ${styles.small}`} onClick={() => setWantsCards(!showingCards)} type="button">{showingCards ? "3D view" : "Cards view"}</button> : null}
        </div>
      </div>

      {dragged ? <div className={styles.dragged} data-over={dragged.paying ? isOverPayment(dragged.x, dragged.y) : dragged.spot !== null} style={{ left: dragged.x, top: dragged.y }}><CardArt cardId={dragged.cardId} /></div> : null}

      <Modal centered onClose={() => setInspected([])} opened={inspected.length > 0} title="Card details">
        {inspected.map((face) => (
          <div className={styles.inspect} key={face.image}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" src={face.image} />
            <div>
              <strong>{getSpecies(face.species).name}</strong>
              <p>{getSpecies(face.species).text}</p>
            </div>
          </div>
        ))}
      </Modal>
    </main>
  );
}

const happensInMiddle = (event: EventView) => event.type === "draw" || event.type === "reveal" || event.type === "clear" || (event.type === "cave" && event.from === "clearing");

/** The free place under or near this point of the cards view. */
function plotAt(x: number, y: number): number | null {
  const plots = [...document.querySelectorAll<HTMLElement>("[data-spot]")].map((plot) => {
    const { left, top, width, height } = plot.getBoundingClientRect();
    return { spot: Number(plot.dataset.spot), away: Math.hypot(left + width / 2 - x, top + height / 2 - y), reach: height };
  });
  const [nearest] = plots.sort((a, b) => a.away - b.away);
  return nearest && nearest.away < nearest.reach ? nearest.spot : null;
}

function toggle(cards: string[], cardId: string): string[] {
  return cards.includes(cardId) ? cards.filter((id) => id !== cardId) : [...cards, cardId];
}

function playerName(view: GameView, playerId: string): string {
  return view.players.find(({ id }) => id === playerId)?.name ?? "Someone";
}

/** What the player should do now, where the buttons do not already say it. */
function promptFor(view: GameView, myTurn: boolean, drawing: { picks: string[]; toDraw: number } | null): string | null {
  if (!myTurn) {
    return null;
  }
  switch (view.pending?.type) {
    case "draw-second":
      return "Pick 1 more card from the deck or the clearing";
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
      if (drawing.picks.length > 0) {
        return `${drawing.picks.map((from) => (from === "deck" ? "1 card from the deck" : cardName(from))).join(" and ")} chosen. Pick ${drawing.toDraw - drawing.picks.length} more.`;
      }
      return `Pick ${drawing.toDraw} card${drawing.toDraw === 1 ? "" : "s"} from the deck or the clearing`;
  }
}
