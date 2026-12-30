import { BufferGeometry, CatmullRomCurve3, Color, Vector3 } from "three";

import { leafColors } from "../leaf-colors";
import type { Detail } from "./catalog";
import { finish, noise, smoothstep } from "./sculpt";
import { crownLeaves, inPerchSpace, leafShapes, lightShapes, limb, randomizer, trunkAndPerch, UP, type Bark } from "./tree-kit";
import { wooden } from "./wood";

const BRANCHES = 40;
const GRAIN = 0.45;

/** Unlike the other broadleaf trees, a birch is all thin twigs that hang from upright branches. */
export function birch(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(17);
  const trunkPoints = [[0, -0.05, 0], [0.05, 1, 0.02], [-0.04, 2.2, 0.05], [0.05, 3.3, -0.02], [0, 4.3, 0.02], [0.04, 5.1, 0]].map(([x, y, z]) => new Vector3(x, y, z));
  const stem = new CatmullRomCurve3(trunkPoints);

  const branches = Array.from({ length: BRANCHES }, (_, index) => {
    const share = index / (BRANCHES - 1);
    const angle = index * 2.4 + random() * 0.7;
    const start = stem.getPoint(0.5 + share * 0.49);
    // Widest a little below the middle, with a rounded top.
    const length = 0.24 + 0.98 * Math.sin(Math.PI * (0.3 + share * 0.68)) * (0.8 + random() * 0.4);
    const outward = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const at = (reach: number, rise: number) => start.clone().addScaledVector(outward, length * reach).addScaledVector(UP, length * rise);
    return { start, outward, points: [start, at(0.35, 0.36), at(0.72, 0.58), at(1.05, 0.5)] };
  });

  const [white, cream, black, twigColor] = ["#f3efe6", "#dccfb9", "#2b2624", "#5a4033"].map((color) => new Color(color));
  const bark: Bark = (point, angle, along) => {
    const color = white.clone().lerp(cream, noise(angle * 1.2, point.y * 1.6, 2.5) * 0.6);
    // Short horizontal lines, stretched around the trunk.
    const lines = noise(Math.cos(angle) * 2.2 + 9, point.y * 17, Math.sin(angle) * 2.2 + 9);
    color.lerp(black, smoothstep(0.68, 0.79, lines) * 0.85);
    // Dark, cracked bark at the foot and a dark patch below every branch.
    const cracks = noise(Math.cos(angle) * 5 + 9, point.y * 5, Math.sin(angle) * 5 + 9);
    color.lerp(black, smoothstep(0.8, 0, point.y) * smoothstep(0.3, 0.6, cracks) * 0.95);
    return color.lerp(twigColor, smoothstep(0.86, 1, along) * (point.y > 4 ? 1 : 0));
  };

  const pieces = trunkAndPerch(trunkPoints, 0.165, bark, GRAIN, detail, 0.14);
  const leaves = crownLeaves(detail, leafShapes.oval, lightShapes.oval, 1.6);
  const crownCenter = new Vector3(0, 3.7, 0);
  const [dark, light, gold] = [leafColors.birch.dark, leafColors.birch.light, leafColors.birch.accent].map((color) => new Color(color));
  const [twigCount, leafCount] = [12, 13];

  branches.forEach(({ points }, index) => {
    const curve = new CatmullRomCurve3(points);
    const thick = 0.034 * (1 - (index / BRANCHES) * 0.45);
    pieces.push(wooden(limb(points, (along) => thick * (1 - along * 0.8), near ? 12 : 4, near ? 7 : 3, (_, __, along) => cream.clone().lerp(twigColor, smoothstep(0.1, 0.5, along))), GRAIN));
    for (let twig = 0; twig < twigCount; twig += 1) {
      const from = curve.getPoint(0.2 + (twig / (twigCount - 1)) * 0.8);
      const side = new Vector3(random() - 0.5, 0, random() - 0.5).multiplyScalar(1.2);
      // Thin twigs give way to their own weight and hang down.
      const drop = 0.18 + random() * 0.5;
      const twigPoints = [[0, 0], [0.6, 0.03], [1, -drop * 0.45], [1.1, -drop]].map(([reach, rise]) => from.clone().addScaledVector(side, reach).addScaledVector(UP, rise));
      if (near && !inPerchSpace(twigPoints[3])) {
        pieces.push(limb(twigPoints, () => 0.005, 6, 3, () => twigColor));
      }
      const twigCurve = new CatmullRomCurve3(twigPoints);
      for (let leaf = 0; leaf < leafCount; leaf += 1) {
        const at = twigCurve.getPoint(0.1 + (leaf / (leafCount - 1)) * 0.9);
        const angle = random() * Math.PI * 2;
        const [size, tilt, tint, golden] = [0.115 + random() * 0.055, random(), random(), random()];
        if (inPerchSpace(at)) {
          continue;
        }
        const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
        const outward = at.clone().sub(crownCenter).multiply(new Vector3(1, 0.5, 1)).normalize().addScaledVector(UP, 0.45).normalize();
        const color = dark.clone().lerp(light, smoothstep(0.1, 1.2, Math.hypot(at.x, at.z)) * 0.55 + tint * 0.45);
        if (golden > 0.78) {
          color.lerp(gold, 0.45);
        }
        const hang = out.clone().multiplyScalar(0.55 + tilt * 0.5).addScaledVector(UP, -0.75);
        leaves.add((twig + leaf) % 5 < 2, at, hang, UP.clone().addScaledVector(out, 0.6), outward, size, color);
      }
    }
  });
  return finish([...pieces, ...leaves.geometries()]);
}
