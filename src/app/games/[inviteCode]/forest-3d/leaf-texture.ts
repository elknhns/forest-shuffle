import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat } from "three";

import { veins } from "./detailed/leaf-blade";
import { hash } from "./hash";

/** Pixels along each side of one leaf. */
const SIZE = 192;
/** The part of a leaf's own map that is drawn: it reaches from the stem at [0, 0] to the tip at [0, 1], and lobes stick out. */
const MAP = { across: 1.32, along: 1.24, below: 0.1 };

const bump = (away: number, width: number) => Math.exp(-((away / width) ** 2));
/** Distance to the nearest line of a row that repeats every `gap`. */
const toLine = (at: number, gap: number) => Math.abs(at / gap - Math.round(at / gap)) * gap;
const smooth = (value: number) => value * value * (3 - 2 * value);
function noise(x: number, y: number): number {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [right, up] = [smooth(x - column), smooth(y - row)];
  const low = hash(column, row) * (1 - right) + hash(column + 1, row) * right;
  const high = hash(column, row + 1) * (1 - right) + hash(column + 1, row + 1) * right;
  return low * (1 - up) + high * up;
}

/** Thin veins that join the others to a net: strongest where two neighbouring values of a noise meet. */
const net = (u: number, v: number) => bump(Math.abs(noise(u * 34 + 60, v * 34 + 60) - 0.5), 0.075) * 0.6 + bump(Math.abs(noise(u * 21 + 20, v * 21 + 90) - 0.5), 0.05) * 0.5;

/** `high` is the height of the surface, `light` how bright it is, and `warm` how much it leans towards yellow. */
type Spot = { high: number; light: number; warm: number };

/** One strong vein with others at its sides, on the map of that vein. */
function feathered(across: number, along: number, gap: number, side: number): { main: number; sides: number } {
  const out = Math.abs(across);
  // They leave the middle in turns, once on the left and once on the right, and bend towards the tip.
  const row = along - out * (0.62 + out * 0.5) + (side > 0 ? gap / 2 : 0);
  return { main: bump(out, 0.017 * (1.25 - along * 0.7)), sides: bump(toLine(row, gap), 0.0085) * Math.max(0, 1 - out * 1.5) };
}

function blade(u: number, v: number, main: number, sides: number): Spot {
  const [fine, blotch] = [net(u, v), noise(u * 7 + 11, v * 7 + 31) * 0.65 + noise(u * 17 + 40, v * 17 + 7) * 0.35];
  const vein = Math.min(1, main + sides * 0.75);
  // Turned, so that the squares of the noise do not show.
  const spots = smooth(Math.min(1, Math.max(0, (noise(u * 19 + v * 13 + 80, v * 19 - u * 13 + 55) * 0.7 + noise(u * 47 - v * 21 + 90, v * 47 + u * 21 + 40) * 0.3 - 0.76) * 7)));
  return { high: -vein * 0.02 - fine * 0.004 + blotch * 0.012, light: 0.86 + blotch * 0.3 + vein * 0.42 - fine * 0.1 - spots * 0.3, warm: 0.3 + vein * 0.55 + (blotch - 0.5) * 0.5 + spots * 0.4 };
}

/** The directions of the strong veins in a leaf with lobes, from straight ahead to the sides. */
const FINGERS = [0, 0.86, 1.52].flatMap((turn) => (turn === 0 ? [0] : [turn, -turn]));

const drawn: Record<keyof typeof veins, (u: number, v: number) => Spot> = {
  feathered(u, v) {
    const { main, sides } = feathered(u, v, 0.125, Math.sign(u));
    return blade(u, v, main, sides);
  },
  fingered(u, v) {
    const [turn] = [...FINGERS].sort((a, b) => Math.abs(Math.atan2(u, v) - a) - Math.abs(Math.atan2(u, v) - b));
    const [along, across] = [u * Math.sin(turn) + v * Math.cos(turn), u * Math.cos(turn) - v * Math.sin(turn)];
    const { main, sides } = feathered(across, along, 0.15, Math.sign(across));
    return blade(u, v, along > 0 ? main : 0, sides * 0.8);
  },
  needled(u, v) {
    const out = Math.abs(u);
    const row = v - out * 0.95 + (u > 0 ? 0.021 : 0) + (noise(v * 30 + 5, u > 0 ? 3 : 9) - 0.5) * 0.02;
    const needle = bump(toLine(row, 0.042), 0.0125);
    const twig = bump(out, 0.016);
    const blotch = noise(u * 9 + 3, v * 9 + 8);
    return { high: needle * 0.016 + twig * 0.02, light: 0.42 + needle * 1.05 + blotch * 0.2 - twig * 0.35, warm: 0.35 + twig * 0.6 + (blotch - 0.5) * 0.3 };
  }
};

/**
 * The surface of all kinds of leaves, drawn once: red is how bright a place is, green and blue how it leans, and alpha
 * how yellow it is. On average each kind changes nothing, so a tree keeps its colours when its leaves are far away.
 */
export function drawLeaves(): DataArrayTexture {
  const kinds = Object.keys(veins) as Array<keyof typeof veins>;
  const data = new Uint8Array(SIZE * SIZE * 4 * kinds.length);
  const place = (pixel: number, whole: number) => ((pixel + 0.5) / SIZE) * whole;
  kinds.forEach((kind) => {
    const spots = Array.from({ length: SIZE * SIZE }, (_, index) => drawn[kind](place(index % SIZE, MAP.across) - MAP.across / 2, place(Math.floor(index / SIZE), MAP.along) - MAP.below));
    const average = (valueOf: (spot: Spot) => number) => spots.reduce((sum, spot) => sum + valueOf(spot), 0) / spots.length;
    const [light, warm] = [average((spot) => spot.light), average((spot) => spot.warm)];
    const highAt = (column: number, row: number) => spots[Math.min(SIZE - 1, Math.max(0, row)) * SIZE + Math.min(SIZE - 1, Math.max(0, column))].high;
    const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);
    spots.forEach((spot, index) => {
      const [column, row] = [index % SIZE, Math.floor(index / SIZE)];
      const [right, up] = [((highAt(column + 1, row) - highAt(column - 1, row)) * SIZE) / (2 * MAP.across), ((highAt(column, row + 1) - highAt(column, row - 1)) * SIZE) / (2 * MAP.along)];
      data.set([byte((spot.light / light) * 0.5), byte(0.5 + right * 0.4), byte(0.5 + up * 0.4), byte(0.5 + (spot.warm - warm) * 0.5)], ((veins[kind] - 1) * SIZE * SIZE + index) * 4);
    });
  });
  const texture = new DataArrayTexture(data, SIZE, SIZE, kinds.length);
  texture.format = RGBAFormat;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Goes before `main` of a fragment shader that has `uPhotos`. `at` is the place on the leaf, and `kind` the number of its veins. */
export const leafShader = /* glsl */ `
uniform sampler2DArray uLeaves;
void paintLeaf(inout vec3 color, inout vec3 leaning, vec2 at, float kind, vec3 from, float share) {
  vec4 seen = texture(uLeaves, vec3(at.x / ${MAP.across} + 0.5, (at.y + ${MAP.below}) / ${MAP.along}, kind - 1.0));
  color *= mix(vec3(1.0), 2.0 * seen.r * mix(vec3(0.84, 0.97, 1.2), vec3(1.16, 1.03, 0.8), seen.a), share);
  // Which way the leaf runs through the picture tells which way its veins lean.
  vec3 right = dFdx(from);
  vec3 up = dFdy(from);
  vec2 rightAt = dFdx(at);
  vec2 upAt = dFdy(at);
  vec3 flatSide = cross(right, up);
  vec3 across = cross(up, flatSide) * rightAt.x + cross(flatSide, right) * upAt.x;
  vec3 along = cross(up, flatSide) * rightAt.y + cross(flatSide, right) * upAt.y;
  float size = max(dot(across, across), dot(along, along));
  if (size > 0.0) {
    leaning = normalize(leaning - (across * (seen.g - 0.5) + along * (seen.b - 0.5)) * inversesqrt(size) * 2.2 * share);
  }
}
`;
