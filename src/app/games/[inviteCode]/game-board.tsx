"use client";

import { Modal } from "@mantine/core";
import dynamic from "next/dynamic";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";

import { getSpecies, type CardFace, type Tag } from "../../../game/engine/cards";
import { playOptions, type PlayOption } from "../../../game/engine/options";
import { HAND_LIMIT } from "../../../game/engine/state";
import { suggestPayment } from "../../../game/engine/suggest-payment";
import type { GameView, PlayerView } from "../../../game/engine/view";
import { SubmitButton } from "../../components/submit-button";
import { createRoom } from "../actions";
import { biomeOf } from "./forest-3d/biomes";
import { CardArt, cardName, ForestTree } from "./card-art";
import styles from "./game-board.module.css";
import { bonusNote, nextDecision, PlayOptions } from "./play-panel";
import { TurnClock } from "./turn-clock";
import { useGame } from "./use-game";

const ForestScene = dynamic(() => import("./forest-3d/forest-scene"), {
  ssr: false,
  loading: () => <p className={styles.loading}>Growing the forest…</p>
});

type Draft = { cardId: string; option: PlayOption | null; treeId: string | null; payment: string[] };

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

export function GameBoard({ inviteCode, initialView }: { inviteCode: string; initialView: GameView }) {
  const { view, deadline, error, sending, send } = useGame(inviteCode, initialView);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [caveCards, setCaveCards] = useState<string[]>([]);
  const [shownPlayerId, setShownPlayerId] = useState(view.viewerId ?? view.players[0].id);
  const [showing3d, setShowing3d] = useState(false);
  const [showingScores, setShowingScores] = useState(false);
  const [inspected, setInspected] = useState<CardFace[]>([]);

  // Any move may invalidate what was being prepared.
  useEffect(() => {
    setDraft(null);
    setCaveCards([]);
  }, [view.version]);

  // The forest scrolls on its own, so bring the first open spot into view.
  const forestRef = useRef<HTMLDivElement>(null);
  const chosenHalf = draft?.option?.as;
  useEffect(() => {
    if (chosenHalf) {
      forestRef.current?.querySelector("[data-target]")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [chosenHalf]);

  const finished = view.status === "finished";
  const myTurn = !finished && view.currentPlayerId === view.viewerId;
  const pending = myTurn ? view.pending : null;
  const canDraw = myTurn && !sending && (pending === null || pending.type === "draw-second") && view.hand.length < HAND_LIMIT;
  const canPlay = myTurn && !sending && (pending === null || pending.type === "play");
  const choosingCave = pending?.type === "raccoon";

  // Somebody with several games open sees from the tab where they are needed.
  useEffect(() => {
    const title = document.title;
    document.title = myTurn ? "Your turn in Forest Shuffle" : title;
    return () => {
      document.title = title;
    };
  }, [myTurn]);

  const shownPlayer = view.players.find(({ id }) => id === shownPlayerId) ?? view.players[0];
  const showingOwnForest = shownPlayer.id === view.viewerId;

  function selectHandCard(cardId: string) {
    if (choosingCave) {
      setCaveCards((cards) => toggle(cards, cardId));
    } else if (!canPlay) {
      return;
    } else if (draft?.option && draft.option.cost > 0 && cardId !== draft.cardId) {
      setDraft({ ...draft, payment: toggle(draft.payment, cardId) });
    } else {
      setDraft(cardId === draft?.cardId ? null : { cardId, option: null, treeId: null, payment: [] });
    }
  }

  function chooseOption(option: PlayOption) {
    if (!draft) {
      return;
    }
    const others = view.hand.filter((cardId) => cardId !== draft.cardId);
    setDraft({
      cardId: draft.cardId,
      option,
      treeId: option.treeIds?.length === 1 ? option.treeIds[0] : null,
      payment: option.cost > 0 ? suggestPayment(others, option.cost, option.face?.symbol ?? null) : []
    });
    setShownPlayerId(view.viewerId ?? shownPlayerId);
  }

  function confirmPlay() {
    if (draft?.option) {
      void send({
        type: "play",
        cardId: draft.cardId,
        as: draft.option.as,
        treeId: draft.treeId ?? undefined,
        payment: draft.payment
      });
    }
  }

  function targetFor(treeId: string) {
    const option = showingOwnForest ? draft?.option : null;
    if (!draft || !option || option.as === "tree" || option.as === "sapling" || !option.treeIds?.includes(treeId)) {
      return null;
    }
    return { side: option.as, selected: draft.treeId === treeId, onSelect: () => setDraft({ ...draft, treeId }) };
  }

  const playing = canPlay ? draft : null;
  const decision = playing && nextDecision(playing);
  const bonus = playing && bonusNote(playing);
  const clock = finished || deadline === null ? null : <TurnClock className={styles.clock} deadline={deadline} />;

  return (
    <main className={styles.board} data-playing={playing !== null}>
      <header className={styles.top}>
        <Link className="brand" href="/games">Forest Shuffle</Link>
        <PlayerTabs clock={myTurn ? null : clock} onSelect={setShownPlayerId} shownPlayerId={shownPlayer.id} view={view} />
        <button className="button" onClick={() => setShowingScores(true)} type="button">Scores and log</button>
      </header>

      <section aria-label="Forests" className={styles.land}>
        <div className={styles.forest} ref={forestRef}>
          {shownPlayer.forest.length === 0 ? (
            <p className={styles.empty}>{showingOwnForest ? "Your land is still bare. Play a tree, or plant any card face down as a sapling." : `${shownPlayer.name} has not planted anything yet.`}</p>
          ) : null}
          {shownPlayer.forest.map((tree) => (
            <ForestTree key={tree.id} onInspect={setInspected} target={targetFor(tree.id)} tree={tree} />
          ))}
        </div>
        <button className={`button ${styles.enter}`} onClick={() => setShowing3d(true)} type="button">View in 3D</button>
      </section>

      <aside className={styles.side}>
        {playing ? (
          <PlayOptions chosen={playing.option} onChoose={chooseOption} options={playOptions(view, playing.cardId)} />
        ) : (
          <>
            <div aria-label="Clearing" className={styles.clearing} role="region">
              <button aria-label={`Draw from deck, ${view.deckCount} cards left, winter ${view.winterCards} of 3`} className={styles.deck} data-ready={canDraw} disabled={!canDraw} onClick={() => void send({ type: "draw", source: "deck" })} type="button">
                <strong>{canDraw ? "Draw from deck" : "Deck"}</strong>
                <span>{view.deckCount} cards</span>
                <span>Winter {view.winterCards} of 3</span>
              </button>
              {view.clearing.map((cardId) => (
                <button
                  aria-label={`Take ${cardName(cardId)}`}
                  className={styles.card}
                  disabled={!canDraw}
                  key={cardId}
                  onClick={() => void send({ type: "draw", source: "clearing", cardId })}
                  title={cardName(cardId)}
                  type="button"
                >
                  <CardArt cardId={cardId} />
                </button>
              ))}
              {view.clearing.length === 0 ? <p className={styles.empty}>The clearing is empty.</p> : null}
            </div>
            <div className={styles.recent}>
              <h2>What happened</h2>
              <GameLog limit={7} view={view} />
            </div>
          </>
        )}
      </aside>

      <section aria-label="Your hand" className={styles.hand}>
        <div className={styles.bar} data-active={myTurn}>
          <p aria-live="polite" className={styles.status}>{decision ? decision.text : statusMessage(view, myTurn)}</p>
          {myTurn ? clock : null}
          {bonus ? <span className={styles.bonus} data-earned={bonus.earned}>{bonus.text}</span> : null}
          {view.extraTurns > 0 ? <span className={styles.bonus} data-earned>Another turn follows</span> : null}
          {error ? <p className="problem" role="alert">{error}</p> : null}
          <div className={styles.moves}>
            {playing ? (
              <>
                <button className="button" data-plain="" onClick={() => setDraft(null)} type="button">Cancel</button>
                <button className="button" data-main="" disabled={!decision?.ready || sending} onClick={confirmPlay} type="button">Play card</button>
              </>
            ) : null}
            {!playing && pending?.type === "play" ? (
              <button className="button" disabled={sending} onClick={() => void send({ type: "done" })} type="button">{pending.many ? "Done playing cards" : "Skip"}</button>
            ) : null}
            {choosingCave ? (
              <button className="button" data-main="" disabled={sending} onClick={() => void send({ type: "raccoon", cardIds: caveCards })} type="button">
                {caveCards.length === 0 ? "Keep all cards" : `Put ${caveCards.length} in the cave`}
              </button>
            ) : null}
            {finished ? <form action={createRoom}><SubmitButton main pending="Creating the room…">Create a new room</SubmitButton></form> : null}
          </div>
        </div>
        {finished ? <Results players={view.players} /> : (
          <div className={styles.row}>
            {view.hand.map((cardId) => {
              const role = handRole(cardId, draft, caveCards);
              return (
                <button
                  aria-label={`${cardName(cardId)}${role ? `, ${role}` : ""}`}
                  aria-pressed={role !== null}
                  className={styles.card}
                  data-role={role}
                  disabled={!canPlay && !choosingCave}
                  key={cardId}
                  onClick={() => selectHandCard(cardId)}
                  title={cardName(cardId)}
                  type="button"
                >
                  <CardArt cardId={cardId} />
                  {role ? <span className={styles.role}>{role}</span> : null}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        classNames={{ body: styles.sceneBody, content: styles.sceneContent }}
        closeOnEscape={inspected.length === 0}
        fullScreen
        onClose={() => setShowing3d(false)}
        opened={showing3d}
        title={statusMessage(view, myTurn)}
      >
        <PlayerTabs clock={clock} onSelect={setShownPlayerId} shownPlayerId={shownPlayer.id} view={view} />
        <ForestScene onInspect={setInspected} onVisit={setShownPlayerId} players={view.players} visitedId={shownPlayer.id} />
        <p className={styles.help}>Drag to look around, scroll or pinch to zoom, click a tree or animal for its card, or another island to go there.</p>
      </Modal>

      <Modal onClose={() => setShowingScores(false)} opened={showingScores} size="lg" title="Scores and log">
        <div className={styles.scores}>
          {view.players.map((player) => <ScoreTable key={player.id} player={player} />)}
        </div>
        <h2 className={styles.logTitle}>What happened</h2>
        <GameLog view={view} />
      </Modal>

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

type PlayerTabsProps = { view: GameView; shownPlayerId: string; onSelect: (playerId: string) => void; clock: React.ReactNode };

function PlayerTabs({ view, shownPlayerId, onSelect, clock }: PlayerTabsProps) {
  return (
    <div className={styles.players}>
      {view.players.map((player, seat) => {
        const current = view.status === "active" && player.id === view.currentPlayerId;
        return (
          <button
            aria-pressed={player.id === shownPlayerId}
            className={styles.player}
            data-current={current}
            key={player.id}
            onClick={() => onSelect(player.id)}
            style={{ "--island": biomeOf(seat).color } as React.CSSProperties}
            type="button"
          >
            <strong>{player.id === view.viewerId ? `${player.name} (you)` : player.name}</strong>
            <b>{points(player)}</b>
            <span>{player.handCount} in hand, {player.caveCount} in cave</span>
            {current ? <span className={styles.turn}>Playing {clock}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function GameLog({ view, limit = Infinity }: { view: GameView; limit?: number }) {
  return (
    <ol className={styles.log}>
      {[...view.log].reverse().slice(0, limit).map((entry, index) => (
        <li key={`${entry.version}-${index}`}><strong>{playerName(view, entry.playerId)}</strong> {entry.text}</li>
      ))}
    </ol>
  );
}

function points(player: PlayerView): string {
  return `${player.score.total} point${player.score.total === 1 ? "" : "s"}`;
}

function toggle(cards: string[], cardId: string): string[] {
  return cards.includes(cardId) ? cards.filter((id) => id !== cardId) : [...cards, cardId];
}

function handRole(cardId: string, draft: Draft | null, caveCards: string[]): "playing" | "payment" | "cave" | null {
  if (draft?.cardId === cardId) {
    return "playing";
  }
  if (draft?.payment.includes(cardId)) {
    return "payment";
  }
  return caveCards.includes(cardId) ? "cave" : null;
}

function playerName(view: GameView, playerId: string): string {
  return view.players.find(({ id }) => id === playerId)?.name ?? "Someone";
}

function statusMessage(view: GameView, myTurn: boolean): string {
  if (view.status === "finished") {
    return "The third winter card ended the game.";
  }
  if (!myTurn) {
    return `Waiting for ${playerName(view, view.currentPlayerId)}`;
  }
  switch (view.pending?.type) {
    case "draw-second":
      return "Draw your second card";
    case "raccoon":
      return "Raccoon: choose any cards from your hand for the cave, then draw as many";
    case "play":
      if (view.pending.reason === "mole") {
        return "Mole: play any number of cards by paying their cost";
      }
      return `Play ${view.pending.many ? "any number of cards" : "a card"} for free: ${view.pending.tag ? tagNames[view.pending.tag] : "anything"}`;
    default:
      return view.hand.length >= HAND_LIMIT
        ? "Your turn: your hand is full, so play a card"
        : "Your turn: draw two cards, or play one from your hand";
  }
}

function ScoreTable({ player }: { player: PlayerView }) {
  return (
    <table>
      <caption>{player.name}</caption>
      <tbody>
        {player.score.lines.map((line) => (
          <tr key={line.label}>
            <th scope="row">{line.label} ×{line.count}</th>
            <td>{line.points}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr><th scope="row">Total</th><td>{player.score.total}</td></tr>
      </tfoot>
    </table>
  );
}

function Results({ players }: { players: PlayerView[] }) {
  const ranking = [...players].sort((a, b) => b.score.total - a.score.total);
  const winners = ranking.filter(({ score }) => score.total === ranking[0].score.total);

  return (
    <div className={styles.results}>
      <h1 className="display">
        {winners.length === 1 ? `${winners[0].name} wins` : `${winners.map(({ name }) => name).join(" and ")} share the victory`}
      </h1>
      <ol>
        {ranking.map((player) => <li key={player.id}>{player.name}: {points(player)}</li>)}
      </ol>
    </div>
  );
}
