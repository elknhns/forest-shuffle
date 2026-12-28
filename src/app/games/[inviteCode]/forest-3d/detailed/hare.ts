import { BufferGeometry, Color } from "three";

import type { Detail } from "./catalog";
import { bead, eyes, finish, fur as hairs, mirrored, noise, sculpt, simplified, smoothstep, type Bone, type Point } from "./sculpt";

export const harePoses = ["sitting", "alert", "grazing"] as const;
export type HarePose = (typeof harePoses)[number];

/** Where the joints are in each pose; everything else follows from them. */
const joints: Record<HarePose, { back: Point; shoulder: Point; head: Point; nose: Point; ear: Point; earTip: Point; paw: Point }> = {
  sitting: { back: [-0.06, 0.32, 0], shoulder: [0.15, 0.27, 0], head: [0.3, 0.45, 0], nose: [0.44, 0.4, 0], ear: [0.17, 0.62, 0.06], earTip: [0.06, 0.79, 0.09], paw: [0.24, 0.02, 0.055] },
  alert: { back: [-0.09, 0.36, 0], shoulder: [0.1, 0.42, 0], head: [0.2, 0.66, 0], nose: [0.35, 0.63, 0], ear: [0.17, 0.87, 0.055], earTip: [0.15, 1.07, 0.085], paw: [0.2, 0.02, 0.055] },
  grazing: { back: [-0.03, 0.29, 0], shoulder: [0.22, 0.21, 0], head: [0.42, 0.21, 0], nose: [0.53, 0.09, 0], ear: [0.29, 0.38, 0.06], earTip: [0.14, 0.47, 0.1], paw: [0.36, 0.02, 0.07] }
};

const fur = "#a57a4c";
const rust = "#b98350";
const cream = "#f1e7d6";
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shift = ([x, y, z]: Point, dx: number, dy: number, dz: number): Point => [x + dx, y + dy, z + dz];

export async function hare(pose: HarePose, detail: Detail): Promise<BufferGeometry> {
  const { back, shoulder, head, nose, ear, earTip, paw } = joints[pose];
  const elbow: Point = [shoulder[0] + 0.0, shoulder[1] * 0.45 + 0.03, 0.07];
  const bones: Bone[] = [
    { from: [-0.25, 0.23, 0], to: back, radius: [0.17, 0.155], color: fur, blend: 0.08 },
    { from: back, to: shoulder, radius: [0.155, 0.115], color: fur, endColor: rust, blend: 0.08 },
    { from: shoulder, to: lerp(shoulder, head, 0.85), radius: [0.105, 0.065], color: rust, blend: 0.07 },
    { from: head, to: lerp(head, nose, 0.55), radius: [0.083, 0.067], color: fur, blend: 0.03, flattenZ: 1.12 },
    { from: lerp(head, nose, 0.5), to: lerp(head, nose, 0.8), radius: [0.064, 0.052], color: "#b8946a", endColor: "#d9c3a2", blend: 0.03 },
    { from: [-0.4, 0.21, 0], to: [-0.47, 0.27, 0], radius: [0.05, 0.036], color: cream, blend: 0.02 },
    ...mirrored([
      { from: [-0.22, 0.2, 0.09], to: [-0.06, 0.13, 0.13], radius: [0.135, 0.07], color: fur, endColor: rust, blend: 0.05 },
      { from: [-0.08, 0.1, 0.135], to: [-0.24, 0.045, 0.135], radius: [0.045, 0.034], color: rust, blend: 0.03 },
      { from: [-0.24, 0.034, 0.135], to: [0.03, 0.026, 0.145], radius: [0.032, 0.027], color: rust, endColor: "#d8b98f", blend: 0.03 },
      { from: shift(shoulder, 0, -0.04, 0.055), to: elbow, radius: [0.06, 0.034], color: rust, blend: 0.04 },
      { from: elbow, to: shift(paw, -0.03, 0.035, 0), radius: [0.031, 0.022], color: rust, blend: 0.02 },
      { from: shift(paw, -0.03, 0.022, 0), to: shift(paw, 0.03, 0.02, 0), radius: [0.023, 0.021], color: "#d8b98f", blend: 0.02 },
      { from: shift(lerp(head, nose, 0.35), 0, -0.02, 0.028), to: shift(lerp(head, nose, 0.55), 0, -0.018, 0.022), radius: [0.04, 0.034], color: "#d6bd99", blend: 0.03 },
      { from: shift(head, -0.025, 0.05, 0.032), to: ear, radius: [0.026, 0.038], color: fur, blend: 0.02, flattenZ: 1.8 },
      { from: ear, to: earTip, radius: [0.038, 0.016], color: fur, endColor: "#17120f", blend: 0.012, flattenZ: 1.8 }
    ])
  ];

  const pale = new Color(cream);
  const dark = new Color("#4d3826");
  const body = sculpt(bones, 0.0125, (color, [x, y, z], [, ny]) => {
    // Grizzled fur: fine dark and light flecks that run along the body.
    const fleck = noise(x * 22, y * 62, z * 62) * 0.6 + noise(x * 9, y * 20, z * 20) * 0.4;
    color.lerp(dark, smoothstep(0.45, 0.8, fleck) * 0.4).lerp(pale, smoothstep(0.62, 0.9, 1 - fleck) * 0.16);
    if (x < shoulder[0] + 0.08) {
      color.lerp(pale, smoothstep(0.25, 0.85, -ny) * smoothstep(0.05, 0.12, y) * 0.9);
    }
  });

  const eyeAt = lerp(head, nose, 0.28);
  // Longest on the back and belly, short on the face, and none on ears and paws.
  const coat = ([x, y]: Point) => (y < 0.07 || y > head[1] + 0.1 ? 0 : x > head[0] - 0.05 ? 0.011 : 0.025);
  return finish([
    ...(detail === "near" ? [body, hairs(body, 17000, coat)] : [await simplified(body, 0.13)]),
    ...eyes(shift(eyeAt, 0, 0.03, 0.066), 0.0185, detail),
    bead(shift(lerp(head, nose, 0.8), 0.049, 0.014, 0), [0.012, 0.011, 0.016], "#6b4438", detail),
    bead([-0.43, 0.292, 0], [0.045, 0.012, 0.022], "#241b16", detail)
  ]);
}
