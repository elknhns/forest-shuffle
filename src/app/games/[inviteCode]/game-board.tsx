"use client";

import { Badge, Button, Group, Modal, Paper, Table, Text, Title } from "@mantine/core";
import dynamic from "next/dynamic";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";

import { getSpecies, type CardFace, type Tag } from "../../../game/engine/cards";
import { playOptions, type PlayOption } from "../../../game/engine/options";
import { HAND_LIMIT } from "../../../game/engine/state";
import { suggestPayment } from "../../../game/engine/suggest-payment";
import type { GameView, PlayerView } from "../../../game/engine/view";
import { CardArt, cardName, ForestTree } from "./card-art";
import styles from "./game-board.module.css";
import { PlayPanel } from "./play-panel";
import { useGame } from "./use-game";

const ForestScene = dynamic(() => import("./forest-3d/forest-scene"), {
  ssr: false,
  loading: () => <Text p="lg">Growing the forest…</Text>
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
  const { view, error, sending, send } = useGame(inviteCode, initialView);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [caveCards, setCaveCards] = useState<string[]>([]);
  const [shownPlayerId, setShownPlayerId] = useState(view.viewerId ?? view.players[0].id);
  const [showing3d, setShowing3d] = useState(false);
  const [inspected, setInspected] = useState<CardFace[]>([]);

  // Any move may invalidate what was being prepared.
  useEffect(() => {
    setDraft(null);
    setCaveCards([]);
  }, [view.version]);

  // The hand panel covers the lower half of the screen, so bring the open spots above it.
  const forestRef = useRef<HTMLDivElement>(null);
  const chosenHalf = draft?.option?.as;
  useEffect(() => {
    if (chosenHalf) {
      forestRef.current?.querySelector("[data-target]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [chosenHalf]);

  const finished = view.status === "finished";
  const myTurn = !finished && view.currentPlayerId === view.viewerId;
  const pending = myTurn ? view.pending : null;
  const canDraw = myTurn && !sending && (pending === null || pending.type === "draw-second") && view.hand.length < HAND_LIMIT;
  const canPlay = myTurn && !sending && (pending === null || pending.type === "play");
  const choosingCave = pending?.type === "raccoon";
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

  return (
    <main className={styles.board}>
      <div className={styles.topBar}>
        <Text c="forest.8" component={Link} fw={800} href="/games/new">Forest Shuffle</Text>
        <Group gap="xs">
          <Badge color="gray" variant="light">Deck {view.deckCount}</Badge>
          <Badge color={view.winterCards === 2 ? "orange" : "blue"} variant="light">Winter {view.winterCards} / 3</Badge>
          {view.extraTurns > 0 ? <Badge color="forest">Extra turn next</Badge> : null}
        </Group>
      </div>

      {finished ? <Results players={view.players} /> : null}

      <Paper className={styles.status} data-active={myTurn} p="sm" radius="md" withBorder>
        <Text aria-live="polite" fw={700}>{statusMessage(view, myTurn)}</Text>
        {pending?.type === "play" ? (
          <Button loading={sending} onClick={() => void send({ type: "done" })} size="xs" variant="light">
            {pending.many ? "Done playing cards" : "Skip"}
          </Button>
        ) : null}
        {choosingCave ? (
          <Button loading={sending} onClick={() => void send({ type: "raccoon", cardIds: caveCards })} size="xs">
            {caveCards.length === 0 ? "Keep all cards" : `Put ${caveCards.length} in the cave`}
          </Button>
        ) : null}
      </Paper>
      {error ? <Text c="red.8" fw={700} role="alert">{error}</Text> : null}

      <div aria-label="Clearing" role="region">
        <Text className={styles.label}>Clearing · {view.clearing.length} card{view.clearing.length === 1 ? "" : "s"}</Text>
        <div className={styles.row}>
          <button className={styles.deck} disabled={!canDraw} onClick={() => void send({ type: "draw", source: "deck" })} type="button">
            Draw from deck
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
        </div>
      </div>

      <div aria-label="Forests" role="region">
        <Group align="center" justify="space-between" mb="sm">
          <PlayerTabs onSelect={setShownPlayerId} shownPlayerId={shownPlayer.id} view={view} />
          <Button onClick={() => setShowing3d(true)} variant="light">View in 3D</Button>
        </Group>
        <div className={styles.forest} ref={forestRef}>
          {shownPlayer.forest.length === 0 ? <Text c="dimmed">No trees yet.</Text> : null}
          {shownPlayer.forest.map((tree) => (
            <ForestTree key={tree.id} onInspect={setInspected} target={targetFor(tree.id)} tree={tree} />
          ))}
        </div>
      </div>

      <div className={styles.details}>
        <details>
          <summary>{shownPlayer.name}&apos;s score</summary>
          <ScoreTable player={shownPlayer} />
        </details>
        <details>
          <summary>Game log</summary>
          <ol className={styles.log}>
            {[...view.log].reverse().map((entry, index) => (
              <li key={`${entry.version}-${index}`}>{playerName(view, entry.playerId)} {entry.text}</li>
            ))}
          </ol>
        </details>
      </div>

      {finished ? null : (
        <div aria-label="Your hand" className={styles.hand} role="region">
          {draft && canPlay ? (
            <PlayPanel
              chosen={draft.option}
              onCancel={() => setDraft(null)}
              onChoose={chooseOption}
              onConfirm={confirmPlay}
              options={playOptions(view, draft.cardId)}
              payment={draft.payment}
              sending={sending}
              treeId={draft.treeId}
            />
          ) : null}
          <Text className={styles.label}>Your hand · {view.hand.length} / {HAND_LIMIT}</Text>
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
        </div>
      )}

      <Modal
        classNames={{ body: styles.sceneBody, content: styles.sceneContent, header: styles.sceneHeader }}
        closeOnEscape={inspected.length === 0}
        fullScreen
        onClose={() => setShowing3d(false)}
        opened={showing3d}
        title={statusMessage(view, myTurn)}
      >
        <PlayerTabs onSelect={setShownPlayerId} shownPlayerId={shownPlayer.id} view={view} />
        <ForestScene onInspect={setInspected} player={shownPlayer} />
        <Text c="dimmed" size="sm" ta="center">Drag to look around, scroll or pinch to zoom, click a tree or animal for its card.</Text>
      </Modal>

      <Modal centered classNames={{ content: styles.detailsContent, header: styles.sceneHeader }} onClose={() => setInspected([])} opened={inspected.length > 0} title="Card details">
        {inspected.map((face) => (
          <div className={styles.inspect} key={face.image}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" src={face.image} />
            <div>
              <Text fw={800}>{getSpecies(face.species).name}</Text>
              <Text size="sm">{getSpecies(face.species).text}</Text>
            </div>
          </div>
        ))}
      </Modal>
    </main>
  );
}

type PlayerTabsProps = { view: GameView; shownPlayerId: string; onSelect: (playerId: string) => void };

function PlayerTabs({ view, shownPlayerId, onSelect }: PlayerTabsProps) {
  return (
    <div className={styles.players}>
      {view.players.map((player) => (
        <button
          aria-pressed={player.id === shownPlayerId}
          className={styles.player}
          key={player.id}
          onClick={() => onSelect(player.id)}
          type="button"
        >
          <strong>
            {view.status === "active" && player.id === view.currentPlayerId ? "▸ " : ""}
            {player.id === view.viewerId ? `${player.name} (you)` : player.name}
          </strong>
          <span>{points(player)} · {player.handCount} in hand · {player.caveCount} in cave</span>
        </button>
      ))}
    </div>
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
    <Table>
      <Table.Tbody>
        {player.score.lines.map((line) => (
          <Table.Tr key={line.label}>
            <Table.Td>{line.label} ×{line.count}</Table.Td>
            <Table.Td ta="right">{line.points}</Table.Td>
          </Table.Tr>
        ))}
        <Table.Tr>
          <Table.Td fw={800}>Total</Table.Td>
          <Table.Td fw={800} ta="right">{player.score.total}</Table.Td>
        </Table.Tr>
      </Table.Tbody>
    </Table>
  );
}

function Results({ players }: { players: PlayerView[] }) {
  const ranking = [...players].sort((a, b) => b.score.total - a.score.total);
  const winners = ranking.filter(({ score }) => score.total === ranking[0].score.total);

  return (
    <Paper p="lg" radius="lg" shadow="sm" withBorder>
      <Title order={1} size="h2">
        {winners.length === 1 ? `${winners[0].name} wins` : `${winners.map(({ name }) => name).join(" and ")} share the victory`}
      </Title>
      <ol className={styles.ranking}>
        {ranking.map((player) => <li key={player.id}>{player.name}: {points(player)}</li>)}
      </ol>
    </Paper>
  );
}
