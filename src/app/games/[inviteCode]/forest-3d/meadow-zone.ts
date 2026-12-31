import { fromClearing, fromNeighbours, ZONE } from "../../../../game/engine/environment";
import { WIDEST, type Outline } from "./outline";
import { noiseAt } from "./soil-noise";

const STEPS = 240;

/** How far inside a player's land in the meadow a place on their own map is. Its edges are as crooked as those of real streams. */
export function insideZone(x: number, z: number): number {
  const away = fromClearing(x, z);
  const bends = (noiseAt(away * 0.17 + (x > 0 ? 40 : 9), 3) - 0.5) * 1.6;
  return Math.min(fromNeighbours(x, z) - ZONE.bank - bends, away - ZONE.front - (noiseAt(x * 0.3 + 20, 5) - 0.5), ZONE.back + (noiseAt(x * 0.12 + 70, 8) - 0.5) * 4 - away);
}

/** The edge of that land, seen from its first tree, in every direction. */
const edge = (() => {
  const reach = Array.from({ length: STEPS }, (_, step) => {
    const angle = (step / STEPS) * Math.PI * 2;
    let away = 1;
    while (insideZone(Math.cos(angle) * away, Math.sin(angle) * away) > 0) {
      away += 0.1;
    }
    return away;
  });
  // Without sharp corners.
  return reach.map((_, step) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].reduce((sum, beside) => sum + reach[(step + beside + STEPS) % STEPS], 0) / 9);
})();

/** Every player has as much land as any other, and it never grows. Like that of an island, its furthest corner is `WIDEST` times as far away. */
export const ZONE_RADIUS = Math.max(...edge) / WIDEST;

export const zoneOutline: Outline = (angle) => {
  const at = (((angle / (Math.PI * 2)) * STEPS) % STEPS + STEPS) % STEPS;
  const [step, part] = [Math.floor(at), at % 1];
  return (edge[step % STEPS] * (1 - part) + edge[(step + 1) % STEPS] * part) / ZONE_RADIUS;
};

/** The largest circle in it, for whoever looks at the bare ground or presses it. */
export const ZONE_MIDDLE = { x: 0, z: 9, radius: 14.5 } as const;
