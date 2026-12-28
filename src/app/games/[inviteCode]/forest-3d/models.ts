import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { SpeciesId, TreeSpecies } from "../../../../game/engine/cards";
import { SECOND_BRANCH } from "./tree-turn";

/**
 * Low-poly models built from a few primitive shapes. They stand on y = 0 and look along +x.
 * Every model is one geometry with vertex colours, so the whole forest shares one material.
 */

type Triple = readonly [number, number, number];
type Part = { shape: keyof typeof shapes; color: string; at: Triple; size: Triple; turn?: Triple };

const shapes = {
  ball: () => new IcosahedronGeometry(0.5, 1),
  box: () => new BoxGeometry(1, 1, 1),
  cone: () => new ConeGeometry(0.5, 1, 7),
  tube: () => new CylinderGeometry(0.4, 0.5, 1, 7)
};

const part = (shape: Part["shape"], color: string, at: Triple, size: Triple, turn?: Triple): Part => ({ shape, color, at, size, turn });
/** Repeats a part on both sides of the body. */
const pair = (shape: Part["shape"], color: string, [x, y, z]: Triple, size: Triple, [rx, ry, rz]: Triple = [0, 0, 0]): Part[] => [
  part(shape, color, [x, y, z], size, [rx, ry, rz]),
  part(shape, color, [x, y, -z], size, [-rx, -ry, rz])
];
const scaled = (parts: Part[], factor: number, offset: Triple = [0, 0, 0]): Part[] =>
  parts.map((item) => ({
    ...item,
    at: [item.at[0] * factor + offset[0], item.at[1] * factor + offset[1], item.at[2] * factor + offset[2]],
    size: [item.size[0] * factor, item.size[1] * factor, item.size[2] * factor]
  }));

function build(parts: Part[]): BufferGeometry {
  const pieces = parts.map(({ shape, color, at, size, turn = [0, 0, 0] }) => {
    const source = shapes[shape]();
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.deleteAttribute("uv");
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...size)));
    const { r, g, b } = new Color(color);
    const colors = Array.from({ length: geometry.getAttribute("position").count }, () => [r, g, b]).flat();
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return geometry;
  });
  return mergeGeometries(pieces);
}

// --- Trees -------------------------------------------------------------------

/** Two bare branches; the card played on top of the tree sits on the one nearer to the front. */
const trunk = (color: string, width: number): Part[] => [
  part("tube", color, [0, 1.6, 0], [width, 3.2, width]),
  part("tube", color, [0, 2.42, 0.65], [0.16, 1.4, 0.16], [Math.PI / 2 - 0.12, 0, 0]),
  part("tube", color, [Math.sin(SECOND_BRANCH) * 0.65, 2.42, Math.cos(SECOND_BRANCH) * 0.65], [0.16, 1.4, 0.16], [0.12 - Math.PI / 2, 0, SECOND_BRANCH - Math.PI])
];
const crown = (color: string, light: string, blobs: Array<readonly [number, number, number, number]>): Part[] =>
  blobs.map(([x, y, z, size], index) => part("ball", index % 2 ? light : color, [x, y, z], [size, size * 0.85, size]));
const conifer = (color: string, light: string, width: number, layers: number): Part[] =>
  Array.from({ length: layers }, (_, layer) => {
    const size = width * (1 - (layer / layers) * 0.75);
    return part("cone", layer % 2 ? light : color, [0, 3.45 + layer * 0.62, 0], [size, 1.15, size], [0, layer * 0.4, 0]);
  });

const roundCrown = [[0, 4.1, 0, 2.3], [0.75, 3.8, 0.3, 1.4], [-0.75, 3.85, 0.2, 1.4], [0.1, 3.85, -0.8, 1.4], [0, 4.8, 0.1, 1.5]] as const;
const wideCrown = [[0, 4.0, 0, 2.2], [1.05, 3.8, 0.1, 1.6], [-1.05, 3.8, 0, 1.6], [0.2, 3.8, -1, 1.6], [0.5, 4.7, 0.3, 1.5], [-0.5, 4.6, -0.2, 1.6]] as const;
const slimCrown = [[0, 3.8, 0, 1.6], [0.35, 4.3, 0.2, 1.25], [-0.35, 4.5, -0.1, 1.25], [0, 5.2, 0, 1.15]] as const;

const trees: Record<TreeSpecies, () => Part[]> = {
  linden: () => [...trunk("#6f5a43", 0.5), ...crown("#7fa637", "#97bb4a", [...roundCrown])],
  oak: () => [...trunk("#5b4330", 0.75), ...crown("#8b6a2e", "#a5823c", [...wideCrown])],
  "silver-fir": () => [...trunk("#8a8478", 0.42), ...conifer("#4d7c74", "#64958b", 2.5, 4)],
  birch: () => [
    ...trunk("#ece8dc", 0.34),
    ...[0.5, 1.1, 1.5, 2.1, 2.7].map((y, index) => part("box", "#2f2d2a", [index % 2 ? 0.06 : -0.05, y, 0.12], [0.16, 0.05, 0.1])),
    ...crown("#8dc152", "#a7d56c", [...slimCrown])
  ],
  beech: () => [...trunk("#9a9a92", 0.55), ...crown("#3f8a45", "#549e55", [...roundCrown, [0, 5.4, 0, 1.2]])],
  sycamore: () => [...trunk("#75614d", 0.55), ...crown("#b43c30", "#cf5640", [...roundCrown])],
  "douglas-fir": () => [...trunk("#7a4a35", 0.5), ...conifer("#24524f", "#326762", 2.2, 6)],
  "horse-chestnut": () => [
    ...trunk("#5f4a38", 0.62),
    ...crown("#b9762a", "#cf8c38", [...wideCrown]),
    ...[[0.6, 5.4, 0.5], [-0.6, 5.35, 0.1], [1.3, 4.5, 0.5], [-1.3, 4.5, 0.4]].map(([x, y, z]) => part("cone", "#f3e6cf", [x, y, z], [0.22, 0.5, 0.22]))
  ]
};

const sapling = (): Part[] => [
  part("tube", "#7d8f45", [0, 0.35, 0], [0.08, 0.7, 0.08]),
  part("ball", "#8fc254", [0.2, 0.72, 0], [0.42, 0.08, 0.22], [0, 0, 0.5]),
  part("ball", "#a3d267", [-0.2, 0.68, 0], [0.42, 0.08, 0.22], [0, 0, -0.5]),
  part("ball", "#6d5138", [0, 0.02, 0], [0.7, 0.14, 0.7])
];

// --- Animals -----------------------------------------------------------------

type Coat = {
  size: number;
  coat: string;
  accent?: string;
  legs?: number;
  ears?: "long" | "round" | "pointed";
  tail?: "stub" | "bushy" | "raised" | "thin";
  antlers?: number;
  /** A dark or light band over the eyes. */
  mask?: string;
  stripes?: string;
  spots?: string;
  /** Height the neck adds to the head. */
  neck?: number;
};

function quadruped({ size, coat, accent = coat, legs = 0.32, ears = "pointed", tail = "stub", antlers = 0, mask, stripes, spots, neck = 0 }: Coat): Part[] {
  const back = legs + 0.18;
  const head = back + 0.2 + neck;
  const parts = [
    part("ball", coat, [0, back, 0], [0.95, 0.44, 0.38]),
    part("ball", accent, [0.02, back - 0.08, 0], [0.78, 0.34, 0.32]),
    ...pair("tube", coat, [0.27, legs / 2, 0.1], [0.1, legs, 0.1]),
    ...pair("tube", coat, [-0.29, legs / 2, 0.1], [0.11, legs, 0.11]),
    part("ball", coat, [0.52, head, 0], [0.34, 0.29, 0.27]),
    part("ball", accent, [0.68, head - 0.05, 0], [0.24, 0.15, 0.15]),
    part("ball", "#201c1a", [0.8, head - 0.03, 0], [0.06, 0.06, 0.06]),
    ...pair("ball", "#201c1a", [0.62, head + 0.05, 0.1], [0.05, 0.05, 0.05])
  ];
  if (neck > 0) {
    parts.push(part("tube", coat, [0.42, back + 0.12 + neck / 2, 0], [0.17, neck + 0.32, 0.17], [0, 0, -0.35]));
  }
  if (ears === "long") {
    parts.push(...pair("ball", coat, [0.44, head + 0.3, 0.07], [0.1, 0.48, 0.07], [0.12, 0, 0.2]));
  } else if (ears === "round") {
    parts.push(...pair("ball", coat, [0.46, head + 0.15, 0.1], [0.08, 0.13, 0.12]));
  } else {
    parts.push(...pair("cone", coat, [0.46, head + 0.19, 0.09], [0.1, 0.2, 0.1]));
  }
  if (tail === "bushy") {
    parts.push(part("ball", coat, [-0.64, back - 0.02, 0], [0.5, 0.2, 0.2], [0, 0, 0.45]), part("ball", accent, [-0.84, back - 0.13, 0], [0.16, 0.13, 0.13]));
  } else if (tail === "raised") {
    parts.push(part("ball", coat, [-0.55, back + 0.26, 0], [0.24, 0.62, 0.2], [0, 0, 0.3]), part("ball", coat, [-0.72, back + 0.52, 0], [0.3, 0.24, 0.2]));
  } else if (tail === "thin") {
    parts.push(part("tube", coat, [-0.6, back, 0], [0.06, 0.4, 0.06], [0, 0, 1.1]));
  } else {
    parts.push(part("ball", accent, [-0.48, back + 0.08, 0], [0.16, 0.15, 0.14]));
  }
  if (mask) {
    parts.push(...pair("box", mask, [0.6, head + 0.05, 0.1], [0.2, 0.07, 0.06]));
  }
  if (stripes) {
    parts.push(...[-0.25, -0.05, 0.15].map((x) => part("box", stripes, [x, back + 0.08, 0], [0.06, 0.26, 0.37])));
  }
  if (spots) {
    parts.push(...[-0.28, -0.1, 0.08, 0.24].flatMap((x, index) => pair("ball", spots, [x, back + 0.06 + (index % 2) * 0.06, 0.15], [0.07, 0.07, 0.06])));
  }
  for (let point = 0; point < antlers; point += 1) {
    const reach = 0.12 + point * 0.12;
    parts.push(...pair("tube", "#b79a6d", [0.45 - point * 0.05, head + 0.25 + point * 0.13, reach], [0.045, 0.34, 0.045], [0.5, 0, point % 2 ? 0.5 : -0.3]));
  }
  return scaled(parts, size);
}

function bird(size: number, back: string, belly: string, options: { cap?: string; beak?: string; wing?: string; owl?: boolean } = {}): Part[] {
  const { cap = back, beak = "#4a4238", wing = back, owl = false } = options;
  return scaled(
    [
      part("ball", back, [0, 0.36, 0], [0.62, 0.52, 0.46], [0, 0, 0.45]),
      part("ball", belly, [0.1, 0.34, 0], [0.5, 0.46, 0.4], [0, 0, 0.45]),
      part("ball", cap, [0.24, 0.68, 0], owl ? [0.44, 0.42, 0.46] : [0.34, 0.33, 0.33]),
      part("cone", beak, [owl ? 0.46 : 0.46, 0.66, 0], [0.1, 0.2, 0.1], [0, 0, -Math.PI / 2]),
      ...pair("ball", owl ? "#f0c14b" : "#1d1a18", [0.38, 0.73, owl ? 0.11 : 0.12], owl ? [0.12, 0.14, 0.14] : [0.06, 0.06, 0.06]),
      ...pair("ball", wing, [-0.08, 0.4, 0.23], [0.52, 0.32, 0.1], [0, 0, 0.45]),
      part("box", wing, [-0.42, 0.18, 0], [0.4, 0.05, 0.18], [0, 0, 0.55]),
      ...pair("tube", "#6b5a45", [0.04, 0.06, 0.08], [0.05, 0.14, 0.05])
    ],
    size
  );
}

const butterfly = (wing: string, mark: string): Part[] => [
  part("ball", "#2a2320", [0, 0.3, 0], [0.42, 0.08, 0.08]),
  ...pair("ball", wing, [0.08, 0.38, 0.22], [0.36, 0.04, 0.42], [-0.45, 0.3, 0]),
  ...pair("ball", wing, [-0.14, 0.35, 0.18], [0.28, 0.04, 0.32], [-0.45, -0.3, 0]),
  ...pair("ball", mark, [0.12, 0.44, 0.3], [0.14, 0.05, 0.14], [-0.45, 0, 0])
];

const bat = (coat: string, ears: number): Part[] => [
  part("ball", coat, [0, 0.3, 0], [0.34, 0.24, 0.22]),
  part("ball", coat, [0.2, 0.36, 0], [0.2, 0.18, 0.18]),
  ...pair("cone", coat, [0.18, 0.44 + ears / 2, 0.06], [0.08, ears, 0.06]),
  ...pair("cone", "#4a3b36", [0, 0.36, 0.32], [0.36, 0.5, 0.05], [Math.PI / 2 - 0.25, 0, 0]),
  ...pair("cone", "#5b4941", [-0.06, 0.4, 0.58], [0.3, 0.36, 0.04], [Math.PI / 2 + 0.25, 0, 0])
];

const mushroom = (cap: string, stem: string, shape: "ball" | "cone", spots?: string): Part[] =>
  ([[0, 0, 1], [0.32, 0.2, 0.65], [-0.26, 0.24, 0.55]] as const).flatMap(([x, z, size]) =>
    scaled(
      [
        part("tube", stem, [0, 0.22, 0], [0.16, 0.44, 0.16]),
        part("ball", stem, [0, 0.42, 0], [0.46, 0.08, 0.46]),
        part(shape, cap, [0, 0.5, 0], [0.56, shape === "ball" ? 0.34 : 0.26, 0.56], shape === "cone" ? [Math.PI, 0, 0] : undefined),
        ...(spots ? [[0.12, 0.65, 0.05], [-0.1, 0.64, 0.1], [0, 0.63, -0.14], [0.02, 0.6, 0.2]].map(([a, b, c]) => part("ball", spots, [a, b, c], [0.09, 0.05, 0.09])) : [])
      ],
      size,
      [x, 0, z]
    )
  );

const frog = (skin: string, belly: string): Part[] => [
  part("ball", skin, [0, 0.17, 0], [0.5, 0.3, 0.4], [0, 0, 0.25]),
  part("ball", belly, [0.12, 0.13, 0], [0.34, 0.2, 0.34]),
  ...pair("ball", "#e4c65a", [0.16, 0.32, 0.12], [0.1, 0.1, 0.1]),
  ...pair("ball", "#1d1a18", [0.2, 0.33, 0.14], [0.05, 0.06, 0.05]),
  ...pair("ball", skin, [-0.14, 0.1, 0.22], [0.34, 0.16, 0.14]),
  ...pair("ball", skin, [0.2, 0.05, 0.18], [0.16, 0.08, 0.1])
];

const insect = (body: string, sheen: string, wings: boolean): Part[] => [
  part("ball", body, [-0.12, 0.2, 0], [0.36, 0.2, 0.22]),
  part("ball", sheen, [0.08, 0.2, 0], [0.18, 0.18, 0.18]),
  part("ball", body, [0.22, 0.2, 0], [0.14, 0.14, 0.14]),
  ...[-0.12, 0.02, 0.14].flatMap((x) => pair("tube", body, [x, 0.1, 0.14], [0.03, 0.22, 0.03], [-0.6, 0, 0])),
  ...(wings ? pair("ball", "#dbe7ee", [-0.06, 0.34, 0.14], [0.34, 0.03, 0.16], [-0.4, 0.5, 0]) : [])
];

const leaves = (color: string, count: number, length: number, lean: number): Part[] =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    return part("ball", color, [Math.cos(angle) * length * 0.35, length * 0.3, Math.sin(angle) * length * 0.35], [length, 0.05, 0.16], [0, -angle, lean]);
  });
const scatter = (shape: Part["shape"], color: string, size: Triple, places: Triple[]): Part[] => places.map((at) => part(shape, color, at, size));

const deerCoat = { legs: 0.5, neck: 0.22, ears: "round" } as const;

const dwellers: Record<Exclude<SpeciesId, TreeSpecies>, () => Part[]> = {
  "european-hare": () => quadruped({ size: 0.55, coat: "#a9855c", accent: "#efe4d2", legs: 0.16, ears: "long" }),
  "european-badger": () => quadruped({ size: 0.75, coat: "#6d6c6a", accent: "#e9e6de", legs: 0.16, ears: "round", mask: "#1f1e1d" }),
  "red-fox": () => quadruped({ size: 0.75, coat: "#cf6426", accent: "#f3e8d8", legs: 0.28, tail: "bushy" }),
  raccoon: () => quadruped({ size: 0.68, coat: "#7f7c76", accent: "#d6d1c5", legs: 0.18, ears: "round", tail: "bushy", mask: "#262423" }),
  "wild-boar": () => quadruped({ size: 0.95, coat: "#4b3d33", accent: "#6a584a", legs: 0.24, tail: "thin" }),
  squeaker: () => quadruped({ size: 0.5, coat: "#9b6b3f", accent: "#c59a68", legs: 0.22, tail: "thin", stripes: "#ecd3a5" }),
  "roe-deer": () => quadruped({ ...deerCoat, size: 0.85, coat: "#b0713f", accent: "#e8d3b5", antlers: 1 }),
  "red-deer": () => quadruped({ ...deerCoat, size: 1.1, coat: "#8a4b2b", accent: "#c99f77", antlers: 3 }),
  "fallow-deer": () => quadruped({ ...deerCoat, size: 0.95, coat: "#b77b45", accent: "#f0e2c8", antlers: 2, spots: "#f6ecd8" }),
  "brown-bear": () => quadruped({ size: 1.25, coat: "#6b4326", accent: "#8a5d3a", legs: 0.22, ears: "round" }),
  "beech-marten": () => quadruped({ size: 0.6, coat: "#6e5139", accent: "#f0e6d5", legs: 0.14, ears: "round", tail: "bushy" }),
  lynx: () => quadruped({ size: 0.85, coat: "#c69a62", accent: "#efe1c8", legs: 0.32, spots: "#5d4327" }),
  wolf: () => quadruped({ size: 0.95, coat: "#7d8085", accent: "#cfcfca", legs: 0.36, tail: "bushy" }),
  "european-fat-dormouse": () => quadruped({ size: 0.45, coat: "#9a9a99", accent: "#eeeae2", legs: 0.1, ears: "round", tail: "bushy" }),
  "red-squirrel": () => quadruped({ size: 0.5, coat: "#b5491f", accent: "#f3e4d1", legs: 0.12, tail: "raised" }),
  mole: () => [
    part("ball", "#6b4d35", [-0.1, 0.06, 0], [0.95, 0.3, 0.85]),
    part("ball", "#2f2b2c", [0.12, 0.26, 0], [0.5, 0.3, 0.3], [0, 0, 0.3]),
    part("cone", "#e2a79b", [0.42, 0.34, 0], [0.1, 0.2, 0.1], [0, 0, -1.4]),
    ...pair("ball", "#e2a79b", [0.3, 0.19, 0.19], [0.17, 0.07, 0.15])
  ],
  hedgehog: () => [
    part("ball", "#6a5440", [-0.04, 0.22, 0], [0.6, 0.42, 0.46]),
    part("ball", "#d9b98f", [0.27, 0.16, 0], [0.28, 0.2, 0.22]),
    part("ball", "#201c1a", [0.42, 0.17, 0], [0.07, 0.07, 0.07]),
    ...Array.from({ length: 21 }, (_, index) => {
      const along = ((index % 7) / 6) * 0.46 - 0.28;
      const tilt = (Math.floor(index / 7) - 1) * 0.8;
      return part("cone", index % 2 ? "#4a382a" : "#8d745a", [along, 0.24 + Math.cos(tilt) * 0.2, Math.sin(tilt) * 0.22], [0.08, 0.2, 0.08], [tilt, 0, 0.35]);
    })
  ],
  "greater-horseshoe-bat": () => bat("#8d6f57", 0.14),
  "brown-long-eared-bat": () => bat("#9b7a57", 0.32),
  "barbastelle-bat": () => bat("#3d3431", 0.14),
  "bechsteins-bat": () => bat("#a5714a", 0.22),
  "great-spotted-woodpecker": () => bird(0.6, "#22201f", "#f1ece0", { cap: "#b82f27", wing: "#3a3736" }),
  chaffinch: () => bird(0.45, "#8a5a3c", "#d58c6b", { cap: "#7b93a4" }),
  bullfinch: () => bird(0.48, "#77818a", "#dc5038", { cap: "#26262a" }),
  "tawny-owl": () => bird(0.75, "#8a6442", "#c6a278", { owl: true, beak: "#d8b65c" }),
  "eurasian-jay": () => bird(0.6, "#b98a6d", "#d5ad92", { wing: "#3f7fb8" }),
  goshawk: () => bird(0.8, "#5e6a73", "#e3e1d9", { beak: "#d8a935" }),
  "large-tortoiseshell": () => butterfly("#d9822b", "#3b2a1c"),
  "camberwell-beauty": () => butterfly("#5a2430", "#efdc9a"),
  "purple-emperor": () => butterfly("#5b3fa3", "#f1eefb"),
  "silver-washed-fritillary": () => butterfly("#e39a35", "#6f4319"),
  "peacock-butterfly": () => butterfly("#b13a2a", "#4d8fd0"),
  gnat: () => insect("#4d4741", "#6b625a", true),
  "violet-carpenter-bee": () => insect("#2a2440", "#5a3fa0", true),
  "wood-ant": () => [...insect("#7a2f1c", "#9b4128", false), ...scaled(insect("#7a2f1c", "#9b4128", false), 0.8, [0.1, 0, 0.42]), ...scaled(insect("#7a2f1c", "#9b4128", false), 0.8, [-0.2, 0, -0.42])],
  "stag-beetle": () => [
    ...scaled(insect("#4a2418", "#2b1712", false), 1.4),
    ...pair("tube", "#7a3320", [0.5, 0.3, 0.09], [0.05, 0.32, 0.05], [0, 0, -1.3])
  ],
  fireflies: () => scatter("ball", "#fff27a", [0.13, 0.13, 0.13], [[0, 0.3, 0], [0.35, 0.6, 0.2], [-0.3, 0.75, 0.1], [0.15, 0.95, -0.25], [-0.2, 0.15, -0.3]]),
  "penny-bun": () => mushroom("#7d4a26", "#eadfc7", "ball"),
  "parasol-mushroom": () => mushroom("#cdb08a", "#e6dcc8", "ball", "#7f6241"),
  chanterelle: () => mushroom("#eda928", "#f0bd52", "cone"),
  "fly-agaric": () => mushroom("#cb2a20", "#f5f0e4", "ball", "#fffaf0"),
  blackberries: () => [
    ...scatter("ball", "#3f6f37", [0.5, 0.4, 0.5], [[0, 0.24, 0], [0.3, 0.18, 0.15], [-0.28, 0.2, 0.05], [0.05, 0.2, -0.28]]),
    ...scatter("ball", "#2b1738", [0.12, 0.13, 0.12], [[0.12, 0.42, 0.16], [-0.18, 0.38, 0.2], [0.4, 0.34, 0.25], [-0.38, 0.36, -0.08], [0.1, 0.38, -0.36]])
  ],
  "wild-strawberries": () => [
    ...leaves("#4f8f3c", 7, 0.5, 0.45),
    ...[[0.28, 0.1, 0.2], [-0.24, 0.1, 0.26], [0.05, 0.1, -0.32], [0.38, 0.1, -0.08]].map(([x, y, z]) => part("cone", "#d6293a", [x, y, z], [0.14, 0.18, 0.14], [Math.PI, 0, 0]))
  ],
  "tree-ferns": () => [...leaves("#3f8546", 9, 0.9, 0.7), ...leaves("#5da155", 6, 0.6, 1)],
  moss: () => scatter("ball", "#6fa03c", [0.5, 0.2, 0.5], [[0, 0.06, 0], [0.3, 0.05, 0.18], [-0.28, 0.05, 0.2], [0.05, 0.05, -0.3]]),
  "common-toad": () => frog("#7b6641", "#b9a67c"),
  "tree-frog": () => frog("#69b93a", "#e5eac5"),
  "fire-salamander": () => [
    part("ball", "#1f1d1c", [0, 0.12, 0], [0.62, 0.2, 0.2]),
    part("ball", "#1f1d1c", [0.36, 0.14, 0], [0.24, 0.16, 0.2]),
    part("cone", "#1f1d1c", [-0.46, 0.1, 0], [0.13, 0.5, 0.13], [0, 0, Math.PI / 2]),
    ...pair("ball", "#1f1d1c", [0.2, 0.05, 0.15], [0.09, 0.08, 0.2]),
    ...pair("ball", "#1f1d1c", [-0.2, 0.05, 0.15], [0.09, 0.08, 0.2]),
    ...scatter("ball", "#f4c51f", [0.13, 0.05, 0.09], [[0.16, 0.21, 0.04], [-0.04, 0.22, -0.04], [-0.22, 0.19, 0.03], [0.38, 0.22, 0]])
  ],
  "pond-turtle": () => [
    part("ball", "#4b5b33", [0, 0.2, 0], [0.62, 0.34, 0.52]),
    ...scatter("ball", "#c5b653", [0.09, 0.05, 0.09], [[0, 0.37, 0], [0.16, 0.33, 0.1], [-0.16, 0.33, 0.1], [0.12, 0.33, -0.13], [-0.14, 0.33, -0.12]]),
    part("ball", "#5f6b3c", [0.38, 0.2, 0], [0.22, 0.16, 0.16]),
    ...pair("ball", "#5f6b3c", [0.2, 0.06, 0.22], [0.2, 0.1, 0.13]),
    ...pair("ball", "#5f6b3c", [-0.2, 0.06, 0.22], [0.18, 0.1, 0.13])
  ]
};

// Animals are larger than life next to the trees, so they stay recognisable from afar.
const TREE_SCALE = 0.8;
const DWELLER_SCALE = 1.5;

function partsOf(id: SpeciesId | null): Part[] {
  if (id === null) {
    return scaled(sapling(), DWELLER_SCALE);
  }
  return id in trees
    ? scaled(trees[id as TreeSpecies](), TREE_SCALE)
    : scaled(dwellers[id as Exclude<SpeciesId, TreeSpecies>](), DWELLER_SCALE);
}

const cache = new Map<string, BufferGeometry>();

/** The shared geometry of a species, or of a sapling when the species is unknown. */
export function modelGeometry(id: SpeciesId | null): BufferGeometry {
  const key = id ?? "sapling";
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = build(partsOf(id));
    cache.set(key, geometry);
  }
  return geometry;
}
