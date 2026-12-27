import { WIDEST } from "./outline";

/** Where an island stands in the canyon; `rotation` turns its front away from the middle. */
export type Berth = { x: number; z: number; rotation: number };

/** The least width of the canyon, between the furthest capes of two neighbours. */
const CHASM = 2.5;

/**
 * Seats the islands around the canyon like players around a table, all facing outwards. Whoever stands before one
 * island sees the others behind it. The circle is just large enough for the two islands that need most room.
 */
export function berthsFor(radii: number[]): Berth[] {
  const count = radii.length;
  if (count === 1) {
    return [{ x: 0, z: 0, rotation: 0 }];
  }
  const reach = Math.max(
    ...radii.flatMap((radius, seat) =>
      radii.slice(seat + 1).map((other, offset) => ((radius + other) * WIDEST + CHASM) / (2 * Math.sin((Math.PI * (offset + 1)) / count)))
    )
  );
  return radii.map((_, seat) => {
    const rotation = -(seat * Math.PI * 2) / count;
    return { x: Math.sin(rotation) * reach, z: Math.cos(rotation) * reach, rotation };
  });
}
