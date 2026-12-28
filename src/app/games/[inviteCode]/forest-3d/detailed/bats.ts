import { Vector3, type BufferGeometry } from "three";

import { chain } from "./beast";
import type { Detail } from "./catalog";
import { bead, eyes, finish, fur, mirrored, noise, sculpt, simplified, skinFromSide, smoothstep, type Bone, type Point } from "./sculpt";
import { bend, blend, mix, sheet, tint } from "./surface";
import { limb } from "./tree-kit";

type Bat = {
  scale: number;
  coat: string;
  belly: string;
  /** Bare skin of the wings, and of the face. */
  wing: string;
  face: string;
  muzzle: number;
  ears: { length: number; width: number; apart: number; lean: number; color: string };
  /** The skin folds around the nose that give horseshoe bats their name. */
  noseLeaf?: string;
};

/** In flight, facing +x, with the wings spread. The points are for the wing on the +z side. */
const joints = {
  shoulder: [0.1, 0.42, 0.06],
  elbow: [-0.04, 0.44, 0.33],
  wrist: [0.17, 0.53, 0.58],
  /** Where the finger bones bend, and where they end. */
  third: [[0.2, 0.62, 0.88], [-0.03, 0.55, 1.13]],
  fourth: [[-0.03, 0.59, 0.8], [-0.25, 0.46, 0.89]],
  fifth: [[-0.08, 0.55, 0.58], [-0.31, 0.39, 0.53]],
  ankle: [-0.29, 0.35, 0.09],
  tail: [-0.42, 0.35, 0]
} satisfies Record<string, Point | [Point, Point]>;

async function bat({ scale, coat, belly, wing, face, muzzle, ears, noseLeaf }: Bat, detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const bones: Bone[] = [
    { from: [-0.17, 0.385, 0], to: [0.07, 0.4, 0], radius: [0.066, 0.098], color: coat, blend: 0.05 },
    { from: [0.07, 0.4, 0], to: [0.21, 0.43, 0], radius: [0.085, 0.07], color: coat, blend: 0.05 },
    { from: [0.21, 0.435, 0], to: [0.21 + muzzle, 0.415, 0], radius: [0.066, 0.031], color: coat, endColor: face, blend: 0.03 },
    ...mirrored([
      { from: [0.06, 0.41, 0.06], to: mix(joints.shoulder, joints.elbow, 0.3), radius: [0.05, 0.022], color: coat, endColor: wing, blend: 0.03 },
      { from: [-0.17, 0.375, 0.035], to: joints.ankle, radius: [0.034, 0.013], color: coat, endColor: wing, blend: 0.02 },
      ...chain([joints.ankle, [-0.335, 0.335, 0.105]], [0.013, 0.01], [wing], { blend: 0.005 })
    ])
  ];
  const body = sculpt(bones, near ? 0.0075 : 0.0095, (color, [x, , z], [, ny]) => {
    if (x < 0.24 && Math.abs(z) < 0.1) {
      color.lerp(tint(belly), smoothstep(0.1, 0.7, -ny) * 0.9);
    }
  });

  const [fine, coarse] = near ? [14, 12] : [4, 3];
  const pieces: BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const flip = ([x, y, z]: Point): Point => [x, y, z * side];
    // Thin skin: a little lighter where the light falls through, with fine creases.
    const skin = (at: (u: number, v: number) => Point) =>
      sheet(fine, coarse, (u, v) => flip(at(u, v)), (u, v) => {
        const [x, , z] = at(u, v);
        const crease = noise(x * 34 + 40, z * 9, 3) * 0.6 + noise(x * 70 + 80, z * 30, 9) * 0.4;
        return blend(wing, "#a06f58", Math.sin(u * Math.PI) * 0.3).multiplyScalar(0.82 + crease * 0.36);
      });
    const { shoulder, elbow, wrist, third, fourth, fifth, ankle } = joints;
    const finger = ([knuckle, tip]: Point[], t: number) => bend(wrist, knuckle, tip, t);
    const arm = (t: number) => (t < 0.5 ? mix(shoulder, elbow, t * 2) : mix(elbow, wrist, t * 2 - 1));
    /** Skin between two fingers; its edge curves inwards. */
    const web = (a: Point[], b: Point[]) => (u: number, v: number): Point => {
      const reach = v * (1 - 0.17 * Math.sin(u * Math.PI));
      const [x, y, z] = mix(finger(a, reach), finger(b, reach), u);
      return [x, y - Math.sin(u * Math.PI) * v * 0.022, z];
    };
    pieces.push(
      skin(web(third, fourth)),
      skin(web(fourth, fifth)),
      skin((u, v) => {
        const [x, y, z] = mix(arm(u), mix(ankle, finger(fifth, 1), u), v);
        const inward = Math.sin(u * Math.PI) * v;
        return u > 0.98 ? finger(fifth, v) : [x + inward * 0.09, y + Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.03, z];
      }),
      // The narrow fold in front of the elbow, and the one between the legs.
      skin((u, v) => mix(arm(u), mix(shoulder, wrist, u), v)),
      skin((u, v) => mix(mix([-0.16, 0.37, 0], joints.tail, v * (1 - 0.1 * Math.sin(u * Math.PI))), mix([-0.17, 0.375, 0.035], ankle, v), u))
    );
    const bone = (points: Point[], thickness: number) => limb(points.map((point) => new Vector3(...flip(point))), (along) => thickness * (1 - along * 0.65), near ? 12 : 4, near ? 6 : 3, () => blend(wing, "#b98e74", 0.35));
    pieces.push(
      bone([shoulder, elbow], 0.015),
      bone([elbow, wrist], 0.013),
      ...[third, fourth, fifth].map((points) => bone([wrist, finger(points, 0.33), finger(points, 0.66), points[1]], 0.0085)),
      bone([wrist, [0.21, 0.55, 0.585], [0.235, 0.53, 0.58]], 0.007)
    );

    // Ears: rolled leaves of skin, open to the front.
    const root: Point = [0.2, 0.475, ears.apart * 0.5];
    const tip: Point = [0.2 + ears.lean * ears.length, 0.475 + ears.length, ears.apart * 0.5 + ears.length * 0.24];
    pieces.push(
      sheet(near ? 8 : 4, near ? 10 : 4, (u, v) => {
        const across = (u * 2 - 1) * ears.width * Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)) ** 0.75;
        const [x, y, z] = mix(root, tip, v);
        return flip([x - (1 - (u * 2 - 1) ** 2) * ears.width * 0.55, y, z + across]);
      }, (u, v) => blend(ears.color, "#c79a86", (1 - Math.abs(u * 2 - 1)) * 0.45).multiplyScalar(0.9 + smoothstep(0.3, 0.9, Math.sin(v * 40)) * 0.1))
    );
  }

  const noseX = 0.21 + muzzle + 0.026;
  if (noseLeaf) {
    pieces.push(
      sheet(near ? 12 : 5, 2, (u, v) => {
        const angle = (u * 1.5 - 0.25) * Math.PI;
        const size = 0.02 + v * 0.021;
        return [noseX + 0.004 - v * 0.008, 0.415 - Math.sin(angle) * size, Math.cos(angle) * size];
      }, (_, v) => blend(noseLeaf, "#8c5f55", v * 0.4)),
      sheet(4, 5, (u, v) => [noseX - 0.004 - v * 0.012, 0.425 + v * 0.062, (u * 2 - 1) * 0.021 * (1 - v)], () => tint(noseLeaf))
    );
  } else {
    pieces.push(bead([noseX - 0.002, 0.42, 0], [0.011, 0.01, 0.016], "#3a2722", detail));
  }
  const [ex, ey, ez] = skinFromSide(bones, 0.21 + muzzle * 0.45, 0.449);
  const model = finish([
    ...(near ? [body, fur(body, 11000, ([x, , z]) => (x > 0.21 + muzzle * 0.55 || Math.abs(z) > 0.1 || x < -0.22 ? 0 : x > 0.2 ? 0.012 : 0.026))] : [await simplified(body, 0.18)]),
    ...pieces,
    ...eyes([ex, ey, ez - 0.002], 0.0088, detail)
  ]);
  return model.scale(scale, scale, scale);
}

const flying = (shape: Bat) => (detail: Detail) => bat(shape, detail);

export const batBuilders = {
  "greater-horseshoe-bat": flying({ scale: 1.04, coat: "#94735a", belly: "#c9b096", wing: "#5b443a", face: "#a98672", muzzle: 0.055, ears: { length: 0.13, width: 0.05, apart: 0.075, lean: -0.1, color: "#8a6757" }, noseLeaf: "#d3a394" }),
  "brown-long-eared-bat": flying({ scale: 0.96, coat: "#a5825c", belly: "#dccbae", wing: "#6b5243", face: "#b58d78", muzzle: 0.065, ears: { length: 0.34, width: 0.062, apart: 0.06, lean: 0.12, color: "#b08c78" } }),
  "barbastelle-bat": flying({ scale: 0.98, coat: "#322a28", belly: "#5d524c", wing: "#2f2624", face: "#211b1a", muzzle: 0.04, ears: { length: 0.12, width: 0.068, apart: 0.05, lean: 0.25, color: "#2b2322" } }),
  "bechsteins-bat": flying({ scale: 0.96, coat: "#a8764c", belly: "#e0d6c6", wing: "#6d5042", face: "#d59f88", muzzle: 0.08, ears: { length: 0.23, width: 0.056, apart: 0.085, lean: 0.02, color: "#b98a74" } })
};
