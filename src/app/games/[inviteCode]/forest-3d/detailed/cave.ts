import { Vector3, type BufferGeometry, type Color } from "three";

import type { Detail } from "./catalog";
import { cutAtGround, finish, noise, sculpt, simplified, smoothstep, type Bone, type Point } from "./sculpt";
import { blend, rod, tint } from "./surface";
import { foliage, leafShapes, randomizer, UP } from "./tree-kit";

const [stone, shade] = ["#9a948a", "#6d6862"];

/** The height of the middle of the opening, and how much wider than high it is. */
const [OPENING, WIDE] = [0.36, 1.2];

/** A ring of boulders around the opening, seen from the front. */
const arch = (x: number, radius: number, thick: number, count: number): Bone[] =>
  Array.from({ length: count }, (_, index) => {
    const at = (step: number): Point => {
      const angle = (step / count) * Math.PI * 1.1 - 0.05 * Math.PI;
      return [x + Math.sin(step * 2.3) * 0.09, OPENING + Math.sin(angle) * radius, Math.cos(angle) * radius * WIDE];
    };
    const swell = thick * (0.88 + ((index * 5) % 4) * 0.09);
    return { from: at(index), to: at(index + 0.8), radius: [swell, swell * 0.92], color: index % 2 ? stone : shade, blend: 0.09 };
  });

/** A rocky hill with a dark opening that faces +x. What is inside stays secret. */
export async function cave(detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const bones: Bone[] = [
    ...arch(0.55, 1.1, 0.33, 9),
    ...arch(-0.05, 1.2, 0.42, 8),
    // The back wall stands far behind the opening: the ground goes down below it, and there everybody sits.
    { from: [-1.4, 0.66, -0.5], to: [-1.4, 0.7, 0.55], radius: [0.8, 0.77], color: shade, blend: 0.15 },
    { from: [-0.7, 0.35, 1.18], to: [-1.05, 0.3, 1.0], radius: [0.44, 0.5], color: stone, blend: 0.15 },
    { from: [-0.7, 0.35, -1.18], to: [-1.05, 0.3, -1.0], radius: [0.44, 0.5], color: shade, blend: 0.15 },
    // Between the back wall and the arch, or the sky would be seen through the cave.
    { from: [-0.85, 0.98, 1.08], to: [-1.1, 0.95, 0.8], radius: [0.42, 0.44], color: stone, blend: 0.15 },
    { from: [-0.85, 0.98, -1.08], to: [-1.1, 0.95, -0.8], radius: [0.42, 0.44], color: shade, blend: 0.15 },
    { from: [-0.5, 1.6, -0.35], to: [-0.75, 1.55, 0.45], radius: [0.52, 0.46], color: stone, blend: 0.15 },
    { from: [0.2, 0.1, 1.6], to: [-0.4, 0.15, 1.5], radius: [0.38, 0.45], color: stone, blend: 0.1 },
    { from: [0.0, 0.1, -1.6], to: [-0.6, 0.2, -1.4], radius: [0.42, 0.5], color: shade, blend: 0.1 },
    // Loose boulders beside the entrance.
    { from: [1.1, 0.05, 1.3], to: [1.15, 0.08, 1.42], radius: [0.24, 0.2], color: stone, blend: 0.02 },
    { from: [1.15, 0.03, -1.3], to: [1.07, 0.05, -1.42], radius: [0.17, 0.2], color: shade, blend: 0.02 }
  ];
  const inside = (x: number, y: number, z: number) => smoothstep(1.12, 0.82, Math.hypot(Math.max(0, y - OPENING), z / WIDE)) * smoothstep(0.62, 0.2, x) * smoothstep(-1.1, -0.8, x);
  const rock = sculpt(bones, near ? 0.0365 : 0.05, (color, [x, y, z], [, ny]) => {
    const layer = noise(x * 2.5 + 20, y * 9 + 20, z * 2.5 + 20) * 0.6 + noise(x * 14 + 40, y * 14 + 40, z * 14 + 40) * 0.4;
    color.lerp(tint("#4c4844"), smoothstep(0.5, 0.75, layer) * 0.6).lerp(tint("#c9c1b2"), smoothstep(0.52, 0.25, layer) * 0.4);
    const mossy = smoothstep(0.35, 0.85, ny) * smoothstep(0.35, 0.6, noise(x * 3 + 7, y * 3 + 7, z * 3 + 7) + ny * 0.15);
    color.lerp(blend("#5b7a33", "#8faa4a", noise(x * 20 + 30, y * 20, z * 20 + 30)), mossy * 0.95);
    color.lerp(tint("#0d0b0c"), inside(x, y, z) * 0.97);
  });
  // Cracks and ledges: the skin moves in and out a little.
  const [position, normal] = [rock.getAttribute("position"), rock.getAttribute("normal")];
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const [x, y, z] = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)];
    const push = (noise(x * 3.2 + 20, y * 5 + 20, z * 3.2 + 20) - 0.5) * 0.2 + (noise(x * 9 + 20, y * 9 + 20, z * 9 + 20) - 0.5) * 0.06;
    position.setXYZ(vertex, x + normal.getX(vertex) * push, y + normal.getY(vertex) * push, z + normal.getZ(vertex) * push);
  }
  rock.computeVertexNormals();
  const skin = cutAtGround(rock);

  const drips = [[-0.36, 0.2], [-0.16, 0.12], [0.06, 0.26], [0.27, 0.15], [0.42, 0.1]].map(([z, length]) => {
    const top = OPENING + 0.86 - z * z * 0.5;
    return rod([[0.5, top, z], [0.51, top - length * 0.6, z], [0.5, top - length, z]], 0.045, tint("#7c766d"), near, 0.95);
  });

  // Ivy over the edge and grass at the foot.
  const random = randomizer(12);
  const leaves = foliage();
  const ivy = (color: Color, at: Vector3, out: Vector3) => leaves.add(at, new Vector3(0.2, -1, (random() - 0.5) * 0.8), out, out, 0.1 + random() * 0.05, color, near ? leafShapes.heart : leafShapes.simple);
  for (let strand = 0; strand < 9; strand += 1) {
    const angle = 0.55 + (strand / 8) * 2.1;
    const drop = 0.25 + random() * 0.45;
    for (let leaf = 0; leaf < (near ? 16 : 7); leaf += 1) {
      const t = leaf / (near ? 15 : 6);
      const [y, z] = [OPENING + Math.sin(angle) * 1.36 - t * drop, Math.cos(angle) * 1.6 + Math.sin(t * 5 + strand) * 0.05];
      ivy(blend("#3f6b2c", "#7fa945", random()), new Vector3(0.7 + Math.sin(t * Math.PI) * 0.2, y, z), new Vector3(0.9, 0.4, (random() - 0.5) * 0.5).normalize());
    }
  }
  for (let blade = 0; blade < (near ? 150 : 60); blade += 1) {
    const angle = random() * Math.PI * 2;
    if (Math.cos(angle) > 0.75) {
      continue;
    }
    const at = new Vector3(Math.cos(angle) * 1.45 - 0.25, 0, Math.sin(angle) * 1.95);
    leaves.add(at, UP.clone().add(new Vector3(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.7)), new Vector3(Math.cos(angle), 0, Math.sin(angle)), UP, 0.18 + random() * 0.16, blend("#6f8a3c", "#a9b85a", random()), [[0, 0], [0.05, 0.3], [0, 1], [-0.05, 0.3]]);
  }
  return finish([near ? skin : await simplified(skin, 0.3), ...drips, leaves.geometry()]);
}
