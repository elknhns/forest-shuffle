/** How far the edge of an island lies from its middle in a direction: at least 1, and at most `WIDEST`. */
export type Outline = (angle: number) => number;

/** The furthest cape of an island, compared with the ground its forest needs. */
export const WIDEST = 1.42;

/** Bends of the edge per turn, from the wide bays to the small notches, and how much each counts. */
const BENDS = [[1, 0.55], [2, 1], [3, 0.8], [5, 0.7], [8, 0.42], [13, 0.2], [21, 0.1]] as const;
const STEPS = 720;

/** Every seat has an island of its own shape. It only gets larger as the forest grows, so players keep recognising it. */
export function outlineOf(seat: number): Outline {
  const bend: Outline = (angle) =>
    BENDS.reduce((sum, [turns, weight], index) => sum + weight * Math.sin(angle * turns + (seat + 1) * (index + 1) * 2.399), 0);
  const all = Array.from({ length: STEPS }, (_, step) => bend((step / STEPS) * Math.PI * 2));
  const [least, most] = [Math.min(...all), Math.max(...all)];
  return (angle) => 1 + (WIDEST - 1) * Math.min(1, Math.max(0, (bend(angle) - least) / (most - least)));
}
