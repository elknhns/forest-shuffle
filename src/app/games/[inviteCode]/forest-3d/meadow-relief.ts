import { BufferAttribute, PlaneGeometry, type Color } from "three";

import { ease, STREAM, type Ground } from "./meadow-land";

/** The meadow reaches this far from its middle; further out the squares of its net are larger. */
export const REACH = 250;
const NEAR = 78;
/** Deeper than any cave or hole. */
const SUNK = 2;
const spaced = (share: number) => NEAR * share + (REACH - NEAR) * share ** 5;

/** Looks at the land once, at the corners of a net, because that takes a while. Everything else asks the net. */
export function reliefOf(land: (x: number, z: number) => Ground, squares: number) {
  const line = squares + 1;
  const axis = Float32Array.from({ length: line }, (_, index) => spaced((index / squares) * 2 - 1));
  const [y, edge, stream] = [0, 1, 2].map(() => new Float32Array(line * line));
  const owner = new Uint8Array(line * line);
  for (let row = 0; row < line; row += 1) {
    for (let column = 0; column < line; column += 1) {
      const [at, corner] = [land(axis[column], axis[row]), row * line + column];
      y[corner] = at.y;
      edge[corner] = at.edge;
      stream[corner] = Math.min(99, at.stream);
      owner[corner] = Math.max(0, at.owner);
    }
  }
  /** The square that a coordinate lies in, and how far into it. */
  function squareOf(value: number): [index: number, part: number] {
    let [low, high] = [0, squares - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      [low, high] = axis[middle] <= value ? [middle, high] : [low, middle - 1];
    }
    return [low, Math.min(1, Math.max(0, (value - axis[low]) / (axis[low + 1] - axis[low])))];
  }
  return {
    at(x: number, z: number): Ground {
      const [[column, right], [row, down]] = [squareOf(x), squareOf(z)];
      const corner = row * line + column;
      const mix = (all: Float32Array) => (all[corner] * (1 - right) + all[corner + 1] * right) * (1 - down) + (all[corner + line] * (1 - right) + all[corner + line + 1] * right) * down;
      return { y: mix(y), edge: mix(edge), stream: mix(stream), owner: owner[corner + (right > 0.5 ? 1 : 0) + (down > 0.5 ? line : 0)] };
    },
    /** The net itself, with the three `tones` of whoever owns each corner; the last ones belong to the clearing. Below the land of a player it sinks, out of the way of everything that is dug there. */
    geometry(tones: Color[][]): PlaneGeometry {
      const geometry = new PlaneGeometry(2, 2, squares, squares).rotateX(-Math.PI / 2);
      const position = geometry.getAttribute("position");
      const colors = [0, 1, 2].map(() => new Float32Array(position.count * 3));
      for (let corner = 0; corner < position.count; corner += 1) {
        const sunk = owner[corner] < tones.length - 1 ? SUNK * ease((-edge[corner] - 0.6) / 1.2) : 0;
        position.setXYZ(corner, axis[corner % line], y[corner] - sunk, axis[Math.floor(corner / line)]);
        colors.forEach((list, tone) => tones[owner[corner]][tone].toArray(list, corner * 3));
      }
      ["low", "high", "ears"].forEach((name, tone) => geometry.setAttribute(name, new BufferAttribute(colors[tone], 3)));
      geometry.setAttribute("bank", new BufferAttribute(stream.map((away) => away - STREAM * 0.6), 1));
      geometry.computeVertexNormals();
      return geometry;
    }
  };
}
export type Relief = ReturnType<typeof reliefOf>;
