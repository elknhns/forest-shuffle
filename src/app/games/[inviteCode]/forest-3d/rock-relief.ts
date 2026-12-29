import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three";

import { hash } from "./hash";
import { smooth } from "./camera";

const SIZE = 256;
/** Slopes are this much steeper than the heights say. */
const STEEP = 9;

const around = (value: number, size: number) => ((value % size) + size) % size;

/** One number for every cell, thrown once instead of for every pixel. */
const dice = (cells: number, seed: number) => Float64Array.from({ length: cells }, (_, cell) => hash(cell, seed));

/** Broken stone: every block is one flat face with a height and a tilt of its own, so sharp steps remain where two of them meet. */
function blocks(columns: number, rows: number, seed: number) {
  const [across, along, high, tiltX, tiltY] = [0, 1, 2, 3, 4].map((die) => dice(columns * rows, seed + die));
  return (x: number, y: number): number => {
    const [column, row] = [Math.floor(x * columns), Math.floor(y * rows)];
    let [nearest, second, height] = [Infinity, Infinity, 0];
    for (let i = column - 1; i <= column + 1; i += 1) {
      for (let j = row - 1; j <= row + 1; j += 1) {
        const block = around(i, columns) + around(j, rows) * columns;
        const [dx, dy] = [x * columns - i - across[block], y * rows - j - along[block]];
        // Corners instead of curves: the way around a corner counts, not the straight one.
        const away = Math.abs(dx) + Math.abs(dy) + Math.max(Math.abs(dx), Math.abs(dy)) * 0.6;
        if (away < nearest) {
          [second, nearest] = [nearest, away];
          height = high[block] * 0.5 + (tiltX[block] - 0.5) * dx * 1.5 + (tiltY[block] - 0.6) * dy * 1.7;
        } else if (away < second) {
          second = away;
        }
      }
    }
    return height - 0.14 * (1 - Math.min(1, (second - nearest) / 0.12));
  };
}

/** Soft noise that fits together at the edges. */
function grain(cells: number, seed: number) {
  const thrown = dice(cells * cells, seed);
  return (x: number, y: number): number => {
    const [column, row] = [Math.floor(x * cells), Math.floor(y * cells)];
    const [right, up] = [smooth(x * cells - column), smooth(y * cells - row)];
    const at = (i: number, j: number) => thrown[around(i, cells) + around(j, cells) * cells];
    const low = at(column, row) * (1 - right) + at(column + 1, row) * right;
    const high = at(column, row + 1) * (1 - right) + at(column + 1, row + 1) * right;
    return low * (1 - up) + high * up - 0.5;
  };
}

/** The relief of rough stone: the normal in red, green and blue, the height in alpha. It repeats without a seam. */
export function reliefPixels(size = SIZE): Uint8Array {
  // The blocks are wider than high, like the layers of the cliff.
  const [large, small] = [blocks(4, 7, 70), blocks(11, 17, 80)];
  // They are frayed a little, or their edges would be straight lines.
  const [bendX, bendY, frayX, frayY] = [grain(14, 91), grain(14, 92), grain(45, 95), grain(45, 96)];
  const [coarse, medium, fine] = [grain(20, 97), grain(42, 93), grain(90, 94)];
  const heights = Float32Array.from({ length: size * size }, (_, index) => {
    const [x, y] = [(index % size) / size, Math.floor(index / size) / size];
    const [frayedX, frayedY] = [x + bendX(x, y) * 0.03 + frayX(x, y) * 0.012, y + bendY(x, y) * 0.03 + frayY(x, y) * 0.012];
    return large(frayedX, frayedY) * 0.5 + small(frayedX, frayedY) * 0.26 + coarse(x, y) * 0.16 + medium(x, y) * 0.13 + fine(x, y) * 0.12;
  });
  const at = (x: number, y: number) => heights[around(x, size) + around(y, size) * size];
  const [lowest, highest] = heights.reduce(([low, high], height) => [Math.min(low, height), Math.max(high, height)], [Infinity, -Infinity]);
  const pixels = new Uint8Array(size * size * 4);
  heights.forEach((height, index) => {
    const [x, y] = [index % size, Math.floor(index / size)];
    const slope = [(at(x - 1, y) - at(x + 1, y)) * STEEP * (size / SIZE) * 0.5, (at(x, y - 1) - at(x, y + 1)) * STEEP * (size / SIZE) * 0.5];
    const length = Math.hypot(...slope, 1);
    pixels.set([...slope, 1].map((part) => Math.round((part / length) * 127 + 128)), index * 4);
    pixels[index * 4 + 3] = Math.round(((height - lowest) / (highest - lowest)) * 255);
  });
  return pixels;
}

let relief: DataTexture | null = null;
/** One texture for every cliff. It is computed here, so nothing has to be loaded. */
export function rockRelief(): DataTexture {
  if (!relief) {
    relief = new DataTexture(reliefPixels(), SIZE, SIZE, RGBAFormat);
    relief.wrapS = RepeatWrapping;
    relief.wrapT = RepeatWrapping;
    relief.magFilter = LinearFilter;
    // From afar the relief evens out instead of flickering.
    relief.minFilter = LinearMipmapLinearFilter;
    relief.generateMipmaps = true;
    relief.anisotropy = 4;
    relief.needsUpdate = true;
  }
  return relief;
}
