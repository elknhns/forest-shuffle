/** Trees stand on a honeycomb: every gap between three neighbours is small enough for their grass to close it. */
const GRID = 7.2;
/** The honeycomb is turned a little, so its rows do not run straight away from the player. */
const GRID_TURN = -0.14;
/** Trees stand up to this far from their exact spot, so the forest does not look planted in rows. */
const STRAY = 0.4;
const RINGS = 11;
/** The corner of the first ring that belongs to the cave. */
export const CAVE_CORNER = 5;

type Cell = readonly [column: number, row: number];
const steps: readonly Cell[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const keyOf = ([column, row]: Cell) => `${column},${row}`;
const ringOf = ([column, row]: Cell) => Math.max(Math.abs(column), Math.abs(row), Math.abs(column + row));
const neighboursOf = ([column, row]: Cell) => steps.map(([right, down]): Cell => [column + right, row + down]);

export function cornerAt(index: number): [x: number, z: number] {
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

export function placeOf(spot: number): [x: number, z: number] {
  const [column, row] = cells[spot];
  const [[rightX, rightZ], [downX, downZ]] = [cornerAt(0), cornerAt(1)];
  const stray = spot === 0 ? 0 : STRAY * Math.sqrt((spot * 0.618) % 1);
  return [column * rightX + row * downX + Math.cos(spot * 2.4) * stray, column * rightZ + row * downZ + Math.sin(spot * 2.4) * stray];
}

/** Forests from before players could choose have no spots: their trees followed the spiral. */
export function spotsOf(forest: Array<{ spot?: number }>): number[] {
  return forest.map(({ spot }, index) => spot ?? index);
}

/**
 * Where the next tree may stand: beside another tree, at most one ring beyond a compact forest, and never so that
 * it encloses an empty spot, because no grass would grow there. The first one is the choice of the old spiral.
 */
export function openSpots(taken: number[]): number[] {
  if (taken.length === 0) {
    return [0];
  }
  const planted = new Set(taken.map((spot) => keyOf(cells[spot])));
  const furthest = Math.min(RINGS, ringOf(cells[taken.length]) + 1);
  const isFull = (key: string) => key === cave || planted.has(key);
  const near = cells.filter((cell) => ringOf(cell) <= furthest);

  /** Walks around the forest from outside and looks for an empty spot it cannot reach. */
  const encloses = (added: string) => {
    const outside: Cell = [furthest + 1, 0];
    const reached = new Set([keyOf(outside)]);
    const queue = [outside];
    for (let cell = queue.pop(); cell; cell = queue.pop()) {
      for (const next of neighboursOf(cell)) {
        const key = keyOf(next);
        if (key !== added && !isFull(key) && !reached.has(key) && ringOf(next) <= furthest + 1) {
          reached.add(key);
          queue.push(next);
        }
      }
    }
    return near.some((cell) => {
      const key = keyOf(cell);
      return key !== added && !isFull(key) && !reached.has(key);
    });
  };
  return near.flatMap((cell, spot) => {
    const key = keyOf(cell);
    const beside = neighboursOf(cell).some((next) => planted.has(keyOf(next)));
    return !isFull(key) && beside && !encloses(key) ? [spot] : [];
  });
}
