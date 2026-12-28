import { Vector3, type BufferGeometry, type Color } from "three";

import { HILL, hillHeight } from "./ant-hill";
import type { Detail } from "./catalog";
import { bead, finish, fur, mirrored, noise, sculpt, simplified, smoothstep, type Bone, type Point } from "./sculpt";
import { ball, blend, rod, sheet, tint } from "./surface";
import { foliage, randomizer } from "./tree-kit";

const band = (value: number, low: number, high: number, soft: number) => smoothstep(low - soft, low + soft, value) * smoothstep(high + soft, high - soft, value);
const both = <T>(make: (side: 1 | -1) => T): T[] => [make(1), make(-1)];

// --- Butterflies ---------------------------------------------------------------

type WingName = "fore" | "hind";
/** The outline of each wing: its length in every direction, in degrees from straight sideways to the front. */
const outlines: Record<WingName, ReadonlyArray<readonly [degrees: number, length: number]>> = {
  fore: [[-20, 0.3], [-6, 0.4], [10, 0.46], [25, 0.52], [38, 0.61], [46, 0.63], [52, 0.6], [55, 0.56]],
  hind: [[-84, 0.25], [-70, 0.37], [-52, 0.44], [-32, 0.45], [-10, 0.41], [14, 0.33]]
};

function reachOf(wing: WingName, degrees: number): number {
  const outline = outlines[wing];
  const next = outline.findIndex(([angle]) => angle >= degrees);
  if (next <= 0) {
    return outline[next === 0 ? 0 : outline.length - 1][1];
  }
  const [[a, from], [b, to]] = [outline[next - 1], outline[next]];
  return from + (to - from) * smoothstep(0, 1, (degrees - a) / (b - a)) * 0.5 + (to - from) * ((degrees - a) / (b - a)) * 0.5;
}

type Place = {
  wing: WingName;
  degrees: number;
  /** 0 at the body and 1 at the edge. */
  out: number;
  /** 1 inside a round spot at this direction and distance, with a soft edge. */
  spot: (degrees: number, out: number, size: number, stretch?: number) => number;
};
type Pattern = { color: (place: Place) => Color; under?: string; body: string };

function butterfly({ color, body: bodyColor }: Pattern, detail: Detail): BufferGeometry {
  const near = detail === "near";
  const pieces: BufferGeometry[] = [];
  const height = 0.13;
  for (const wing of ["fore", "hind"] as const) {
    const outline = outlines[wing];
    const [first, last] = [outline[0][0], outline[outline.length - 1][0]];
    const [columns, rows] = near ? [wing === "fore" ? 52 : 60, 44] : [16, 13];
    const placeAt = (degrees: number, out: number): readonly [number, number] => {
      const reach = reachOf(wing, degrees) * out;
      return [Math.sin((degrees * Math.PI) / 180) * reach, Math.cos((degrees * Math.PI) / 180) * reach];
    };
    for (const side of [1, -1]) {
      pieces.push(
        sheet(
          columns,
          rows,
          (u, v) => {
            const degrees = first + (last - first) * u;
            const wave = 1 + Math.sin(u * Math.PI * (wing === "fore" ? 12 : 14)) * 0.012 * v * v;
            const [x, z] = placeAt(degrees, v * wave);
            const rise = wing === "fore" ? 0.42 : 0.36;
            return [x + (wing === "fore" ? 0.05 : 0), height + (wing === "fore" ? 0.012 : 0) + z * rise + z * z * 0.18, (z + 0.004) * side];
          },
          (u, v) => {
            const degrees = first + (last - first) * u;
            const [x, z] = placeAt(degrees, v);
            const spot = (at: number, out: number, size: number, stretch = 1) => {
              const [sx, sz] = placeAt(at, out);
              const turn = (at * Math.PI) / 180;
              const [along, across] = [(x - sx) * Math.sin(turn) + (z - sz) * Math.cos(turn), (x - sx) * Math.cos(turn) - (z - sz) * Math.sin(turn)];
              return smoothstep(size * 1.18, size * 0.82, Math.hypot(along / stretch, across));
            };
            const result = color({ wing, degrees, out: v, spot }).clone();
            // Fine veins that spread from the body.
            const vein = Math.abs(((u * 8 + 0.5) % 1) - 0.5) * 2;
            return result.multiplyScalar(0.94 + noise(x * 60 + 50, z * 60, 3) * 0.12).lerp(tint("#1f1713"), smoothstep(0.14, 0.03, vein) * smoothstep(0.1, 0.4, v) * 0.35);
          }
        )
      );
    }
  }
  const bones: Bone[] = [
    { from: [-0.27, height - 0.015, 0], to: [-0.05, height, 0], radius: [0.016, 0.03], color: bodyColor, blend: 0.02 },
    { from: [-0.02, height + 0.004, 0], to: [0.07, height + 0.01, 0], radius: [0.042, 0.038], color: bodyColor, blend: 0.02 },
    { from: [0.125, height + 0.012, 0], to: [0.135, height + 0.01, 0], radius: [0.027, 0.024], color: bodyColor, blend: 0.012 }
  ];
  const body = sculpt(bones, near ? 0.0065 : 0.012, (skin, [x]) => {
    if (x < -0.06) {
      skin.multiplyScalar(0.75 + smoothstep(-0.2, 0.5, Math.sin(x * 190)) * 0.35);
    }
  });
  const dark = tint("#241b17");
  pieces.push(
    body,
    ...(near ? [fur(body, 3200, ([x]) => (x < -0.08 ? 0.008 : 0.024))] : []),
    ...both((side) => [
      rod([[0.14, height + 0.02, 0.012 * side], [0.24, height + 0.08, 0.07 * side], [0.34, height + 0.13, 0.13 * side]], 0.0035, dark, near, 0.2),
      ball([0.345, height + 0.132, 0.133 * side], [0.012, 0.008, 0.008], dark, near ? 1 : 0),
      bead([0.14, height + 0.018, 0.021 * side], [0.013, 0.013, 0.009], "#17110e", detail),
      ...[0.07, 0.03, -0.01].map((x, index) => rod([[x, height - 0.02, 0.025 * side], [x + 0.02 - index * 0.03, height * 0.62, 0.085 * side], [x + 0.045 - index * 0.05, 0.004, 0.105 * side]], 0.0045, dark, near, 0.4))
    ]).flat()
  );
  return finish(pieces).scale(1.05, 1.05, 1.05);
}

const cream = "#f1e2b0";
const patterns = {
  "large-tortoiseshell": {
    body: "#5a3b22",
    color: ({ wing, out, degrees, spot }) => {
      const skin = blend("#d97f2a", "#8a5a2c", smoothstep(0.4, 0, out) * 0.8);
      const marks =
        wing === "fore"
          ? Math.max(spot(50, 0.3, 0.035, 0.7), spot(50, 0.53, 0.04, 0.8), spot(50, 0.76, 0.034, 0.8), spot(30, 0.55, 0.026), spot(16, 0.62, 0.024), spot(4, 0.6, 0.026), spot(-8, 0.52, 0.026))
          : spot(4, 0.55, 0.05, 1.1);
      skin.lerp(tint("#251a13"), marks).lerp(tint("#e9b04c"), wing === "fore" ? spot(50, 0.65, 0.022, 0.8) * 0.8 : 0);
      const edge = smoothstep(0.84, 0.88, out + Math.sin(degrees * 0.42) * 0.012);
      skin.lerp(tint("#2b1e16"), edge).lerp(tint("#5f8ec4"), wing === "hind" ? band(out, 0.885, 0.925, 0.01) * smoothstep(0, 0.5, Math.sin(degrees * 0.42)) : 0);
      return skin.lerp(tint("#8a6238"), smoothstep(0.955, 0.97, out));
    }
  },
  "camberwell-beauty": {
    body: "#2c1a18",
    color: ({ wing, out, degrees, spot }) => {
      const skin = blend("#5b2229", "#3a1519", noise(degrees * 0.2 + 30, out * 14, 5) * 0.8);
      skin.lerp(tint("#1c1114"), band(out, 0.7, 0.86, 0.025));
      skin.lerp(tint("#6f97dd"), band(out, 0.755, 0.815, 0.012) * smoothstep(0.1, 0.55, Math.sin(degrees * 0.5)));
      skin.lerp(tint(cream), wing === "fore" ? Math.max(spot(50, 0.6, 0.026, 0.8), spot(48, 0.8, 0.024, 0.8)) : 0);
      return skin.lerp(blend(cream, "#8f7d50", smoothstep(0.62, 0.8, noise(degrees * 1.3 + 90, out * 60, 2))), smoothstep(0.86, 0.885, out + Math.sin(degrees * 0.6) * 0.012));
    }
  },
  "purple-emperor": {
    body: "#2d2530",
    color: ({ wing, out, degrees, spot }) => {
      // The purple only shines on part of the wing, as if the light catches it.
      const skin = blend("#33262f", "#5a3fc4", smoothstep(0.95, 0.35, out) * smoothstep(0.05, 0.35, out) * 0.9);
      const white = wing === "fore" ? Math.max(spot(44, 0.6, 0.032), spot(33, 0.64, 0.03), spot(45, 0.84, 0.017), spot(14, 0.56, 0.03, 1.3), spot(3, 0.5, 0.032, 1.3), spot(-9, 0.47, 0.032, 1.3)) : band(out, 0.42, 0.54, 0.025) * smoothstep(-74, -60, degrees);
      skin.lerp(tint("#f5f1fa"), white);
      const [ring, core] = wing === "hind" ? [spot(-56, 0.8, 0.04), spot(-56, 0.8, 0.022)] : [spot(8, 0.78, 0.034), spot(8, 0.78, 0.018)];
      return skin.lerp(tint("#d9812f"), ring * (wing === "hind" ? 0.95 : 0.5)).lerp(tint("#17121b"), core).lerp(tint("#8a7468"), smoothstep(0.945, 0.965, out) * 0.8);
    }
  },
  "silver-washed-fritillary": {
    body: "#8a5a2b",
    color: ({ wing, out, degrees, spot }) => {
      const skin = blend("#e88f2c", "#a8743a", smoothstep(0.35, 0, out) * 0.7);
      // Dark ridges along the veins of the front wing, and two tidy rows of round spots.
      const streaks = wing === "fore" ? Math.max(spot(-2, 0.5, 0.012, 9), spot(10, 0.52, 0.012, 9), spot(-13, 0.52, 0.012, 7), spot(23, 0.55, 0.01, 7), spot(50, 0.32, 0.02, 0.6), spot(50, 0.46, 0.02, 0.6), spot(50, 0.62, 0.024, 0.6)) : 0;
      const step = wing === "fore" ? 11 : 14;
      const nearest = Math.round(degrees / step) * step;
      const rows = Math.max(spot(nearest, 0.74, 0.019), spot(nearest, 0.87, 0.014));
      const zigzag = wing === "hind" ? band(out, 0.47, 0.52, 0.02) : 0;
      return skin.lerp(tint("#2f1d10"), Math.max(streaks, rows, zigzag * 0.9, smoothstep(0.955, 0.975, out)) * 0.95);
    }
  },
  "peacock-butterfly": {
    body: "#3d2a22",
    color: ({ wing, out, degrees, spot }) => {
      const skin = blend("#a8301f", "#7a2418", smoothstep(0.45, 0, out) * 0.6);
      skin.lerp(tint("#5a4a42"), smoothstep(0.86, 0.9, out));
      if (wing === "fore") {
        skin.lerp(tint("#1b1513"), Math.max(spot(50, 0.36, 0.04, 0.8), spot(50, 0.6, 0.034, 0.8))).lerp(tint("#e8c25a"), spot(50, 0.48, 0.024, 0.7));
        return skin.lerp(tint("#ecca6a"), spot(41, 0.79, 0.088)).lerp(tint("#1a1518"), spot(40, 0.77, 0.07)).lerp(tint("#8f3b52"), spot(42, 0.79, 0.056)).lerp(tint("#6fa0e6"), spot(36, 0.8, 0.034)).lerp(tint("#f3ecff"), Math.max(spot(28, 0.82, 0.009), spot(20, 0.8, 0.009)));
      }
      return skin.lerp(tint("#c9b9a5"), spot(-22, 0.68, 0.098)).lerp(tint("#17131a"), spot(-22, 0.68, 0.08)).lerp(tint("#4f7fe0"), spot(-22, 0.68, 0.048)).lerp(tint("#17131a"), band(degrees, -23, -21, 1) * spot(-22, 0.68, 0.05) * 0.6);
    }
  }
} satisfies Record<string, Pattern>;

// --- Other insects ---------------------------------------------------------------

/** Six jointed legs; the feet end at height 0 unless `drop` lets them hang in the air. */
const legs = (roots: ReadonlyArray<readonly [x: number, y: number, z: number, reachX: number, reachZ: number]>, thick: number, color: string, near: boolean, foot = 0, knee = 0.05): BufferGeometry[] =>
  roots.flatMap(([x, y, z, dx, dz]) =>
    both((side) => rod([[x, y, z * side], [x + dx * 0.4, y + knee, (z + dz * 0.45) * side], [x + dx * 0.75, (y + foot) * 0.45, (z + dz * 0.85) * side], [x + dx, foot + thick * 0.5, (z + dz) * side]], thick, tint(color), near, 0.55))
  );

/** A clear wing with veins, held out to the side. */
const glassWing = (root: Point, length: number, width: number, sweep: number, lift: number, colors: readonly [string, string], near: boolean): BufferGeometry[] =>
  both((side) =>
    sheet(
      near ? 14 : 4,
      near ? 20 : 5,
      (u, v) => {
        const across = (u * 2 - 1) * width * Math.sin(Math.PI * (0.08 + v * 0.86)) ** 0.7;
        return [root[0] - Math.sin(sweep) * length * v + Math.cos(sweep) * across, root[1] + lift * v + (1 - (u * 2 - 1) ** 2) * 0.008, (root[2] + Math.cos(sweep) * length * v + Math.sin(sweep) * across) * side];
      },
      (u, v) => {
        const vein = Math.max(smoothstep(0.16, 0.05, Math.abs(((u * 4 + v * 0.7) % 1) - 0.5)), smoothstep(0.93, 0.98, Math.abs(u * 2 - 1)));
        return blend(colors[0], colors[1], vein * 0.75 + (1 - v) * 0.15);
      }
    )
  );

function gnat(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const bones: Bone[] = [
    { from: [-0.36, 0.25, 0], to: [-0.04, 0.33, 0], radius: [0.018, 0.034], color: "#5b5148", blend: 0.02 },
    { from: [0.0, 0.36, 0], to: [0.07, 0.35, 0], radius: [0.058, 0.045], color: "#6d6257", blend: 0.03 },
    { from: [0.135, 0.31, 0], to: [0.14, 0.305, 0], radius: [0.034, 0.03], color: "#4b423b", blend: 0.015 }
  ];
  const body = sculpt(bones, near ? 0.0075 : 0.013, (color, [x]) => {
    if (x < -0.04) {
      color.lerp(tint("#d9cdb8"), smoothstep(0.5, 0.8, Math.sin(x * 95)) * 0.7);
    }
  });
  return finish([
    body,
    ...(near ? [fur(body, 2600, () => 0.014)] : []),
    ...glassWing([0.0, 0.4, 0.03], 0.4, 0.062, 0.75, 0.1, ["#cfdadb", "#7d7466"], near),
    ...legs([[0.05, 0.31, 0.03, 0.2, 0.2], [0.01, 0.31, 0.035, -0.04, 0.27], [-0.03, 0.31, 0.03, -0.27, 0.2]], 0.0075, "#4b423b", near, 0.02, 0.1),
    rod([[0.15, 0.29, 0], [0.25, 0.22, 0], [0.3, 0.19, 0]], 0.006, tint("#3a322c"), near),
    // Feathery feelers: the mark of a male gnat.
    ...both((side) => [
      rod([[0.15, 0.33, 0.012 * side], [0.24, 0.37, 0.05 * side], [0.32, 0.38, 0.09 * side]], 0.004, tint("#4b423b"), near),
      ...(near ? Array.from({ length: 16 }, (_, index) => {
        const t = 0.2 + (Math.floor(index / 2) / 8) * 0.75;
        const at: Point = [0.15 + t * 0.17, 0.33 + t * 0.055, (0.012 + t * 0.075) * side];
        const flare = (index % 2 ? 1 : -1) * 0.045 * (1 - t * 0.6);
        return rod([at, [at[0] + 0.03, at[1] + flare * 0.7, at[2] - flare * 0.5]], 0.0018, tint("#6d6257"), near);
      }) : []),
      bead([0.15, 0.315, 0.026 * side], [0.018, 0.022, 0.014], "#2a1a18", detail)
    ]).flat()
  ]).scale(1.05, 1.05, 1.05);
}

function carpenterBee(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const [black, shine] = ["#1c1a26", "#4a3a7c"];
  const bones: Bone[] = [
    { from: [-0.24, 0.23, 0], to: [-0.1, 0.27, 0], radius: [0.075, 0.115], color: black, blend: 0.03 },
    { from: [0.04, 0.31, 0], to: [0.09, 0.31, 0], radius: [0.105, 0.098], color: black, blend: 0.02 },
    { from: [0.21, 0.28, 0], to: [0.215, 0.27, 0], radius: [0.07, 0.066], color: black, blend: 0.012 }
  ];
  const body = sculpt(bones, near ? 0.0095 : 0.016, (color, [x], [, ny]) => {
    color.lerp(tint(shine), smoothstep(0.2, 0.9, ny) * 0.75);
    if (x < -0.06) {
      color.lerp(tint("#0f0e15"), smoothstep(0.6, 0.9, Math.sin(x * 110)) * 0.8);
    }
  });
  return finish([
    body,
    ...(near ? [fur(body, 9000, ([x]) => (x < -0.1 ? 0.012 : 0.034))] : []),
    ...glassWing([0.06, 0.39, 0.05], 0.4, 0.085, 0.35, 0.12, ["#5946a8", "#251c46"], near),
    ...glassWing([-0.02, 0.38, 0.05], 0.27, 0.065, 0.75, 0.07, ["#6a55b8", "#251c46"], near),
    ...legs([[0.1, 0.23, 0.05, 0.12, 0.1], [0.03, 0.22, 0.06, 0, 0.14], [-0.04, 0.21, 0.06, -0.14, 0.12]], 0.017, "#17151f", near, 0.05, -0.01),
    ...both((side) => [
      rod([[0.26, 0.32, 0.025 * side], [0.32, 0.37, 0.055 * side], [0.38, 0.34, 0.085 * side]], 0.008, tint("#17151f"), near, 0.2),
      bead([0.225, 0.29, 0.056 * side], [0.028, 0.038, 0.018], "#0c0a10", detail)
    ]).flat()
  ]).scale(1.08, 1.08, 1.08);
}

/** One of the many ants on a hill. */
export function ant(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const bones: Bone[] = [
    { from: [-0.23, 0.17, 0], to: [-0.16, 0.18, 0], radius: [0.05, 0.068], color: "#241a18", blend: 0.012 },
    { from: [-0.075, 0.155, 0], to: [-0.07, 0.17, 0], radius: [0.02, 0.022], color: "#9a3d22", blend: 0.012 },
    { from: [-0.03, 0.15, 0], to: [0.07, 0.165, 0], radius: [0.03, 0.042], color: "#a8432a", blend: 0.018 },
    { from: [0.145, 0.17, 0], to: [0.185, 0.155, 0], radius: [0.05, 0.037], color: "#7c2f1e", endColor: "#a8432a", blend: 0.012 },
    ...mirrored([{ from: [0.2, 0.145, 0.022], to: [0.235, 0.135, 0.007], radius: [0.012, 0.006], color: "#5a2114", blend: 0.006 }])
  ];
  const body = sculpt(bones, near ? 0.011 : 0.022, (color, [x], [, ny]) => {
    color.lerp(tint("#e2a07c"), smoothstep(0.75, 1, ny) * 0.3).lerp(tint("#6d5a50"), x < -0.13 ? smoothstep(0.75, 0.95, Math.sin(x * 130)) * 0.6 : 0);
  });
  return finish([
    body,
    ...legs([[0.06, 0.14, 0.03, 0.13, 0.15], [0.02, 0.135, 0.03, 0, 0.19], [-0.02, 0.135, 0.028, -0.17, 0.16]], 0.0095, "#5a2114", false, 0, 0.075),
    ...both((side) => [
      rod([[0.175, 0.19, 0.022 * side], [0.215, 0.255, 0.06 * side], [0.29, 0.235, 0.085 * side]], 0.007, tint("#5a2114"), false, 0.2),
      bead([0.155, 0.185, 0.043 * side], [0.012, 0.014, 0.008], "#120c0a", "far")
    ]).flat()
  ]);
}

/** The hill of the wood ants: a heap of needles, twigs and resin with a few ways in. */
function antHill(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const random = randomizer(64);
  const doors: Array<[number, number]> = [[0.6, 0.27], [-0.5, 0.33], [2.4, 0.24], [3.9, 0.3], [1.5, 0.14]];
  const heap = sheet(near ? 72 : 24, near ? 30 : 9, (u, v) => {
    const angle = (u % 1) * Math.PI * 2;
    const away = v * HILL.radius;
    const [x, z] = [Math.cos(angle) * away, Math.sin(angle) * away];
    return [x, hillHeight(away) + (noise(x * 14 + 20, 3, z * 14 + 20) - 0.5) * 0.035 * (1 - v * 0.6) - 0.004, z];
  }, (u, v) => {
    const angle = (u % 1) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * v * HILL.radius, Math.sin(angle) * v * HILL.radius];
    const door = Math.min(...doors.map(([turn, out]) => Math.hypot(x - Math.cos(turn) * out, z - Math.sin(turn) * out)));
    return blend("#5b3f27", "#8a6238", noise(x * 30 + 20, 1, z * 30 + 20)).lerp(tint("#1d130c"), smoothstep(0.05, 0.022, door));
  });
  // Needles lie on the slope in every direction.
  const needles = foliage();
  for (let index = 0; index < (near ? 2600 : 420); index += 1) {
    const [angle, away] = [random() * Math.PI * 2, HILL.radius * 1.12 * Math.sqrt(random())];
    const at = new Vector3(Math.cos(angle) * away, Math.max(0.004, hillHeight(away)) + 0.006 + random() * 0.012, Math.sin(angle) * away);
    const steep = (hillHeight(away + 0.01) - hillHeight(Math.max(0, away - 0.01))) / 0.02;
    const up = new Vector3(-Math.cos(angle) * steep, 1, -Math.sin(angle) * steep).normalize();
    const turn = random() * Math.PI * 2;
    const direction = new Vector3(Math.cos(turn), 0, Math.sin(turn)).projectOnPlane(up).addScaledVector(up, random() * 0.22).normalize();
    needles.add(at, direction, up, up, 0.07 + random() * 0.06, blend("#6f4a28", "#c79a5c", random() ** 1.3), [[near ? -0.05 : -0.09, 0], [0, 1], [near ? 0.05 : 0.09, 0]]);
  }
  const twigs = Array.from({ length: 13 }, () => {
    const [angle, away, turn] = [random() * Math.PI * 2, HILL.radius * (0.25 + random() * 0.75), random() * Math.PI];
    const [x, y, z] = [Math.cos(angle) * away, hillHeight(away) + 0.015, Math.sin(angle) * away];
    const [dx, dz] = [Math.cos(turn) * 0.075, Math.sin(turn) * 0.075];
    return rod([[x - dx, Math.max(0.01, hillHeight(Math.hypot(x - dx, z - dz)) + 0.012), z - dz], [x, y + 0.006, z], [x + dx, Math.max(0.01, hillHeight(Math.hypot(x + dx, z + dz)) + 0.012), z + dz]], 0.0085, blend("#6b4a2e", "#94704a", random()), near, 0.35);
  });
  return finish([heap, needles.geometry(), ...twigs]);
}

async function stagBeetle(detail: Detail): Promise<BufferGeometry> {
  const near = detail === "near";
  const [chestnut, black] = ["#5e2417", "#1d1513"];
  const bones: Bone[] = [
    { from: [-0.34, 0.14, 0], to: [-0.06, 0.16, 0], radius: [0.1, 0.145], color: chestnut, blend: 0.03, flattenY: 1.25 },
    { from: [0.09, 0.16, 0], to: [0.14, 0.16, 0], radius: [0.128, 0.12], color: black, blend: 0.012, flattenY: 1.3 },
    ...mirrored([
      { from: [0.255, 0.16, 0.05], to: [0.27, 0.16, 0.062], radius: [0.07, 0.066], color: black, blend: 0.02, flattenY: 1.2 },
      // The antler-like jaws, with one tooth inside and a fork at the end.
      { from: [0.32, 0.165, 0.062], to: [0.44, 0.18, 0.135], radius: [0.033, 0.026], color: "#7a2c1b", blend: 0.015 },
      { from: [0.44, 0.18, 0.135], to: [0.58, 0.2, 0.125], radius: [0.026, 0.021], color: "#7a2c1b", blend: 0.012 },
      { from: [0.58, 0.2, 0.125], to: [0.67, 0.215, 0.065], radius: [0.021, 0.008], color: "#7a2c1b", endColor: "#3a140d", blend: 0.008 },
      { from: [0.58, 0.2, 0.125], to: [0.665, 0.215, 0.135], radius: [0.017, 0.007], color: "#7a2c1b", endColor: "#3a140d", blend: 0.008 },
      { from: [0.5, 0.19, 0.13], to: [0.52, 0.192, 0.07], radius: [0.017, 0.007], color: "#7a2c1b", endColor: "#3a140d", blend: 0.008 }
    ])
  ];
  const body = sculpt(bones, near ? 0.0098 : 0.013, (color, [x, , z], [, ny]) => {
    if (x < 0.03) {
      color.lerp(tint("#1d0d09"), smoothstep(0.009, 0.004, Math.abs(z)) * smoothstep(0.4, 0.8, ny)).lerp(tint("#2a1511"), smoothstep(0, -0.5, ny));
    }
    color.lerp(tint("#c98f73"), smoothstep(0.86, 1, ny) * 0.22);
  });
  const limbs = legs([[0.13, 0.1, 0.08, 0.17, 0.22], [0.0, 0.09, 0.1, -0.02, 0.27], [-0.1, 0.09, 0.1, -0.24, 0.22]], 0.02, black, near, 0, 0.05);
  return finish([
    near ? body : await simplified(body, 0.3),
    ...limbs,
    ...both((side) => [
      rod([[0.3, 0.15, 0.1 * side], [0.36, 0.17, 0.2 * side], [0.43, 0.16, 0.25 * side]], 0.0085, tint(black), near, 0.2),
      ...[0, 1, 2].map((plate) => ball([0.43 + plate * 0.018, 0.158, (0.253 + plate * 0.006) * side], [0.008, 0.012, 0.018], tint(black), 0)),
      bead([0.3, 0.17, 0.118 * side], [0.014, 0.014, 0.01], "#0c0806", detail)
    ]).flat()
  ]).scale(1.42, 1.42, 1.42);
}

function fireflies(detail: Detail): BufferGeometry {
  const near = detail === "near";
  const places: Array<readonly [Point, number, number]> = [[[0, 0.32, 0.05], 0.3, 1.1], [[0.36, 0.62, 0.22], 2.2, 0.95], [[-0.32, 0.78, 0.12], -0.7, 1], [[0.14, 0.99, -0.27], 1.2, 0.85], [[-0.22, 0.18, -0.33], 3.6, 0.9]];
  return finish(
    places.map(([at, turn, size]) => {
      const lantern = "#fff48a";
      return finish([
        ball([0.05, 0, 0], [0.055, 0.03, 0.04], tint("#4a3a2c"), near ? 3 : 1),
        ball([0.105, 0.002, 0], [0.028, 0.022, 0.036], tint("#d0705a"), near ? 3 : 1),
        // The glowing tail, with a wide pale halo of tiny sparks around it.
        ball([-0.055, -0.014, 0], [0.068, 0.036, 0.042], tint(lantern), near ? 3 : 1),
        ...both((side) => [
          ...[0, 1].map((pair) =>
            sheet(near ? 8 : 3, near ? 10 : 3, (u, v) => {
              const across = (u * 2 - 1) * (pair ? 0.034 : 0.026) * Math.sin(Math.PI * (0.1 + v * 0.82));
              return [0.07 - pair * 0.03 - v * 0.05 + across, 0.022 + v * (pair ? 0.05 : 0.1), (0.018 + v * (pair ? 0.15 : 0.12)) * side];
            }, () => tint(pair ? "#d8dccb" : "#3a2d23"))
          ),
          rod([[0.125, 0.012, 0.01 * side], [0.165, 0.035, 0.035 * side]], 0.004, tint("#2a211b"), near, 0.3)
        ]).flat(),
        ...Array.from({ length: near ? 16 : 6 }, (_, index) => {
          const [angle, reach] = [index * 2.4, 0.085 + ((index * 5) % 7) * 0.008];
          return ball([-0.06 + Math.cos(angle) * reach, -0.014 + Math.sin(angle * 1.7) * 0.07, Math.sin(angle) * reach], 0.0065, tint("#fff9b8"), 0);
        })
      ]).rotateY(turn).scale(size * 0.55, size * 0.55, size * 0.55).translate(...at);
    })
  );
}

const pinned = (pattern: Pattern) => (detail: Detail) => butterfly(pattern, detail);

export const insectBuilders = {
  "large-tortoiseshell": pinned(patterns["large-tortoiseshell"]),
  "camberwell-beauty": pinned(patterns["camberwell-beauty"]),
  "purple-emperor": pinned(patterns["purple-emperor"]),
  "silver-washed-fritillary": pinned(patterns["silver-washed-fritillary"]),
  "peacock-butterfly": pinned(patterns["peacock-butterfly"]),
  gnat,
  "violet-carpenter-bee": carpenterBee,
  "wood-ant": antHill,
  ant,
  "stag-beetle": stagBeetle,
  fireflies
};
