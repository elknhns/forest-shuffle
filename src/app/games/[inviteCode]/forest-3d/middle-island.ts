import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Object3D, type Raycaster, type Scene } from "three";

import { FIRST_ENVIRONMENT, type Environment } from "../../../../game/engine/environment";
import type { Biome } from "./biomes";
import { CARD, createCard, createRim } from "./card-picture";
import { fadeTo } from "./fade";
import type { Pose } from "./flying-cards";
import { createGround } from "./ground";
import type { View } from "./island";
import { MIDDLE } from "./middle";
import { createNameTag } from "./name-sign";
import { outlineOf } from "./outline";
import type { Snow } from "./snow";

export const MIDDLE_RADIUS = 7;
export const middleOutline = outlineOf(7);
const FULL_DECK = 160;
const DECK_HEIGHT = 1.1;
/** Cards lean back like on a stand, so they can be read from the front. */
const LEAN = 0.62;
const DECK_AT = new Vector3(-4.9, 0, 0);
/** So the lower edge of a leaning card touches the ground. */
const LYING = (CARD.height / 2) * Math.sin(LEAN) + 0.05;
const RISE = 0.45;
const COLUMNS = 5;
const STEP = { x: 1.85, z: 2.5 };
/** How quickly cards make room for others: after this long about a third of the way is left. */
const SLIDE_MS = 90;
/** Across the picture, away from the player. */
const WIND = new Vector3(1, 0, -0.5).normalize();
/** Turned over like the page of a book, so its back is the right way up for the viewer, just like the cards in the deck. */
const FACE_DOWN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

const stone: Biome = {
  name: "stone",
  color: "#174a3b",
  ink: "#ffffff",
  soil: { earth: "#9b978a", dry: "#bdb9aa", damp: "#7c786c", crack: "#5f5c52" },
  grass: { lush: "#6f8f58", bright: "#9db47c", straw: "#aaa47c" },
  pebbles: ["#cfcbbd", "#726e63"]
};

/** In the meadow it is a sandy hill. */
const sand: Biome = { ...stone, soil: { earth: "#a38d5c", dry: "#c4ad78", damp: "#847548", crack: "#7d6c40" } };

/** Where every card of the clearing lies, seen from the front. */
function placesFor(count: number): Vector3[] {
  const rows = Math.ceil(count / COLUMNS);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / COLUMNS);
    return new Vector3(-2.45 + (index % COLUMNS) * STEP.x, 0, (row - (rows - 1) / 2) * STEP.z);
  });
}

/** The deck and the clearing on a small island between all players. */
export function createMiddleIsland(scene: Scene, snow: Snow, onLoaded: () => void, environment: Environment = FIRST_ENVIRONMENT) {
  const group = new Group();
  group.name = MIDDLE;
  const ground = createGround(group, environment === "meadow" ? sand : stone, middleOutline, { snow, spring: { value: 0 } }, null, environment === "canyon", environment === "meadow");
  ground.resize(MIDDLE_RADIUS);
  ground.paint([]);
  /** Everything that lies on the ground. */
  const props = new Group();
  const rim = createRim();
  const chosenRim = createRim("#1f7a4d", 0.34);

  const paper = new MeshStandardMaterial({ color: "#e4dcc8", roughness: 1 });
  const pile = new Mesh(new BoxGeometry(CARD.width, 1, CARD.height), paper);
  pile.castShadow = true;
  pile.name = "deck";
  const top = createCard(null, onLoaded);
  top.card.rotation.x = -Math.PI / 2;
  const deck = new Group();
  deck.position.copy(DECK_AT);
  const deckRim = new Mesh(rim.geometry, rim.material);
  deckRim.rotation.x = -Math.PI / 2;
  deck.add(pile, top.card, deckRim);
  const sign = createNameTag("Deck", stone);
  sign.tag.position.copy(DECK_AT).setY(2.6);
  props.add(deck);
  group.add(props, sign.tag);
  scene.add(group);

  type Laid = ReturnType<typeof createCard> & { rim: Mesh; goal: Vector3 };
  const laid = new Map<string, Laid>();
  let counted = false;
  let deckHeight = 0;
  let chosen: string[] = [];
  let presence = 1;
  let slidAt: number | null = null;

  /** What the player picked so far stands out, and rises a little. */
  function markChosen() {
    for (const [cardId, { goal, rim: frame }] of laid) {
      const picked = chosen.includes(cardId);
      Object.assign(frame, picked ? chosenRim : rim);
      goal.y = LYING + (picked ? RISE : 0);
    }
    const fromDeck = chosen.filter((from) => from === "deck").length;
    Object.assign(deckRim, fromDeck > 0 ? chosenRim : rim);
    top.card.position.y = deckHeight + 0.03 + fromDeck * RISE;
    deckRim.position.y = top.card.position.y - 0.02;
    group.updateMatrixWorld();
  }

  function lay(cardId: string): Laid {
    const made = createCard(cardId, onLoaded);
    made.card.name = `clearing-${cardId}`;
    made.card.rotation.x = -Math.PI / 2 + LEAN;
    const frame = new Mesh(rim.geometry, rim.material);
    frame.position.z = -0.03;
    made.card.add(frame);
    props.add(made.card);
    return { ...made, rim: frame, goal: new Vector3() };
  }

  /** How a card lies at a place on this island. */
  const poseAt = (place: Vector3): Pose => ({ position: group.localToWorld(place), quaternion: group.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + LEAN)) });
  const heightOf = (count: number) => Math.max(0.02, (count / FULL_DECK) * DECK_HEIGHT);
  return {
    group,
    /** `deckCount` is null before the game; golden rims show what may be taken: all, nothing, or only "deck" or one card. */
    show(clearing: string[], deckCount: number | null, open: boolean | string) {
      const height = heightOf(deckCount ?? FULL_DECK);
      pile.scale.y = height;
      pile.position.y = height / 2;
      deckHeight = height;
      deck.visible = deckCount !== 0;
      deckRim.visible = open === true || open === "deck";
      sign.write(deckCount);
      counted = deckCount !== null;
      for (const [cardId, { card, dispose }] of laid) {
        if (!clearing.includes(cardId)) {
          props.remove(card);
          dispose();
          laid.delete(cardId);
        }
      }
      placesFor(clearing.length).forEach((place, index) => {
        const cardId = clearing[index];
        const known = laid.get(cardId);
        const card = known ?? lay(cardId);
        laid.set(cardId, card);
        card.rim.visible = open === true || open === cardId;
        card.goal.copy(place).setY(LYING);
        if (!known) {
          card.card.position.copy(card.goal);
        }
      });
      markChosen();
      fadeTo(props, presence);
    },
    /** Lets cards that lie elsewhere now slide there; returns whether one is still on its way. */
    update(now: number, still: boolean): boolean {
      const share = still ? 1 : 1 - Math.exp(-Math.min(100, now - (slidAt ?? now)) / SLIDE_MS);
      slidAt = now;
      let slides = false;
      for (const { card, goal } of laid.values()) {
        card.position.lerp(goal, share);
        if (card.position.distanceTo(goal) < 0.002) {
          card.position.copy(goal);
        } else {
          slides = true;
        }
      }
      if (!slides) {
        slidAt = null;
      }
      return slides;
    },
    /** Lets the cards fade, from 1 to 0, and leaves the bare ground. */
    fade(share: number) {
      presence = share;
      fadeTo(props, share);
    },
    /** Shows which card the player is about to take, if any; "deck" is its top card. */
    pick(cards: string[]) {
      chosen = cards;
      markChosen();
    },
    /** A card that is in the air does not lie here as well. */
    lift(cardId: string) {
      const card = laid.get(cardId)?.card;
      if (card) {
        card.visible = false;
      }
    },
    /** Everything that is still there lies down again. */
    settle() {
      laid.forEach(({ card }) => {
        card.visible = true;
      });
    },
    /** The front of the cards looks this way. */
    turn(rotation: number) {
      group.rotation.y = rotation;
      group.updateMatrixWorld();
    },
    /** From the side of the forest it faces, with the opposite ones behind the cards. */
    view(fov: number, aspect: number): View {
      const slopeUp = Math.tan(((fov / 2) * Math.PI) / 180);
      const upright = aspect < 1;
      const distance = Math.max(7.2 / (slopeUp * aspect), 5.6 / slopeUp) + 1;
      const target = new Vector3(0, 0.6, upright ? -3 : -3.2);
      const position = new Vector3(0, 0.7, 1).normalize().multiplyScalar(distance).add(target);
      return { position: group.localToWorld(position), target: group.localToWorld(target) };
    },
    /** What the ray hits: the deck, a card of the clearing, or only the ground. */
    hit(raycaster: Raycaster): { take: string; distance: number } | { take: null; distance: number } | null {
      const owners: Array<[Object3D, string | null]> = [[deck, deck.visible ? "deck" : null], ...[...laid].map(([cardId, { card }]): [Object3D, string] => [card, cardId])];
      const [hit] = raycaster.intersectObject(group, true).filter(({ object }) => object !== sign.tag);
      if (!hit) {
        return null;
      }
      const owner = owners.find(([object]) => object === hit.object || object.getObjectById(hit.object.id));
      return { take: owner?.[1] ?? null, distance: hit.distance };
    },
    /** Exactly how a card lies there, for one that flies from it. The top of the deck lies face down, or on its back when it is a secret. */
    poseOf(card: "deck" | string, isSecret = false): Pose {
      const lying = card === "deck" ? top.card : laid.get(card)?.card;
      if (!lying) {
        return poseAt(new Vector3(1.2, LYING, 0));
      }
      lying.updateWorldMatrix(true, false);
      const quaternion = lying.getWorldQuaternion(new Quaternion());
      return { position: lying.getWorldPosition(new Vector3()), quaternion: card === "deck" && !isSecret ? quaternion.multiply(FACE_DOWN) : quaternion };
    },
    /** How so many cards will lie once they have joined the others. */
    nextPoses(count: number): Pose[] {
      return placesFor(laid.size + count).slice(laid.size).map((place) => poseAt(place.setY(LYING)));
    },
    /** Which way the wind blows over the clearing. */
    wind: () => WIND.clone().applyQuaternion(group.quaternion),
    /** The sign is only there for whoever looks this way, not behind the hand of somebody in a forest. */
    showSign(shown: boolean) {
      sign.tag.visible = shown && counted && presence === 1;
    },
    dispose() {
      scene.remove(group);
      laid.forEach(({ dispose }) => dispose());
      ground.dispose();
      top.dispose();
      sign.dispose();
      pile.geometry.dispose();
      paper.dispose();
      for (const { geometry, material } of [rim, chosenRim]) {
        geometry.dispose();
        material.dispose();
      }
    }
  };
}
