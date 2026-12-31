import { cardFace, getCard, getSpecies, sides, type CardFace, type Side } from "./cards";
import { canOccupy, hasTag } from "./forest";
import { openSpots, spotsOf } from "./forest-spots";
import type { PlayAs } from "./state";
import type { GameView } from "./view";

export type PlayOption = {
  as: PlayAs;
  face: CardFace | null;
  cost: number;
  hasBonus: boolean;
  /** Trees with room for this half; null when the card becomes a tree itself. */
  treeIds: string[] | null;
  /** Where the tree could be planted, the usual place first; null for a dweller. */
  spots: number[] | null;
  /** Why this option cannot be used right now, or null when it can. */
  blocked: string | null;
};

/** The ways the viewer could play a card from their hand at this moment. */
export function playOptions(view: GameView, cardId: string): PlayOption[] {
  const card = getCard(cardId);
  const forest = view.players.find(({ id }) => id === view.viewerId)?.forest ?? [];
  const spots = openSpots(spotsOf(forest), view.environment);
  const step = view.pending?.type === "play" ? view.pending : null;
  const free = step?.reason === "free";
  const payable = view.hand.length - 1;
  const possible: Array<"tree" | Side> = ["tree", ...sides];

  const options = possible.flatMap((as): PlayOption[] => {
    const face = cardFace(card, as);
    if (!face) {
      return [];
    }
    const definition = getSpecies(face.species);
    const cost = free ? 0 : definition.cost;
    const treeIds = as === "tree" ? null : forest.filter((tree) => canOccupy(tree, as, face.species)).map(({ id }) => id);

    let blocked: string | null = null;
    if (free && step.tag && !hasTag(face, step.tag)) {
      blocked = "Not allowed by this effect";
    } else if (cost > payable) {
      blocked = "Not enough cards to pay";
    } else if (treeIds?.length === 0) {
      blocked = "No free spot in your forest";
    }
    return [{ as, face, cost, hasBonus: !free && definition.bonus !== undefined, treeIds, spots: as === "tree" ? spots : null, blocked }];
  });

  const sapling: PlayOption = { as: "sapling", face: null, cost: 0, hasBonus: false, treeIds: null, spots, blocked: null };
  return free && step.tag ? options : [...options, sapling];
}
