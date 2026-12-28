/** Deterministic pseudo-random numbers (mulberry32), the same ones for the same seed. */
export function seededRandom(seed: number): (limit: number) => number {
  let value = seed;
  return (limit) => {
    value = (value + 0x6d2b79f5) | 0;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * limit);
  };
}
