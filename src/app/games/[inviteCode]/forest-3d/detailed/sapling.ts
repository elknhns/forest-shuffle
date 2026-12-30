import { BufferGeometry, CatmullRomCurve3, Color, Vector3 } from "three";

import type { Detail } from "./catalog";
import { finish, noise, smoothstep } from "./sculpt";
import { blend, turned } from "./surface";
import { foliage, leafShapes, limb, randomizer, UP } from "./tree-kit";

/** A young tree in a small heap of fresh soil. Its leaves are plain on purpose: nobody may know the species. */
export function sapling(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(29);
  const stemPoints = [[0, -0.03, 0], [0.025, 0.4, 0.01], [-0.02, 0.85, 0.015], [0.03, 1.3, -0.01], [0.01, 1.62, 0]].map(([x, y, z]) => new Vector3(x, y, z));
  const stem = new CatmullRomCurve3(stemPoints);
  const [bark, young] = [new Color("#7d6a4d"), new Color("#7f9a4a")];
  const wood = (point: Vector3) => bark.clone().lerp(young, smoothstep(0.5, 1.5, point.y)).multiplyScalar(0.85 + noise(point.x * 30 + 9, point.y * 14, point.z * 30 + 9) * 0.3);
  const heap = turned([[0, 0.085], [0.12, 0.075], [0.24, 0.035], [0.33, -0.02]], near ? 40 : 12, near ? 12 : 4, (angle, along) => blend("#4d3725", "#7a5b3e", noise(Math.cos(angle) * along * 9 + 20, 4, Math.sin(angle) * along * 9 + 20)), (angle, along) => {
    const lump = noise(Math.cos(angle) * along * 7 + 20, 9, Math.sin(angle) * along * 7 + 20) - 0.5;
    return [1 + lump * 0.3, lump * 0.035];
  });
  const pieces = [heap, limb(stemPoints, (along) => 0.03 * (1 - along * 0.75), near ? 40 : 8, near ? 10 : 4, wood)];

  const leaves = foliage("feathered");
  const leafAt = (at: Vector3, out: Vector3, size: number) => {
    const tone = random();
    const direction = out.clone().addScaledVector(UP, 0.1 - random() * 0.6);
    const facing = UP.clone().addScaledVector(out, 0.35);
    leaves.add(at, direction, facing, UP.clone().addScaledVector(out, 0.6).normalize(), size, blend("#4f8f2f", "#b4dd62", tone * 0.7 + at.y * 0.15), near ? leafShapes.oval : leafShapes.simple);
  };
  const twigs = 11;
  for (let index = 0; index < twigs; index += 1) {
    const share = index / (twigs - 1);
    const angle = index * 2.4 + 0.5;
    const start = stem.getPoint(0.42 + share * 0.54);
    const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    // The twig in front stays clear for whoever sits on it.
    const reach = 0.42 * (1 - share * 0.55);
    if (out.z > 0.6 && start.y < 1.35) {
      continue;
    }
    const points = [start, start.clone().addScaledVector(out, reach * 0.5).addScaledVector(UP, reach * 0.35), start.clone().addScaledVector(out, reach).addScaledVector(UP, reach * 0.5)];
    pieces.push(limb(points, (along) => 0.0105 * (1 - along * 0.7), near ? 10 : 3, near ? 6 : 3, wood));
    const twig = new CatmullRomCurve3(points);
    const count = near ? 9 : 6;
    for (let leaf = 0; leaf < count; leaf += 1) {
      const side = new Vector3(-out.z, 0, out.x).multiplyScalar(leaf % 2 ? 1 : -1);
      leafAt(twig.getPoint(0.25 + (leaf / (count - 1)) * 0.75), out.clone().multiplyScalar(leaf === count - 1 ? 1 : 0.45).add(side), (0.15 + random() * 0.06) * (near ? 1 : 1.25));
    }
  }
  for (let leaf = 0; leaf < 6; leaf += 1) {
    leafAt(stem.getPoint(0.97 + leaf * 0.005), new Vector3(Math.cos(leaf * 2.4), 0.7, Math.sin(leaf * 2.4)), 0.17);
  }
  const perch = [stem.getPoint(0.5), new Vector3(0.01, 0.94, 0.25), new Vector3(0.01, 1.0, 0.5), new Vector3(0.03, 1.06, 0.72)];
  pieces.push(limb(perch, (along) => 0.019 * (1 - along * 0.6), near ? 16 : 4, near ? 8 : 4, wood));
  leafAt(perch[3], new Vector3(0.3, 0.2, 1), 0.15);
  leafAt(perch[3], new Vector3(-0.8, 0.1, 0.8), 0.13);
  return finish([...pieces, leaves.geometry()]);
}
