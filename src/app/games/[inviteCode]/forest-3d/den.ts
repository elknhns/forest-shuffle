import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry } from "three";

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
/** How far down the floor is in the middle. It falls behind the opening, is level further in, and comes up again behind them. */
export function denFloor(x: number): number {
  const share = Math.min(1, Math.max(0, (DEN.from - x) / (DEN.from - DEN.level)));
  const closes = Math.min(1, Math.max(0, (x - DEN.to) / DEN.back));
  return -DEN.deep * share * share * (3 - 2 * share) * Math.sqrt(closes);
}

/** How much of any light is left at a place in the cave, in its own measurements: even the sun does not reach who sits in there. */
const caveLight = /* glsl */ `
float caveLight(vec3 at) {
  float within = 1.0 - smoothstep(0.92, 1.14, length(vec2(max(0.0, at.y - 0.36), at.z / 1.2)));
  float behind = (1.0 - smoothstep(0.1, 0.62, at.x)) * smoothstep(-1.5, -1.15, at.x);
  return 1.0 - within * behind;
}
`;
/** Darkens a finished colour, whatever it is lit by. */
const dim = (light: string) => `outgoingLight *= ${light};\n#include <opaque_fragment>`;

/** Keeps the inside of the cave dark on what the cave itself is made of. */
export function darkInside(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec3 vCave;\n${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCave = position;")}`;
    shader.fragmentShader = `varying vec3 vCave;\n${caveLight}${shader.fragmentShader.replace("#include <opaque_fragment>", dim("caveLight(vCave)"))}`;
  };
  return material;
}

/** Cuts the hole into the painted ground. `uDen` is where the cave is and how far it is turned; `uDenSize` is 0 while there is no hole. */
export const denShader = /* glsl */ `${caveLight}uniform vec3 uDen;
uniform float uDenSize;
/** A place on the ground in the measurements of the cave. */
vec2 inDen(vec2 ground) {
  vec2 from = (ground - uDen.xy) / uDenSize;
  return vec2(from.x * cos(uDen.z) - from.y * sin(uDen.z), from.x * sin(uDen.z) + from.y * cos(uDen.z));
}
/** 0 in the middle of the hole and 1 at its uneven edge. */
float denAt(vec2 ground) {
  if (uDenSize <= 0.0) {
    return 9.0;
  }
  vec2 at = inDen(ground);
  float end = max(0.0, max((at.x - ${(DEN.from - DEN.round).toFixed(3)}) / ${DEN.round.toFixed(3)}, (${(DEN.to + DEN.back).toFixed(3)} - at.x) / ${DEN.back.toFixed(3)}));
  float rough = (soilNoise(at * 3.0 + 20.0) - 0.5) * 0.24;
  return length(vec2(end, at.y / ${DEN.half.toFixed(3)})) + rough;
}
`;
/** The ground beside the hole is as dark as the cave around it. */
export const dimGround = dim("(uDenSize > 0.0 ? caveLight(vec3(inDen(vGround), 0.0).xzy) : 1.0)");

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
  const material = darkInside(new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide }));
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

/** The opening as the eyes fill it: half its width, its lowest and highest eyes, and how far inside those two are. */
const MOUTH = { half: 0.76, low: -0.02, high: 0.76, deep: -0.22, front: 0.08 };
/** Two pairs keep this distance while there is room, and a new one tries so many places. */
const [APART, TRIES] = [0.38, 90];
/**
 * Where each pair of eyes looks out of the dark: all over the opening, as if everybody had found a ledge of their own. The upper
 * ones are further in front, or its edge would hide them from whoever looks down on the cave. Nobody moves when another one comes.
 */
const places = Array.from({ length: MOST_PAIRS }).reduce<Array<{ x: number; y: number; z: number }>>((taken, _, pair) => {
  let best = { x: 0, y: 0, z: 0, room: -1 };
  for (let attempt = 0; attempt < TRIES && best.room < APART; attempt += 1) {
    // The first one looks out of the middle.
    const [across, up] = pair === 0 ? [0, 0.4] : [hash(pair + 3, attempt + 11) * 2 - 1, hash(attempt + 29, pair + 7)];
    // The opening is round at the top.
    const z = across * MOUTH.half * Math.sqrt(1 - (up * 0.86) ** 2);
    const [x, y] = [MOUTH.deep + (MOUTH.front - MOUTH.deep) * up, MOUTH.low + (MOUTH.high - MOUTH.low) * up];
    const room = Math.min(Infinity, ...taken.map((other) => Math.hypot(other.y - y, other.z - z)));
    if (room > best.room) {
      best = { x, y, z, room };
    }
  }
  return [...taken, { x: best.x, y: best.y, z: best.z }];
}, []);
export const eyePairs = (cards: number) => places.slice(0, cards);

/** Whether this pair is just closing its eyes, each in its own rhythm. */
const openness = (pair: number, now: number) => (Math.abs(((now / 1000 + pair * 1.37) % (3.1 + ((pair * 0.43) % 3))) - 0.12) < 0.12 ? 0.1 : 1);

/** Everybody in the dark of a cave, in one draw call: nothing but their eyes, so who it is stays a secret. */
export function createEyes(cave: Object3D) {
  const [shape, material] = [new SphereGeometry(0.024, 10, 8), new MeshBasicMaterial({ color: "#ffd873", toneMapped: false })];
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
      pairs.forEach(({ x, y, z }, pair) => {
        for (const side of [0, 1]) {
          place.position.set(x, y, z + (side ? 0.036 : -0.036) * own);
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
