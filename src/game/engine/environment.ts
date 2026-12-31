/** Where the forests of a game stand: on islands in a misty canyon, or on the hills of a meadow. */
export const environments = ["canyon", "meadow"] as const;
export type Environment = (typeof environments)[number];
/** Games and rooms from before there was a choice are in the canyon. */
export const FIRST_ENVIRONMENT: Environment = "canyon";

export const isEnvironment = (value: unknown): value is Environment => environments.includes(value as Environment);

/**
 * In the meadow every player has a slice of the land around the clearing, between two streams. It gets wider towards
 * the back, so a forest that begins at the clearing never needs more room from its neighbours. The slice of five
 * players is good for fewer, too, and so the same trees stand on the same spots at every table.
 */
export const ZONE = {
  /** The first tree stands this far from the middle of the clearing. */
  home: 24,
  /** The land begins and ends this far from it. */
  front: 16.5,
  back: 49,
  /** Between the straight line to a neighbour and the edge of the land; the stream takes the rest. */
  bank: 3.2,
  /** Half of the slice. */
  half: Math.PI / 5
} as const;

/** How far from the middle of the clearing a place on a player's own map is. */
export const fromClearing = (x: number, z: number): number => Math.hypot(x, z + ZONE.home);

/** How far a place is from the lines to both neighbours; below 0 it is on their side. */
export const fromNeighbours = (x: number, z: number): number => (z + ZONE.home) * Math.sin(ZONE.half) - Math.abs(x) * Math.cos(ZONE.half);
