import { FIRST_ENVIRONMENT, fromClearing, fromNeighbours, ZONE, type Environment } from "./environment";
import { seededRandom } from "./random";

/** The spots are the cells of a honeycomb, which tells who stands beside whom. The trees themselves are scattered. */
const GRID = 5.8;
/** The honeycomb is turned a little, so its rows do not run straight away from the player. */
const GRID_TURN = -0.14;
/** The longest step a tree takes at once while the trees are scattered. */
const STEP = 1.1;
/** How much the trees like to leave the rows of the honeycomb. */
const DISORDER = 0.25;
/** Crowns touch, so that it feels like a forest. Neighbours closer than this get into each other's dwellers; further apart, their grass leaves a gap. */
const NEIGHBOURS = { least: 4.9, most: 6.8 };
/** Trees that are no neighbours stay further apart than any that are. */
const ACROSS = 7.1;
/** The grass of two trees closer than this on the ground joins, so there is no way through between them. */
const GRASS_JOINS = 9.7;
/**
 * How the finished honeycomb is squeezed. The large animals stand to the left and right of their tree, so there it can
 * give way less than from front to back.
 */
export const SQUEEZE = { x: 0.8, z: 0.68 };
/** An empty spot this near to a tree lies in its grass, so nothing bare is left when it is enclosed. */
const OVERGROWN = 3.7;
const RINGS = 11;
const SCATTER_SEED = 3;
const ROUNDS = 120;
/** The corner of the first ring that belongs to the cave. */
const CAVE_CORNER = 5;

/** In the meadow a tree and its dwellers stay this far from the streams, the clearing and the hills behind. */
const MEADOW_ROOM = { neighbours: 5.6, front: 1.9, back: 2.4 };
/** How much further back than the first free spot a tree may be planted there. */
const MEADOW_DEPTH = 7;

type Cell = readonly [column: number, row: number];
const steps: readonly Cell[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const keyOf = ([column, row]: Cell) => `${column},${row}`;
const ringOf = ([column, row]: Cell) => Math.max(Math.abs(column), Math.abs(row), Math.abs(column + row));
const neighboursOf = ([column, row]: Cell) => steps.map(([right, down]): Cell => [column + right, row + down]);

function cornerAt(index: number): [x: number, z: number] {
  const angle = GRID_TURN + (index * Math.PI) / 3;
  return [Math.cos(angle) * GRID, Math.sin(angle) * GRID];
}

/** Ring after ring around the first tree. A spot is the number of its cell in this list. */
const cells: Cell[] = [[0, 0]];
for (let ring = 1; ring <= RINGS; ring += 1) {
  for (let side = 0; side < 6; side += 1) {
    const [start, along] = [steps[side], steps[(side + 2) % 6]];
    for (let step = 0; step < ring; step += 1) {
      if (ring > 1 || side !== CAVE_CORNER) {
        cells.push([start[0] * ring + along[0] * step, start[1] * ring + along[1] * step]);
      }
    }
  }
}
const cave = keyOf(steps[CAVE_CORNER]);

/** The number of spots; more than any forest has trees. */
export const MAX_SPOTS = cells.length;

/** The middle of the cell, before its tree wandered off. */
export function gridPlaceOf(spot: number): [x: number, z: number] {
  return squeezed(middleOf(cells[spot]));
}

/** From the honeycomb, in which all distances above are meant, to the ground. */
function squeezed([x, z]: [x: number, z: number]): [x: number, z: number] {
  return [x * SQUEEZE.x, z * SQUEEZE.z];
}

function middleOf([column, row]: Cell): [x: number, z: number] {
  const [[rightX, rightZ], [downX, downZ]] = [cornerAt(0), cornerAt(1)];
  return [column * rightX + row * downX, column * rightZ + row * downZ];
}

/** All cells in the order of their spots, and the cave after them. */
const all: Cell[] = [...cells, steps[CAVE_CORNER]];
const indices = new Map(all.map((cell, index) => [keyOf(cell), index]));

/**
 * Lets every tree wander from the middle of its cell, step by step, never too near to or too far from the others.
 * A step that bends the rows is always taken, one that straightens them only now and then.
 */
function scatter(): Array<[x: number, z: number]> {
  const random = seededRandom(SCATTER_SEED);
  const chance = () => random(1e6) / 1e6;
  const places = all.map(middleOf);
  const indexOf = ([column, row]: Cell, [right, down]: Cell, times = 1) => indices.get(keyOf([column + right * times, row + down * times]));
  const around = all.map((cell) => ({
    near: steps.flatMap((step) => indexOf(cell, step) ?? []),
    across: steps.flatMap(([right, down], side) => indexOf(cell, [right + steps[(side + 1) % 6][0], down + steps[(side + 1) % 6][1]]) ?? []),
    /** Every three in a row that this tree is part of, by their places. */
    rows: steps.slice(0, 3).flatMap((step) =>
      [-2, -1, 0].flatMap((first) => {
        const row = [first, first + 1, first + 2].map((times) => indexOf(cell, step, times));
        return row.includes(undefined) ? [] : [row as number[]];
      })
    )
  }));
  const apart = (from: number, to: number) => Math.hypot(places[to][0] - places[from][0], places[to][1] - places[from][1]);
  const stands = (index: number) =>
    around[index].near.every((other) => apart(index, other) >= NEIGHBOURS.least && apart(index, other) <= NEIGHBOURS.most) &&
    around[index].across.every((other) => apart(index, other) >= ACROSS);
  const bend = (index: number) =>
    around[index].rows.reduce((sum, [a, b, c]) => sum + (places[a][0] - 2 * places[b][0] + places[c][0]) ** 2 + (places[a][1] - 2 * places[b][1] + places[c][1]) ** 2, 0);

  for (let round = 0; round < ROUNDS; round += 1) {
    // The first tree and the cave, which is the last of all, stay where they are.
    for (let index = 1; index < all.length - 1; index += 1) {
      const [before, bentBefore] = [places[index], bend(index)];
      const [angle, away] = [chance() * Math.PI * 2, chance() * STEP];
      places[index] = [before[0] + Math.cos(angle) * away, before[1] + Math.sin(angle) * away];
      if (!stands(index) || chance() > Math.exp(DISORDER * (bend(index) - bentBefore))) {
        places[index] = before;
      }
    }
  }
  return places.map(squeezed);
}
const places = scatter();

/** The cave has a cell of its own, where no tree is ever planted. */
export const cavePlace = squeezed(cornerAt(CAVE_CORNER));

/** Where the tree of a spot stands: the same in every game, so that a forest never moves. */
export function placeOf(spot: number): [x: number, z: number] {
  return places[spot];
}

/** Forests from before players could choose have no spots: their trees followed the spiral. */
export function spotsOf(forest: Array<{ spot?: number }>): number[] {
  return forest.map(({ spot }, index) => spot ?? index);
}

type Place = readonly [x: number, z: number];
const sideOf = ([ax, az]: Place, [bx, bz]: Place, [x, z]: Place) => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
const cross = (a: Place, b: Place, c: Place, d: Place) => sideOf(a, b, c) !== sideOf(a, b, d) && sideOf(c, d, a) !== sideOf(c, d, b);

const crossings = new Map<string, Array<[string, string]>>();
/** Every two cells whose trees would lay grass across the way between these neighbours. */
function crossingsOf(one: Cell, other: Cell): Array<[string, string]> {
  const way = `${keyOf(one)}:${keyOf(other)}`;
  let pairs = crossings.get(way);
  if (!pairs) {
    const [from, to] = [one, other].map((cell) => places[indices.get(keyOf(cell)) ?? -1]);
    const near = from && to ? all.flatMap((cell, index) => (cell !== one && Math.hypot(places[index][0] - from[0], places[index][1] - from[1]) < GRASS_JOINS + GRID ? [index] : [])) : [];
    pairs = near.flatMap((a) =>
      near.flatMap((b): Array<[string, string]> => {
        const joins = a < b && Math.hypot(places[a][0] - places[b][0], places[a][1] - places[b][1]) < GRASS_JOINS;
        return joins && cross(places[a], places[b], from, to) ? [[keyOf(all[a]), keyOf(all[b])]] : [];
      })
    );
    crossings.set(way, pairs);
  }
  return pairs;
}

/** Whether a spot lies on the land that a player has in the meadow. */
function isInMeadow([x, z]: Place): boolean {
  const away = fromClearing(x, z);
  return fromNeighbours(x, z) >= MEADOW_ROOM.neighbours && away >= ZONE.front + MEADOW_ROOM.front && away <= ZONE.back - MEADOW_ROOM.back;
}
const meadowSpots = new Set(cells.flatMap((_, spot) => (isInMeadow(places[spot]) ? [spot] : [])));

/**
 * Where the next tree may stand: beside another tree, and never so that it encloses bare ground. The first one is
 * the usual choice. In the canyon a forest grows around its first tree, at most one ring beyond a compact one. In
 * the meadow it begins at the clearing and grows away from it.
 */
export function openSpots(taken: number[], environment: Environment = FIRST_ENVIRONMENT): number[] {
  if (taken.length === 0) {
    return [0];
  }
  if (environment === "meadow") {
    const furthest = Math.min(RINGS, Math.max(...taken.map((spot) => ringOf(cells[spot]))) + 1);
    const away = (spot: number) => fromClearing(...places[spot]);
    const open = besideForest(taken, furthest).filter((spot) => meadowSpots.has(spot)).sort((a, b) => away(a) - away(b));
    if (open.length > 0) {
      return open.filter((spot) => away(spot) <= away(open[0]) + MEADOW_DEPTH);
    }
    // No game lasts long enough to fill the land; if one does, its forest goes on like in the canyon.
  }
  return besideForest(taken, Math.min(RINGS, ringOf(cells[taken.length]) + 1));
}

/** The free spots within so many rings that are beside a tree and would not enclose bare ground. */
function besideForest(taken: number[], furthest: number): number[] {
  const planted = new Set(taken.map((spot) => keyOf(cells[spot])));
  const isFull = (key: string) => key === cave || planted.has(key);
  const near = cells.filter((cell) => ringOf(cell) <= furthest);

  /** Walks around the forest from outside, and lists the empty spots it cannot reach. */
  const enclosedWith = (added: string | null): string[] => {
    const outside: Cell = [furthest + 1, 0];
    const reached = new Set([keyOf(outside)]);
    const queue = [outside];
    for (let cell = queue.pop(); cell; cell = queue.pop()) {
      for (const next of neighboursOf(cell)) {
        const key = keyOf(next);
        const grows = (tree: string) => tree === added || isFull(tree);
        if (!grows(key) && !reached.has(key) && ringOf(next) <= furthest + 1 && !crossingsOf(cell, next).some((pair) => pair.every(grows))) {
          reached.add(key);
          queue.push(next);
        }
      }
    }
    const trees = [...planted, cave, ...(added ? [added] : [])].map((key) => places[indices.get(key)!]);
    const isBare = (key: string) => trees.every(([x, z]) => Math.hypot(places[indices.get(key)!][0] - x, places[indices.get(key)!][1] - z) > OVERGROWN);
    return near.map(keyOf).filter((key) => key !== added && !isFull(key) && !reached.has(key) && isBare(key));
  };
  // Forests from before a change of the rules may enclose something already; they can still grow.
  const enclosed = new Set(enclosedWith(null));
  return near.flatMap((cell, spot) => {
    const key = keyOf(cell);
    const beside = neighboursOf(cell).some((next) => planted.has(keyOf(next)));
    return !isFull(key) && beside && enclosedWith(key).every((empty) => enclosed.has(empty)) ? [spot] : [];
  });
}
