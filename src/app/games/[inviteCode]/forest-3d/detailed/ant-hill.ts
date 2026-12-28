/** The heap of the wood ants in its own measurements, for its model and for the ants that climb it. */
export const HILL = { radius: 0.5, height: 0.42 };

/** How high the heap is this far from its middle. */
export function hillHeight(away: number): number {
  const share = Math.min(1, away / HILL.radius);
  return HILL.height * (1 - share * share) ** 1.15 * (1 - share * 0.18);
}
