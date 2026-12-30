import { BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Biome } from "./biomes";
import { hash } from "./hash";

/** How large the cave is with nothing in it, and with so many cards that it stops growing. */
const SIZE = { empty: 0.82, full: 1.6, cards: 24 };
/** More cards than this blink behind one another. */
const MOST_PAIRS = 60;

/** The first cards make the most difference. */
export const caveSize = (cards: number) => SIZE.empty + (SIZE.full - SIZE.empty) * Math.min(1, cards / SIZE.cards) ** 0.7;

/**
 * The way down into the cave, in the cave's own measurements: x points out of its opening. Where the ground opens and where it
 * closes again under the rock, half its width, and from where on it is `deep`.
 */
const DEN = { from: 0.72, to: -1.2, half: 0.8, round: 0.55, back: 0.4, level: -0.35, deep: 0.36 };
/** What is below the ground is this much larger than the hole, whose edge is uneven, so no gap shows between them. */
const WIDER = 1.18;
/** Half as wide as the hole in the ground is at this place. The shader of the ground does the same. */
export function denHalf(x: number, size = 1): number {
  const end = Math.max(0, (x - (DEN.from - DEN.round)) / DEN.round, (DEN.to + DEN.back - x) / DEN.back) / size;
  return end >= 1 ? 0 : DEN.half * size * Math.sqrt(1 - end * end);
}
/** How far down the floor is in the middle. It falls behind the opening, is level where the animals sit, and comes up again behind them. */
export function denFloor(x: number): number {
  const share = Math.min(1, Math.max(0, (DEN.from - x) / (DEN.from - DEN.level)));
  const closes = Math.min(1, Math.max(0, (x - DEN.to) / DEN.back));
  return -DEN.deep * share * share * (3 - 2 * share) * Math.sqrt(closes);
}

/** Cuts the hole into the painted ground. `uDen` is where the cave is and how far it is turned; `uDenSize` is 0 while there is no hole. */
export const denShader = /* glsl */ `
uniform vec3 uDen;
uniform float uDenSize;
/** 0 in the middle of the hole and 1 at its uneven edge. */
float denAt(vec2 ground) {
  if (uDenSize <= 0.0) {
    return 9.0;
  }
  vec2 from = (ground - uDen.xy) / uDenSize;
  vec2 at = vec2(from.x * cos(uDen.z) - from.y * sin(uDen.z), from.x * sin(uDen.z) + from.y * cos(uDen.z));
  float end = max(0.0, max((at.x - ${(DEN.from - DEN.round).toFixed(3)}) / ${DEN.round.toFixed(3)}, (${(DEN.to + DEN.back).toFixed(3)} - at.x) / ${DEN.back.toFixed(3)}));
  float rough = (soilNoise(at * 3.0 + 20.0) - 0.5) * 0.24;
  return length(vec2(end, at.y / ${DEN.half.toFixed(3)})) + rough;
}
`;

/** The floor and the walls below the ground: earth at the opening, and no light further in. */
export function createDen(soil: Biome["soil"]) {
  const [steps, parts] = [40, 18];
  const [positions, colors, faces]: number[][] = [[], [], []];
  const [earth, damp, dark] = [soil.earth, soil.damp, "#0f0b09"].map((shade) => new Color(shade));
  const [front, end] = [DEN.from + DEN.round * (WIDER - 1), DEN.to - DEN.back * (WIDER - 1)];
  for (let step = 0; step <= steps; step += 1) {
    const x = front + (end - front) * (step / steps);
    for (let part = 0; part <= parts; part += 1) {
      const across = (part / parts) * 2 - 1;
      const rough = (hash(step, part) - 0.5) * 0.05 * (1 - across ** 8);
      const y = Math.min(-0.015, denFloor(x) * (1 - across ** 6) + rough);
      positions.push(x, y, across * denHalf(x, WIDER));
      const inside = Math.min(1, Math.max(0, (0.6 - x) / 0.6));
      const shade = earth.clone().lerp(damp, Math.min(1, -y * 3 + rough * 6)).lerp(dark, inside * inside * (3 - 2 * inside));
      colors.push(shade.r, shade.g, shade.b);
      if (step < steps && part < parts) {
        const here = step * (parts + 1) + part;
        faces.push(here, here + parts + 1, here + 1, here + 1, here + parts + 1, here + parts + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide });
  const den = new Mesh(geometry, material);
  den.name = "den";
  den.receiveShadow = true;
  return {
    den,
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}

/**
 * Where the animals sit: in rows one behind the other and each a little higher, the first ones in the middle. All of them look out
 * above the ground, for whoever stands before the cave, and below the upper edge of its opening, for whoever looks down on it.
 */
const ROWS = { front: 0.34, back: -0.3, step: 0.13, rise: 0.075, low: 0.2 };
/** Where each pair of eyes looks out of the dark. */
export function eyePairs(cards: number): Array<{ x: number; y: number; z: number }> {
  const pairs = Math.min(cards, MOST_PAIRS);
  const columns = Math.max(1, Math.min(10, Math.ceil(Math.sqrt(pairs * 2))));
  const rows = Math.ceil(pairs / columns);
  const across = Math.min(0.29, 1.24 / Math.max(1, columns - 1));
  const back = Math.min(ROWS.step, (ROWS.front - ROWS.back) / Math.max(1, rows - 1));
  return Array.from({ length: pairs }, (_, pair) => {
    const row = Math.floor(pair / columns);
    const inRow = Math.min(columns, pairs - row * columns);
    const jolt = ((pair * 7) % 5) / 5 - 0.4;
    // Every other row looks through the gaps of the one before it.
    const shift = rows > 1 && inRow === columns ? (row % 2 ? 0.25 : -0.25) : 0;
    const x = ROWS.front - row * back;
    return { x, y: ROWS.low + row * ROWS.rise + jolt * 0.04, z: ((pair % columns) - (inRow - 1) / 2 + shift) * across * 0.94 };
  });
}

/** The head of somebody who sits in the dark: hardly to be seen, but there. It looks to +x. */
function headShape(): BufferGeometry {
  const parts = [
    new SphereGeometry(0.085, 12, 9).scale(0.9, 0.95, 1),
    new SphereGeometry(0.045, 8, 6).scale(1.2, 0.8, 1).translate(0.075, -0.03, 0),
    new SphereGeometry(0.13, 10, 8).scale(0.9, 1, 0.95).translate(-0.06, -0.15, 0),
    ...[-1, 1].map((side) => new ConeGeometry(0.03, 0.075, 6).rotateX(side * 0.35).translate(-0.01, 0.09, side * 0.055))
  ];
  const head = mergeGeometries(parts.map((part) => part.toNonIndexed()));
  parts.forEach((part) => part.dispose());
  return head;
}

/** Whether this pair is just closing its eyes, each in its own rhythm. */
const openness = (pair: number, now: number) => (Math.abs(((now / 1000 + pair * 1.37) % (3.1 + ((pair * 0.43) % 3))) - 0.12) < 0.12 ? 0.1 : 1);

/** Everybody in the dark of a cave, in two draw calls: their eyes, and what they belong to. */
export function createEyes(cave: Object3D) {
  const [shape, material] = [new SphereGeometry(0.024, 10, 8), new MeshBasicMaterial({ color: "#ffd873", toneMapped: false })];
  const eyes = new InstancedMesh(shape, material, MOST_PAIRS * 2);
  eyes.name = "eyes";
  eyes.count = 0;
  eyes.frustumCulled = false;
  const [headGeometry, fur] = [headShape(), new MeshBasicMaterial({ color: "#2b211b" })];
  const heads = new InstancedMesh(headGeometry, fur, MOST_PAIRS);
  heads.name = "heads";
  heads.count = 0;
  heads.frustumCulled = false;
  cave.add(heads, eyes);
  const place = new Object3D();
  let [shown, pairs] = [0, eyePairs(0)];
  return {
    /** `size` is that of the cave; the eyes grow less than the cave does. */
    look(cards: number, size: number, now: number, still: boolean) {
      if (cards !== shown) {
        [shown, pairs] = [cards, eyePairs(cards)];
      }
      eyes.count = pairs.length * 2;
      heads.count = pairs.length;
      const own = size ** -0.6;
      pairs.forEach(({ x, y, z }, pair) => {
        place.position.set(x, y, z);
        place.scale.setScalar(own);
        place.updateMatrix();
        heads.setMatrixAt(pair, place.matrix);
        for (const side of [0, 1]) {
          place.position.set(x + 0.07 * own, y + 0.015 * own, z + (side ? 0.036 : -0.036) * own);
          place.scale.set(own, own * (still ? 1 : openness(pair, now)), own);
          place.updateMatrix();
          eyes.setMatrixAt(pair * 2 + side, place.matrix);
        }
      });
      heads.instanceMatrix.needsUpdate = true;
      eyes.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      eyes.dispose();
      heads.dispose();
      headGeometry.dispose();
      fur.dispose();
      shape.dispose();
      material.dispose();
    }
  };
}
