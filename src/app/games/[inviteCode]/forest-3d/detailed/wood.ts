import type { BufferGeometry } from "three";

/** Which corners of a model are bark, and how strongly the photo of bark shows there: 1 for deep furrows, less for a smooth trunk. */
export type Wood = { first: number; count: number; grain: number };

/** Marks one piece of a tree. */
export function wooden(piece: BufferGeometry, grain: number): BufferGeometry {
  piece.userData.grain = grain;
  return piece;
}

/** Pieces that lie behind each other in the model become one. */
export function woodIn(pieces: readonly BufferGeometry[]): Wood[] {
  const wood: Wood[] = [];
  let first = 0;
  for (const piece of pieces) {
    const [count, grain] = [piece.getAttribute("position").count, (piece.userData.grain as number | undefined) ?? 0];
    const last = wood[wood.length - 1];
    if (grain > 0 && last?.grain === grain && last.first + last.count === first) {
      last.count += count;
    } else if (grain > 0) {
      wood.push({ first, count, grain });
    }
    first += count;
  }
  return wood;
}

/** One number for every corner, 0 on leaves. */
export function grainOf(corners: number, wood: readonly Wood[]): Float32Array {
  const result = new Float32Array(corners);
  wood.forEach(({ first, count, grain }) => result.fill(grain, first, first + count));
  return result;
}

/** As plain numbers for a model file: how many, then all of them. */
export const packWood = (wood: readonly Wood[]): number[] => [wood.length, ...wood.flatMap(({ first, count, grain }) => [first, count, grain])];
export const unpackWood = (numbers: ArrayLike<number>): Wood[] =>
  Array.from({ length: numbers[0] }, (_, index) => ({ first: numbers[1 + index * 3], count: numbers[2 + index * 3], grain: numbers[3 + index * 3] }));
