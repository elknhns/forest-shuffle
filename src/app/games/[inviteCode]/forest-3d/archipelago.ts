import { WIDEST } from "./outline";

/** Where an island stands in the canyon; `rotation` turns its front to the middle. */
export type Berth = { x: number; z: number; rotation: number };

/** The least width of the canyon, between the furthest capes of two neighbours. */
const CHASM = 2.5;

/**
 * Seats the islands around the canyon like players around a table, all facing the clearing in the middle. Whoever
 * looks at an island stands on the side of the clearing, and only has to back away to see it. The circle is just large enough for the two islands that need most room, and
 * for an island with the radius `middle` in the centre.
 */
export function berthsFor(radii: number[], middle = 0): Berth[] {
  const count = radii.length;
  if (count === 1 && middle === 0) {
    return [{ x: 0, z: 0, rotation: 0 }];
  }
  const reach = Math.max(
    ...(middle > 0 ? radii.map((radius) => (radius + middle) * WIDEST + CHASM) : []),
    ...radii.flatMap((radius, seat) =>
      radii.slice(seat + 1).map((other, offset) => ((radius + other) * WIDEST + CHASM) / (2 * Math.sin((Math.PI * (offset + 1)) / count)))
    )
  );
  return radii.map((_, seat) => {
    const angle = -(seat * Math.PI * 2) / count;
    return { x: Math.sin(angle) * reach, z: Math.cos(angle) * reach, rotation: angle + Math.PI };
  });
}
