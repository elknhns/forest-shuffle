import { WIDEST } from "./outline";

/** Where an island stands in the canyon; `rotation` turns its front away from the middle. */
export type Berth = { x: number; z: number; rotation: number };

/** The least width of the canyon, between the furthest capes of two neighbours. */
const CHASM = 2.5;

/**
 * Seats the islands around the canyon like players around a table, all facing outwards. Whoever looks at an island
 * stands at its outer shore, with the clearing and the other islands behind it. The circle is just large enough for
 * the two islands that need most room, and for an island with the radius `middle` in the centre, unless the `distance` is given.
 */
export function berthsFor(radii: number[], middle = 0, distance?: number): Berth[] {
  const count = radii.length;
  if (count === 1 && middle === 0) {
    return [{ x: 0, z: 0, rotation: 0 }];
  }
  const reach = distance ?? Math.max(
    ...(middle > 0 ? radii.map((radius) => (radius + middle) * WIDEST + CHASM) : []),
    ...radii.flatMap((radius, seat) =>
      radii.slice(seat + 1).map((other, offset) => ((radius + other) * WIDEST + CHASM) / (2 * Math.sin((Math.PI * (offset + 1)) / count)))
    )
  );
  return radii.map((_, seat) => {
    const rotation = -(seat * Math.PI * 2) / count;
    return { x: Math.sin(rotation) * reach, z: Math.cos(rotation) * reach, rotation };
  });
}
