import { Float32BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { placeInNest, TOAD_NEST } from "../../../../game/engine/forest-layout";
import { boulder } from "./rocks";
import { blend } from "./detailed/surface";
import { noiseAt } from "./soil-noise";

/** Two flat stones before a trunk: one for each of the two toads that may live there. */
export function nestShape(): BufferGeometry {
  const stones = Array.from({ length: TOAD_NEST.stones }, (_, index) => {
    const stone = boulder(index + 4);
    const [x, , z] = placeInNest(index);
    const position = stone.getAttribute("position");
    const colors: number[] = [];
    const high = TOAD_NEST.height;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const [atX, atY, atZ] = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)];
      // The top is worn flat, so that somebody can sit on it.
      position.setXYZ(vertex, atX * 0.3, Math.min(high, atY * high * 1.5), atZ * 0.28);
      colors.push(...blend("#8f8a80", "#b9b3a6", noiseAt(atX * 2 + 5, atZ * 2 + 5)).lerp(blend("#5f7a35", "#7f9a48", 0.5), atY < -0.1 ? 0.55 : 0).toArray());
    }
    stone.setAttribute("color", new Float32BufferAttribute(colors, 3));
    stone.rotateY(index * 1.9).translate(x, 0, z);
    stone.computeVertexNormals();
    return stone;
  });
  return mergeGeometries(stones)!;
}
