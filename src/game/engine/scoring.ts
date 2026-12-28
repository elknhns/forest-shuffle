import { getSpecies, sides, treeSpecies, type Side, type SpeciesId, type TreeSpecies } from "./cards";
import { countSpecies, countTag, dwellersIn, dwellersOn, hasTag, treeSpeciesOf, type Dweller } from "./forest";
import type { ForestTree } from "./state";

export type ScoreLine = { label: string; count: number; points: number };
/** In the order in which they are counted at the end. */
export const scoreGroups = ["cave", "trees", "above", "below", "beside"] as const;
export type ScoreGroup = (typeof scoreGroups)[number];
export type PlayerScore = { total: number; lines: ScoreLine[]; groups: Record<ScoreGroup, number> };

export const groupOfSide: Record<Side, ScoreGroup> = { top: "above", bottom: "below", left: "beside", right: "beside" };

const chestnutPoints = [0, 1, 4, 9, 16, 25, 36, 49];
const butterflyPoints = [0, 0, 3, 6, 12, 20];
const fireflyPoints = [0, 0, 10, 15, 20];
const salamanderPoints = [0, 5, 15, 25];
const setValue = (table: number[], count: number) => table[Math.min(count, table.length - 1)];

export type Scorable = { forest: ForestTree[]; caveCount: number };

export function scorePlayers(players: Scorable[]): PlayerScore[] {
  return players.map((player, index) => scorePlayer(player, players.filter((_, other) => other !== index)));
}

export function scorePlayer({ forest, caveCount }: Scorable, others: Scorable[]): PlayerScore {
  const dwellers = dwellersIn(forest);
  const lines = new Map<SpeciesId, ScoreLine>();
  const groupOf = new Map<SpeciesId, ScoreGroup>();
  const add = (id: SpeciesId, points: number, group: ScoreGroup) => {
    groupOf.set(id, group);
    const line = lines.get(id) ?? { label: getSpecies(id).name, count: 0, points: 0 };
    lines.set(id, { ...line, count: line.count + 1, points: line.points + points });
  };

  for (const tree of forest) {
    const id = treeSpeciesOf(tree);
    if (id) {
      add(id, treePoints(id, tree, forest, others), "trees");
    }
  }
  for (const dweller of dwellers) {
    add(dweller.face.species, dwellerPoints(dweller, forest, dwellers, others), groupOfSide[dweller.side]);
  }

  // Sets are worth one amount for the whole group instead of an amount per card.
  const setPoints = (id: SpeciesId, points: number) => {
    const line = lines.get(id);
    if (line) {
      line.points = points;
    }
  };
  setPoints("horse-chestnut", setValue(chestnutPoints, countTrees(forest, "horse-chestnut")));
  setPoints("fireflies", setValue(fireflyPoints, countSpecies(forest, "fireflies")));
  setPoints("fire-salamander", setValue(salamanderPoints, countSpecies(forest, "fire-salamander")));

  const groups: Record<ScoreGroup, number> = { cave: caveCount, trees: 0, above: 0, below: 0, beside: 0 };
  groupOf.forEach((group, id) => {
    groups[group] += lines.get(id)?.points ?? 0;
  });

  const result = [...lines.values()];
  const butterflies = butterflySets(dwellers);
  if (butterflies > 0) {
    groups.above += butterflies;
    result.push({ label: "Butterfly sets", count: countTag(forest, "butterfly"), points: butterflies });
  }
  if (caveCount > 0) {
    result.push({ label: "Cave", count: caveCount, points: caveCount });
  }
  return { total: result.reduce((sum, line) => sum + line.points, 0), lines: result, groups };
}

/** Number of trees, where each Violet Carpenter Bee adds one to the tree it occupies. */
function countTrees(forest: ForestTree[], id?: TreeSpecies): number {
  return forest
    .filter((tree) => id === undefined || treeSpeciesOf(tree) === id)
    .reduce(
      (sum, tree) => sum + 1 + dwellersOn(tree).filter((dweller) => dweller.face.species === "violet-carpenter-bee").length,
      0
    );
}

function hasAllTreeSpecies(forest: ForestTree[]): boolean {
  const present = new Set(forest.map(treeSpeciesOf));
  return treeSpecies.every((id) => present.has(id));
}

function treePoints(id: TreeSpecies, tree: ForestTree, forest: ForestTree[], others: Scorable[]): number {
  switch (id) {
    case "linden": {
      const own = countTrees(forest, "linden");
      return others.every((other) => countTrees(other.forest, "linden") <= own) ? 3 : 1;
    }
    case "oak":
      return hasAllTreeSpecies(forest) ? 10 : 0;
    case "silver-fir":
      return 2 * dwellersOn(tree).length;
    case "birch":
      return 1;
    case "beech":
      return countTrees(forest, "beech") >= 4 ? 5 : 0;
    case "sycamore":
      return forest.length;
    case "douglas-fir":
      return 5;
    case "horse-chestnut":
      return 0;
  }
}

function dwellerPoints(dweller: Dweller, forest: ForestTree[], all: Dweller[], others: Scorable[]): number {
  switch (dweller.face.species) {
    case "european-hare":
      return countSpecies(forest, "european-hare");
    case "european-badger":
      return 2;
    case "greater-horseshoe-bat":
    case "brown-long-eared-bat":
    case "barbastelle-bat":
    case "bechsteins-bat":
      return new Set(all.filter(({ face }) => hasTag(face, "bat")).map(({ face }) => face.species)).size >= 3 ? 5 : 0;
    case "red-fox":
      return 2 * countSpecies(forest, "european-hare");
    case "wild-boar":
      return countSpecies(forest, "squeaker") > 0 ? 10 : 0;
    case "roe-deer":
      return (
        3 *
        (forest.filter((tree) => treeSpeciesOf(tree) === dweller.face.symbol).length +
          all.filter(({ face }) => face.symbol === dweller.face.symbol).length)
      );
    case "beech-marten":
      return 5 * forest.filter((tree) => sides.every((side) => tree.slots[side].length > 0)).length;
    case "red-deer":
      return forest.length + countTag(forest, "plant");
    case "lynx":
      return countSpecies(forest, "roe-deer") > 0 ? 10 : 0;
    case "gnat":
      return countTag(forest, "bat");
    case "fallow-deer":
      return 3 * countTag(forest, "cloven");
    case "european-fat-dormouse":
      return dwellersOn(dweller.tree).some(({ face }) => hasTag(face, "bat")) ? 15 : 0;
    case "wolf":
      return 5 * countTag(forest, "deer");
    case "squeaker":
      return 1;
    case "great-spotted-woodpecker": {
      const own = countTrees(forest);
      return others.every((other) => countTrees(other.forest) <= own) ? 10 : 0;
    }
    case "chaffinch":
      return treeSpeciesOf(dweller.tree) === "beech" ? 5 : 0;
    case "red-squirrel":
      return treeSpeciesOf(dweller.tree) === "oak" ? 5 : 0;
    case "bullfinch":
      return 2 * countTag(forest, "insect");
    case "tawny-owl":
      return 5;
    case "eurasian-jay":
      return 3;
    case "goshawk":
      return 3 * countTag(forest, "bird");
    case "blackberries":
      return 2 * countTag(forest, "plant");
    case "wild-strawberries":
      return hasAllTreeSpecies(forest) ? 10 : 0;
    case "tree-ferns":
      return 6 * countTag(forest, "amphibian");
    case "common-toad":
      return dweller.tree.slots[dweller.side].length === 2 ? 5 : 0;
    case "tree-frog":
      return 5 * countSpecies(forest, "gnat");
    case "hedgehog":
      return 2 * countTag(forest, "butterfly");
    case "moss":
      return countTrees(forest) >= 10 ? 10 : 0;
    case "wood-ant":
      return 2 * all.filter(({ side }) => side === "bottom").length;
    case "stag-beetle":
      return countTag(forest, "paw");
    case "pond-turtle":
      return 5;
    default:
      // Mushrooms, cave animals, the Carpenter Bee, and cards scored as sets.
      return 0;
  }
}

/** Larger sets are worth progressively more, so filling the largest possible set first is optimal. */
function butterflySets(dwellers: Dweller[]): number {
  const remaining = new Map<SpeciesId, number>();
  for (const { face } of dwellers) {
    if (hasTag(face, "butterfly")) {
      remaining.set(face.species, (remaining.get(face.species) ?? 0) + 1);
    }
  }

  let points = 0;
  for (let round = 1; ; round += 1) {
    const size = [...remaining.values()].filter((count) => count >= round).length;
    if (size === 0) {
      return points;
    }
    points += setValue(butterflyPoints, size);
  }
}
