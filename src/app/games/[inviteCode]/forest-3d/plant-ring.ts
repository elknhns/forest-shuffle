import { Float32BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { SpeciesId } from "../../../../game/engine/cards";
import { hash } from "./hash";

/** `count` plants stand around the roots besides the first one; their sizes are compared with it. */
type Ring = { count: number; sizes: [least: number, most: number] };

const rings: Partial<Record<SpeciesId, Ring>> = {
  "tree-ferns": { count: 7, sizes: [0.42, 0.62] },
  blackberries: { count: 8, sizes: [0.45, 0.68] },
  moss: { count: 6, sizes: [0.6, 1] },
  "wild-strawberries": { count: 12, sizes: [0.6, 0.95] },
  "penny-bun": { count: 9, sizes: [0.55, 0.95] },
  "parasol-mushroom": { count: 9, sizes: [0.55, 0.9] },
  chanterelle: { count: 11, sizes: [0.6, 1.05] },
  "fly-agaric": { count: 9, sizes: [0.55, 0.95] }
};

/** Where the first plant stands, before the trunk. */
const FRONT = 1.05;

/** Whether this grows all around its tree instead of in one place. */
export const encircles = (species: SpeciesId) => species in rings;

export type Sprout = { x: number; z: number; size: number; turn: number };

/** The places of a whole ring, seen from the trunk; the front is at +x. */
export function sproutsOf(species: SpeciesId): Sprout[] {
  const { count, sizes: [least, most] } = rings[species]!;
  const others = Array.from({ length: count }, (_, index): Sprout => {
    const [a, b, c, d] = [1, 2, 3, 4].map((salt) => hash(index + salt * 7, count + salt));
    // From one side of the first plant all the way around to its other side.
    const angle = 0.72 + ((index + 0.5 + (a - 0.5) * 0.5) / count) * (Math.PI * 2 - 1.44);
    // Animals stand to the left and right, so there the plants keep to the trunk.
    const aside = Math.abs(Math.sin(angle)) ** 4;
    const away = (0.78 + b * 0.42) * (1 - aside * 0.36);
    return { x: Math.cos(angle) * away, z: Math.sin(angle) * away, size: (least + c * (most - least)) * (1 - aside * 0.3), turn: d * Math.PI * 2 };
  });
  return [{ x: FRONT, z: 0, size: 1, turn: 0 }, ...others];
}

const known = new WeakMap<BufferGeometry, BufferGeometry>();

/** The first plant in full detail and the others as `simple` ones, in one geometry. `scale` is what it will be drawn with. */
export function ringOf(species: SpeciesId, first: BufferGeometry, simple: BufferGeometry, scale: number): BufferGeometry {
  let ring = known.get(first);
  if (!ring) {
    const plants = sproutsOf(species).map(({ x, z, size, turn }, index) => {
      const plant = (index === 0 ? first : simple).clone().scale(size, size, size).rotateY(turn).translate(x / scale, 0, z / scale);
      // The first one is the first to come up; the others follow in no order.
      const root = [x / scale, z / scale, index === 0 ? 0 : 0.15 + 0.85 * hash(index, 31)];
      return plant.setAttribute("aSprout", new Float32BufferAttribute(Array.from({ length: plant.getAttribute("position").count }, () => root).flat(), 3));
    });
    ring = mergeGeometries(plants) ?? first;
    plants.forEach((plant) => plant.dispose());
    known.set(first, ring);
  }
  return ring;
}
