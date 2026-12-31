import { FIRST_ENVIRONMENT, type Environment } from "../../../../game/engine/environment";
import { seededRandom } from "../../../../game/engine/random";
import { onMeadow } from "./meadow-tones";

/** What tells one player's island from another's. Models keep their own colours, so a birch is a birch everywhere. */
export type Biome = {
  name: string;
  /** For the banner, the name above the island and the player's button. */
  color: string;
  /** Readable on that colour. */
  ink: string;
  soil: { earth: string; dry: string; damp: string; crack: string };
  grass: { lush: string; bright: string; straw: string };
  pebbles: [light: string, dark: string];
};

/** The colours of the leaves on the cards. The purple of the Alpine expansion waits for that expansion. */
const biomes: Biome[] = [
  {
    name: "light green",
    color: "#5aa52c",
    ink: "#ffffff",
    soil: { earth: "#8f6d4a", dry: "#b1946c", damp: "#6f5339", crack: "#4f3b29" },
    grass: { lush: "#6d9c33", bright: "#a9d158", straw: "#b5b062" },
    pebbles: ["#a39480", "#6b5a48"]
  },
  {
    name: "blue",
    color: "#2b6cb0",
    ink: "#ffffff",
    soil: { earth: "#7f848a", dry: "#a9adb0", damp: "#5d636b", crack: "#3f444b" },
    grass: { lush: "#33688f", bright: "#79aed0", straw: "#9fb0b4" },
    pebbles: ["#c3c7ca", "#565c64"]
  },
  {
    name: "orange",
    color: "#e0701a",
    ink: "#ffffff",
    soil: { earth: "#a8683f", dry: "#cb9364", damp: "#80482c", crack: "#5c321f" },
    grass: { lush: "#b35a17", bright: "#ea9440", straw: "#cfa55e" },
    pebbles: ["#dcae88", "#7a452e"]
  },
  {
    name: "yellow",
    color: "#ddb20c",
    ink: "#17302c",
    soil: { earth: "#4b4547", dry: "#6b6162", damp: "#353034", crack: "#1f1b1e" },
    grass: { lush: "#b8901f", bright: "#ecd04e", straw: "#a68f52" },
    pebbles: ["#857a7a", "#2c272a"]
  },
  {
    name: "dark green",
    color: "#1f6b3a",
    ink: "#ffffff",
    soil: { earth: "#cbbd9c", dry: "#e7dcbf", damp: "#aa9b7a", crack: "#8f8163" },
    grass: { lush: "#1d5530", bright: "#3f8449", straw: "#83945a" },
    pebbles: ["#f3ecd8", "#9b8d6e"]
  },
  {
    name: "red",
    color: "#b3202c",
    ink: "#ffffff",
    soil: { earth: "#75655b", dry: "#9c8a7c", damp: "#54463e", crack: "#372d28" },
    grass: { lush: "#8d271f", bright: "#cf5138", straw: "#b98a58" },
    pebbles: ["#b7a89b", "#554942"]
  },
  {
    name: "white",
    color: "#eef0e8",
    ink: "#17302c",
    soil: { earth: "#8b7a66", dry: "#ab9b84", damp: "#66594a", crack: "#473d32" },
    grass: { lush: "#b1ab85", bright: "#f3ebca", straw: "#d3c79c" },
    pebbles: ["#d8d2c4", "#7d7365"]
  }
];

const orders = new Map<string, Biome[]>();

/** Every game has an order of its own, which all its players find by themselves. */
function orderOf(game: string): Biome[] {
  let order = orders.get(game);
  if (!order) {
    const random = seededRandom([...game].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261));
    order = [...biomes];
    for (let last = order.length - 1; last > 0; last -= 1) {
      const other = random(last + 1);
      [order[last], order[other]] = [order[other], order[last]];
    }
    orders.set(game, order);
  }
  return order;
}

/** By seat, so everyone at the table sees the same player in the same colours. `game` is the code of the room. */
export function biomeOf(seat: number, game = "", environment: Environment = FIRST_ENVIRONMENT): Biome {
  const order = orderOf(game);
  const biome = order[seat % order.length];
  return environment === "meadow" ? onMeadow(biome) : biome;
}
