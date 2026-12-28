/** What tells one player's island from another's. Models keep their own colours, so a birch is a birch everywhere. */
export type Biome = {
  name: string;
  /** For the banner, the name above the island and the player's button. */
  color: string;
  soil: { earth: string; dry: string; damp: string; crack: string };
  grass: { lush: string; bright: string; straw: string };
  pebbles: [light: string, dark: string];
};

const biomes: Biome[] = [
  {
    name: "clay",
    color: "#b5382f",
    soil: { earth: "#8f6d4a", dry: "#b1946c", damp: "#6f5339", crack: "#4f3b29" },
    grass: { lush: "#5f8f38", bright: "#93b956", straw: "#a99a5a" },
    pebbles: ["#a39480", "#6b5a48"]
  },
  {
    name: "slate",
    color: "#2b6cb0",
    soil: { earth: "#7f848a", dry: "#a9adb0", damp: "#5d636b", crack: "#3f444b" },
    grass: { lush: "#75628f", bright: "#ab97c6", straw: "#a69ca6" },
    pebbles: ["#c3c7ca", "#565c64"]
  },
  {
    name: "red sand",
    color: "#c98a12",
    soil: { earth: "#b2623c", dry: "#d38e5f", damp: "#8b452a", crack: "#66301d" },
    grass: { lush: "#7f8431", bright: "#b4b24c", straw: "#c9a25c" },
    pebbles: ["#e0ac83", "#7d412a"]
  },
  {
    name: "volcanic",
    color: "#7a45a8",
    soil: { earth: "#4b4547", dry: "#6b6162", damp: "#353034", crack: "#1f1b1e" },
    grass: { lush: "#b0852a", bright: "#dcb94f", straw: "#8d7647" },
    pebbles: ["#857a7a", "#2c272a"]
  },
  {
    name: "chalk",
    color: "#21804a",
    soil: { earth: "#cbbd9c", dry: "#e7dcbf", damp: "#aa9b7a", crack: "#8f8163" },
    grass: { lush: "#2c6e3c", bright: "#5b9c4b", straw: "#a3a866" },
    pebbles: ["#f3ecd8", "#9b8d6e"]
  }
];

/** By seat, so everyone at the table sees the same player in the same colours. */
export function biomeOf(seat: number): Biome {
  return biomes[seat % biomes.length];
}
