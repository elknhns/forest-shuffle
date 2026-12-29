import { InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry } from "three";

/** How large the cave is with nothing in it, and with so many cards that it stops growing. */
const SIZE = { empty: 0.82, full: 1.6, cards: 24 };
/** More cards than this blink behind one another. */
const MOST_PAIRS = 60;
/** The opening of the cave, in the cave's own measurements: how wide the eyes may spread, and their lowest and highest row. */
const OPENING = { width: 1.12, low: 0.2, high: 0.92 };

/** The first cards make the most difference. */
export const caveSize = (cards: number) => SIZE.empty + (SIZE.full - SIZE.empty) * Math.min(1, cards / SIZE.cards) ** 0.7;

/** Where each pair of eyes looks out of the cave: in rows, fewer in the top one, where the opening is narrow. */
export function eyePairs(cards: number): Array<{ y: number; z: number }> {
  const pairs = Math.min(cards, MOST_PAIRS);
  const columns = Math.max(1, Math.ceil(Math.sqrt(pairs * 1.6)));
  const rows = Math.ceil(pairs / columns);
  const across = Math.min(0.3, OPENING.width / Math.max(1, columns - 1));
  const upwards = Math.min(0.24, (OPENING.high - OPENING.low) / Math.max(1, rows - 1));
  const lowest = rows > 1 ? OPENING.low : 0.36;
  return Array.from({ length: pairs }, (_, pair) => {
    const row = Math.floor(pair / columns);
    const inRow = Math.min(columns, pairs - row * columns);
    const narrow = 1 - 0.28 * (rows > 1 ? row / (rows - 1) : 0);
    const jolt = ((pair * 7) % 5) / 5 - 0.4;
    return { y: lowest + row * upwards + jolt * 0.05, z: ((pair % columns) - (inRow - 1) / 2) * across * narrow };
  });
}

/** Whether this pair is just closing its eyes, each in its own rhythm. */
const openness = (pair: number, now: number) => (Math.abs(((now / 1000 + pair * 1.37) % (3.1 + ((pair * 0.43) % 3))) - 0.12) < 0.12 ? 0.1 : 1);

/** The eyes in the dark of a cave, all in one draw call. */
export function createEyes(cave: Object3D) {
  const [shape, material] = [new SphereGeometry(0.03, 10, 8), new MeshBasicMaterial({ color: "#ffd873", toneMapped: false })];
  const eyes = new InstancedMesh(shape, material, MOST_PAIRS * 2);
  eyes.name = "eyes";
  eyes.count = 0;
  eyes.frustumCulled = false;
  cave.add(eyes);
  const place = new Object3D();
  let [shown, pairs] = [0, eyePairs(0)];
  return {
    /** `size` is that of the cave; the eyes grow less than the cave does. */
    look(cards: number, size: number, now: number, still: boolean) {
      if (cards !== shown) {
        [shown, pairs] = [cards, eyePairs(cards)];
      }
      eyes.count = pairs.length * 2;
      const own = size ** -0.6;
      pairs.forEach(({ y, z }, pair) => {
        for (const side of [0, 1]) {
          place.position.set(0.22, y, z + (side ? 0.048 : -0.048) * own);
          place.scale.set(own, own * (still ? 1 : openness(pair, now)), own);
          place.updateMatrix();
          eyes.setMatrixAt(pair * 2 + side, place.matrix);
        }
      });
      eyes.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      eyes.dispose();
      shape.dispose();
      material.dispose();
    }
  };
}
