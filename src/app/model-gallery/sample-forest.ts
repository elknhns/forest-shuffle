import { baseCards, treeSpecies, type Side, type SpeciesId } from "../../game/engine/cards";
import type { TreeView } from "../../game/engine/view";

/** Two trees of every species with varied dwellers, and one birch full of hares. */
export function sampleForest(): TreeView[] {
  const split = (side: Side, wanted: (species: SpeciesId) => boolean) =>
    baseCards.flatMap((card) => {
      const face = card.kind === "split" ? card.faces[side] : undefined;
      return face && wanted(face.species) ? [card.id] : [];
    });
  const isHare = (species: SpeciesId) => species === "european-hare";
  const isFallowDeer = (species: SpeciesId) => species === "fallow-deer";
  const others = (species: SpeciesId) => !isHare(species) && !isFallowDeer(species);
  const [top, bottom, left, right] = (["top", "bottom", "left", "right"] as const).map((side) => split(side, others));
  const deer = split("right", isFallowDeer);
  // A card lies in one place only, although it shows a different species on each half.
  const used = new Set<string>();
  const once = (ids: string[], start: number, count = 1) => {
    const free = [...ids.slice(start % ids.length), ...ids.slice(0, start % ids.length)].filter((id) => !used.has(id)).slice(0, count);
    free.forEach((id) => used.add(id));
    return free;
  };

  return Array.from({ length: treeSpecies.length * 2 }, (_, index) => {
    const species = treeSpecies[(index * 3 + 3) % treeSpecies.length];
    const tree = baseCards.filter((card) => card.kind === "tree" && card.face.species === species)[Math.floor(index / treeSpecies.length)];
    const pick = (ids: string[], every: number) => (index % every === 0 ? once(ids, index * 5) : []);
    return {
      id: `tree-${index}`,
      cardId: tree.id,
      slots: {
        top: pick(top, 2),
        bottom: pick(bottom, 3),
        left: index === 0 ? once(split("left", isHare), 0, 6) : pick(left, 2),
        right: index % 3 === 1 ? once(deer, index) : pick(right, 2)
      }
    };
  });
}
