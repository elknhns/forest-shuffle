/** How the veins of a leaf run. The numbers are those in the model files and in the texture. */
export const veins = { /** From one in the middle to both sides. */ feathered: 1, /** From the stem to every lobe. */ fingered: 2, /** Needles at both sides of a twig. */ needled: 3 } as const;
export type Veins = keyof typeof veins;

/** Where a corner lies on its leaf, whose stem is at [0, 0] and whose tip is near [0, 1]: in its own shape, and in that of the light model. */
type Corner = readonly [across: number, along: number, lightAcross: number, lightAlong: number];
/** Leaves of one kind, one after the other in the model, each with the same corners. */
export type Blades = { first: number; leaves: number; veins: Veins; corners: readonly Corner[] };

/** For every corner of the model its place on its leaf, 0 on everything else. */
export function placesOn(corners: number, blades: readonly Blades[]): Float32Array {
  const result = new Float32Array(corners * 4);
  for (const { first, leaves, corners: each } of blades) {
    for (let leaf = 0; leaf < leaves; leaf += 1) {
      each.forEach((corner, index) => result.set(corner, (first + leaf * each.length + index) * 4));
    }
  }
  return result;
}

/** Writes the kind of veins to where the grain of the bark stands, below 0 because the two never meet. */
export function markVeins(grain: Float32Array, blades: readonly Blades[]): Float32Array {
  blades.forEach(({ first, leaves, veins: kind, corners }) => grain.fill(-veins[kind], first, first + leaves * corners.length));
  return grain;
}

/** As plain numbers for a model file: how many, then all of them. */
export const packBlades = (blades: readonly Blades[]): number[] => [blades.length, ...blades.flatMap(({ first, leaves, veins: kind, corners }) => [first, leaves, veins[kind], corners.length, ...corners.flat()])];

/** Also tells how many numbers it has read. */
export function unpackBlades(numbers: ArrayLike<number>): { blades: Blades[]; length: number } {
  const kinds = Object.keys(veins) as Veins[];
  const blades: Blades[] = [];
  let length = 1;
  for (let index = 0; index < numbers[0]; index += 1) {
    const [first, leaves, kind, count] = [0, 1, 2, 3].map((offset) => numbers[length + offset]);
    const start = length + 4;
    const corners = Array.from({ length: count }, (_, corner) => [0, 1, 2, 3].map((axis) => numbers[start + corner * 4 + axis]) as unknown as Corner);
    blades.push({ first, leaves, veins: kinds.find((name) => veins[name] === kind)!, corners });
    length = start + count * 4;
  }
  return { blades, length };
}
