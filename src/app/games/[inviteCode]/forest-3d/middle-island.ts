import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Camera, type Object3D, type Raycaster, type Scene } from "three";

import type { Biome } from "./biomes";
import { CARD, createCard, createRim } from "./card-picture";
import { createGround } from "./ground";
import type { View } from "./island";
import { createNameTag } from "./name-sign";
import { outlineOf } from "./outline";

/** The id of the island that belongs to nobody, where the deck and the clearing lie. */
export const MIDDLE = "middle";
export const MIDDLE_RADIUS = 7;
const OUTLINE_SEAT = 7;
const FULL_DECK = 160;
const DECK_HEIGHT = 1.1;
/** Cards lean back like on a stand, so they can be read from the front. */
const LEAN = 0.62;
const DECK_AT = new Vector3(-4.9, 0, 0);
const COLUMNS = 5;
const STEP = { x: 1.85, z: 2.5 };

const stone: Biome = {
  name: "stone",
  color: "#174a3b",
  soil: { earth: "#9b978a", dry: "#bdb9aa", damp: "#7c786c", crack: "#5f5c52" },
  grass: { lush: "#6f8f58", bright: "#9db47c", straw: "#aaa47c" },
  pebbles: ["#cfcbbd", "#726e63"]
};

/** Where every card of the clearing lies, seen from the front. */
function placesFor(count: number): Vector3[] {
  const rows = Math.ceil(count / COLUMNS);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / COLUMNS);
    return new Vector3(-2.45 + (index % COLUMNS) * STEP.x, 0, (row - (rows - 1) / 2) * STEP.z);
  });
}

/** The deck and the clearing on a small island between all players. */
export function createMiddleIsland(scene: Scene, onLoaded: () => void) {
  const group = new Group();
  group.name = MIDDLE;
  const ground = createGround(group, stone, outlineOf(OUTLINE_SEAT));
  ground.resize(MIDDLE_RADIUS);
  ground.paint([]);
  const rim = createRim();

  const paper = new MeshStandardMaterial({ color: "#e4dcc8", roughness: 1 });
  const pile = new Mesh(new BoxGeometry(CARD.width, 1, CARD.height), paper);
  pile.castShadow = true;
  pile.name = "deck";
  const top = createCard(null, onLoaded);
  top.card.rotation.x = -Math.PI / 2;
  const deck = new Group();
  deck.position.copy(DECK_AT);
  deck.rotation.x = 0.12;
  const deckRim = new Mesh(rim.geometry, rim.material);
  deckRim.rotation.x = -Math.PI / 2;
  deckRim.position.y = 0.03;
  deck.add(pile, top.card, deckRim);
  const sign = createNameTag("Deck", stone.color);
  sign.tag.position.copy(DECK_AT).setY(2.6);
  group.add(deck, sign.tag);
  scene.add(group);

  type Laid = ReturnType<typeof createCard> & { rim: Mesh };
  const laid = new Map<string, Laid>();

  function lay(cardId: string): Laid {
    const made = createCard(cardId, onLoaded);
    made.card.name = `clearing-${cardId}`;
    made.card.rotation.x = -Math.PI / 2 + LEAN;
    const frame = new Mesh(rim.geometry, rim.material);
    frame.position.z = -0.03;
    made.card.add(frame);
    group.add(made.card);
    return { ...made, rim: frame };
  }

  const heightOf = (count: number) => Math.max(0.02, (count / FULL_DECK) * DECK_HEIGHT);
  return {
    group,
    /** `deckCount` is null before the game; with `open`, golden rims show what may be taken. */
    show(clearing: string[], deckCount: number | null, open: boolean) {
      const height = heightOf(deckCount ?? FULL_DECK);
      pile.scale.y = height;
      pile.position.y = height / 2;
      top.card.position.y = height + 0.015;
      deck.visible = deckCount !== 0;
      deckRim.visible = open;
      sign.write(deckCount);
      sign.tag.visible = deckCount !== null;
      for (const [cardId, { card, dispose }] of laid) {
        if (!clearing.includes(cardId)) {
          group.remove(card);
          dispose();
          laid.delete(cardId);
        }
      }
      placesFor(clearing.length).forEach((place, index) => {
        const cardId = clearing[index];
        const known = laid.get(cardId) ?? lay(cardId);
        laid.set(cardId, known);
        known.rim.visible = open;
        known.card.position.copy(place).setY((CARD.height / 2) * Math.sin(LEAN) + 0.05);
      });
      group.updateMatrixWorld();
    },
    /** The front of the cards looks this way. */
    turn(rotation: number) {
      group.rotation.y = rotation;
      group.updateMatrixWorld();
    },
    view(fov: number, aspect: number): View {
      const slopeUp = Math.tan(((fov / 2) * Math.PI) / 180);
      const distance = Math.max(6.7 / (slopeUp * aspect), 4.2 / slopeUp) + 1;
      const target = new Vector3(-0.1, 0.4, 0);
      const position = new Vector3(0, 1.05, 0.9).normalize().multiplyScalar(distance).add(target);
      return { position: group.localToWorld(position), target: group.localToWorld(target) };
    },
    /** What the ray hits: the deck, a card of the clearing, or only the ground. */
    pick(raycaster: Raycaster): { take: string; distance: number } | { take: null; distance: number } | null {
      const owners: Array<[Object3D, string | null]> = [[deck, deck.visible ? "deck" : null], ...[...laid].map(([cardId, { card }]): [Object3D, string] => [card, cardId])];
      const [hit] = raycaster.intersectObject(group, true).filter(({ object }) => object !== sign.tag);
      if (!hit) {
        return null;
      }
      const owner = owners.find(([object]) => object === hit.object || object.getObjectById(hit.object.id));
      return { take: owner?.[1] ?? null, distance: hit.distance };
    },
    /** Where a card lies, for one that flies to or from it. A card that is not there would lie in the middle. */
    placeOf(card: "deck" | string): Vector3 {
      const local = card === "deck" ? DECK_AT.clone().setY(DECK_HEIGHT) : (laid.get(card)?.card.position.clone() ?? new Vector3(1.2, 0.8, 0));
      return group.localToWorld(local);
    },
    /** Hides the sign when the island is seen from afar. */
    showSign(camera: Camera, shown: boolean) {
      sign.tag.visible = shown && camera.position.distanceTo(group.position) < 60;
    },
    dispose() {
      scene.remove(group);
      laid.forEach(({ dispose }) => dispose());
      ground.dispose();
      top.dispose();
      sign.dispose();
      pile.geometry.dispose();
      paper.dispose();
      rim.geometry.dispose();
      rim.material.dispose();
    }
  };
}
