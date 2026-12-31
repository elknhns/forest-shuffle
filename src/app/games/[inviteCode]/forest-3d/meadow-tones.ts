import { Color } from "three";

import type { Biome } from "./biomes";

/** In the hollows, on the slopes, and its dry ears. */
export type Tones = readonly [low: string, high: string, ears: string];

/** The land that belongs to nobody. */
const WILD: Tones = ["#8a9468", "#a9ab80", "#c2bd98"];
/** The dull, light grass on which every player starts, by the name of their colours. */
const dull: Record<string, Tones> = {
  "light green": ["#8f9f74", "#aeb98f", "#c6ccaa"],
  blue: ["#7f97a0", "#a0b3b8", "#bfcbca"],
  orange: ["#ab8a70", "#c7a88c", "#d9c3a8"],
  yellow: ["#ada277", "#c7bc90", "#dbd3ae"],
  "dark green": ["#6f8474", "#8b9d8a", "#a9b5a0"],
  red: ["#a07f78", "#bc9a90", "#d0b5a8"],
  white: ["#a5a298", "#bdbab0", "#cecbc1"]
};
/** The grass that a forest brings, in the full colour of its player. */
const lively: Record<string, Tones> = {
  "light green": ["#4a941f", "#86cc38", "#c3d95c"],
  blue: ["#2b6f9f", "#5caad0", "#9ccfe0"],
  orange: ["#b8560f", "#ea8c2c", "#f5b860"],
  yellow: ["#c29a10", "#f0cf38", "#f8e684"],
  "dark green": ["#17622f", "#329a4c", "#86bf68"],
  red: ["#972a1e", "#d1503a", "#ec9470"],
  white: ["#ddd5a4", "#fdf8de", "#fff0b0"]
};

const shade = (color: Color, light: number) => `#${color.clone().multiplyScalar(light).getHexString()}`;

/** Nearly one colour, so that all the land of a player looks the same from the stream to the hills behind it. */
export function fieldOf(name?: string): Color[] {
  const tones = ((name && dull[name]) || WILD).map((tone) => new Color(tone));
  return tones.map((tone) => tone.clone().lerp(tones[1], 0.5));
}

/** The same player's colours, on the grassland of the meadow instead of the soil of the canyon. */
export function onMeadow(biome: Biome): Biome {
  const [low, high, ears] = fieldOf(biome.name);
  const [lush, bright, straw] = lively[biome.name];
  return {
    ...biome,
    soil: { earth: shade(low.clone().lerp(high, 0.5), 0.8), dry: shade(high.clone().lerp(ears, 0.4), 0.75), damp: shade(low, 0.75), crack: shade(low, 0.65) },
    grass: { lush, bright, straw }
  };
}
