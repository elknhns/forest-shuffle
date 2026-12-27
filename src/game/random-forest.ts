import { baseCards, cardFace, sides } from "./engine/cards";
import type { RandomInt } from "./engine/engine";
import { canOccupy } from "./engine/forest";
import type { TreeView } from "./engine/view";

/** Two dwellers move in for every tree that is planted. */
const PLAYS_PER_TREE = 3;

/** A made-up forest that follows the rules of the game: the forest after every card played, one more card each time. */
export function growingForest(plays: number, random: RandomInt): TreeView[][] {
  const deck = [...baseCards];
  const draw = (kind: "tree" | "split") => {
    const left = deck.filter((card) => card.kind === kind);
    const card = left[random(left.length)];
    deck.splice(deck.indexOf(card), 1);
    return card;
  };

  const stages: TreeView[][] = [];
  let forest: TreeView[] = [];
  for (let play = 0; play < plays; play += 1) {
    if (play % PLAYS_PER_TREE === 0) {
      const { id } = draw("tree");
      forest = [...forest, { id: `tree-${id}`, cardId: id, slots: { top: [], bottom: [], left: [], right: [] } }];
    } else {
      const card = draw("split");
      const spots = sides.flatMap((side) => {
        const face = cardFace(card, side);
        return face ? forest.filter((tree) => canOccupy(tree, side, face.species)).map(({ id }) => ({ id, side })) : [];
      });
      const spot = spots.length > 0 ? spots[random(spots.length)] : null;
      forest = forest.map((tree) =>
        tree.id === spot?.id ? { ...tree, slots: { ...tree.slots, [spot.side]: [...tree.slots[spot.side], card.id] } } : tree
      );
    }
    stages.push(forest);
  }
  return stages;
}
