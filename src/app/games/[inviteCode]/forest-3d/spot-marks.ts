import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry } from "three";

import { placeOf } from "../../../../game/engine/forest-spots";
import { asPrinted } from "./card-picture";

/** Golden rings where a tree may be planted; the chosen one is filled. They lie on the ground of one island. */
export function createSpotMarks() {
  const group = new Group();
  group.name = "marks";
  const ring = new RingGeometry(1.05, 1.32, 40).rotateX(-Math.PI / 2);
  const disc = new CircleGeometry(1.05, 40).rotateX(-Math.PI / 2);
  const line = new MeshBasicMaterial({ ...asPrinted, color: "#f4bb3a", transparent: true, opacity: 0.95, depthWrite: false });
  const fill = new MeshBasicMaterial({ ...asPrinted, color: "#ffe08a", transparent: true, opacity: 0.7, depthWrite: false });
  return {
    group,
    show(spots: number[], chosen: number | null) {
      group.clear();
      for (const spot of spots) {
        const [x, z] = placeOf(spot);
        const mark = new Group();
        mark.name = `mark-${spot}`;
        mark.position.set(x, 0.06, z);
        mark.add(new Mesh(ring, line));
        if (spot === chosen) {
          mark.add(new Mesh(disc, fill));
          mark.scale.setScalar(1.2);
        }
        group.add(mark);
      }
    },
    dispose() {
      [ring, disc, line, fill].forEach((part) => part.dispose());
    }
  };
}
