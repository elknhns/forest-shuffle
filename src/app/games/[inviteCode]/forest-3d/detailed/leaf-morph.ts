import type { LeafShape } from "./tree-kit";

/**
 * How leaves of one kind turn into those of the light model. They lie one after the other in the model, each with the
 * same corners. In its light shape a corner is somewhere in the plane of its own leaf, so three corners of that
 * leaf (`plane`) and two weights tell where, and no second set of positions has to be downloaded.
 */
export type LeafMorph = { first: number; leaves: number; plane: readonly [number, number, number]; weights: ReadonlyArray<readonly [number, number]> };

type Corner = readonly [across: number, along: number];

/** How wide the right half of a leaf is at this height. */
function widthAt(shape: LeafShape, along: number): number {
  const right = shape.slice(0, shape.findIndex(([, height]) => height === tipOf(shape)) + 1);
  const above = Math.max(1, right.findIndex(([, height]) => height >= along));
  const [[from, low], [to, high]] = [right[above - 1], right[above]];
  return from + (to - from) * Math.min(1, Math.max(0, (along - low) / (high - low)));
}
const tipOf = (shape: LeafShape) => Math.max(...shape.map(([, along]) => along));

/** Where on the light leaf each corner of the detailed one goes. */
export function goalsOf(corners: readonly Corner[], light: LeafShape): Corner[] {
  // Each corner of the light leaf gets the nearest one of its own side, and the others lie on the edges in between.
  const taken = new Map<number, Corner>();
  for (const goal of light) {
    const free = corners.map((corner, index) => ({ index, corner })).filter(({ index, corner: [across] }) => !taken.has(index) && Math.sign(across) === Math.sign(goal[0]));
    const nearest = free.sort((one, other) => Math.abs(one.corner[1] - goal[1]) - Math.abs(other.corner[1] - goal[1]))[0];
    if (nearest) {
      taken.set(nearest.index, goal);
    }
  }
  return corners.map(([across, along], corner) => {
    const height = Math.min(1, Math.max(0, along / tipOf(corners))) * tipOf(light);
    return taken.get(corner) ?? [Math.sign(across) * widthAt(light, height), height];
  });
}

/** `corners` are those of the detailed leaf; without a `light` shape it shrinks into its stem. */
export function morphOf(corners: readonly Corner[], light: LeafShape | null, grow: number): Omit<LeafMorph, "first" | "leaves"> {
  const [stem, tip, side] = [
    // Not the middle vein, which stands higher than the edges.
    corners.reduce((lowest, [across, along], index) => (across === 0 && along < corners[lowest][1] ? index : lowest), 0),
    corners.findIndex(([, along]) => along === tipOf(corners)),
    corners.reduce((widest, [across], index) => (across > corners[widest][0] ? index : widest), 0)
  ];
  const [from, a, b] = [corners[stem], corners[tip], corners[side]];
  const [ax, ay, bx, by] = [a[0] - from[0], a[1] - from[1], b[0] - from[0], b[1] - from[1]];
  const area = ax * by - ay * bx;
  const goals = light && goalsOf(corners, light);
  const weights = corners.map((_, corner) => {
    const goal = goals ? goals[corner].map((value) => value * grow) : [0, 0];
    const [x, y] = [goal[0] - from[0], goal[1] - from[1]];
    return [(x * by - y * bx) / area, (ax * y - ay * x) / area] as const;
  });
  return { plane: [stem, tip, side], weights };
}

/** For every corner of the model where it is in the light one, and when on the way its leaf starts to change. */
export function lightShape(positions: ArrayLike<number>, morphs: readonly LeafMorph[]): Float32Array {
  const count = positions.length / 3;
  const result = new Float32Array(count * 4);
  for (let vertex = 0; vertex < count; vertex += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      result[vertex * 4 + axis] = positions[vertex * 3 + axis];
    }
  }
  for (const { first, leaves, plane, weights } of morphs) {
    for (let leaf = 0; leaf < leaves; leaf += 1) {
      const start = first + leaf * weights.length;
      const [stem, tip, side] = plane.map((corner) => (start + corner) * 3);
      weights.forEach(([toTip, toSide], corner) => {
        const at = (start + corner) * 4;
        for (let axis = 0; axis < 3; axis += 1) {
          const from = positions[stem + axis];
          result[at + axis] = from + (positions[tip + axis] - from) * toTip + (positions[side + axis] - from) * toSide;
        }
        // Never all at once, or the crown would seem to breathe.
        result[at + 3] = (leaf * 0.618034) % 1;
      });
    }
  }
  return result;
}

/** As plain numbers, for the end of a model file. */
export const packMorphs = (morphs: readonly LeafMorph[]): number[] => morphs.flatMap(({ first, leaves, plane, weights }) => [first, leaves, ...plane, weights.length, ...weights.flat()]);

export function unpackMorphs(numbers: ArrayLike<number>): LeafMorph[] {
  const morphs: LeafMorph[] = [];
  for (let at = 0; at < numbers.length; ) {
    const [first, leaves, stem, tip, side, corners] = Array.from({ length: 6 }, (_, index) => numbers[at + index]);
    const weights = Array.from({ length: corners }, (_, corner) => [numbers[at + 6 + corner * 2], numbers[at + 7 + corner * 2]] as const);
    morphs.push({ first, leaves, plane: [stem, tip, side], weights });
    at += 6 + corners * 2;
  }
  return morphs;
}
