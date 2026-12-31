export type Level = "low" | "medium" | "high";
/** How this device draws the world. It belongs to the device and not to the room. */
export type Graphics = { quality: "auto" | Level; frameRate: 30 | 60 | null; showRate: boolean; /** Moves are watched in the 3D view, also by whoever plays in the cards view. */ movesIn3d: boolean };

/** What may be spared. Trees, animals, names and cards never are: they are part of the game. */
export const levels: Record<Level, { pixels: number; shadowMap: number; shadowMs: number; closeUp: number; flakes: readonly [number, number]; /** Banks of mist above the canyon. */ veils: number; /** Bark, ground and rock look like photographs of them. */ photos: boolean; /** How much of the tall grass of the meadow grows. */ grass: number }> = {
  low: { pixels: 1, shadowMap: 1024, shadowMs: 250, closeUp: 6, flakes: [450, 650], veils: 1, photos: false, grass: 0.45 },
  medium: { pixels: 1.5, shadowMap: 1024, shadowMs: 90, closeUp: 10, flakes: [1000, 1300], veils: 2, photos: true, grass: 0.75 },
  high: { pixels: 2, shadowMap: 2048, shadowMs: 30, closeUp: 18, flakes: [1800, 2200], veils: 3, photos: true, grass: 1 }
};

const KEY = "forest-shuffle:graphics";

/** Phones (`coarse`) start with fewer pictures a second, to stay cool. */
export function readGraphics(coarse: boolean): Graphics {
  let saved: Partial<Record<keyof Graphics, unknown>> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // Blocked or broken storage only means that nothing was chosen yet.
  }
  const { quality, frameRate, showRate, movesIn3d } = saved ?? {};
  return {
    quality: quality === "low" || quality === "medium" || quality === "high" ? quality : "auto",
    frameRate: frameRate === 30 || frameRate === 60 || frameRate === null ? frameRate : coarse ? 30 : 60,
    showRate: showRate === true,
    movesIn3d: movesIn3d !== false
  };
}

export function saveGraphics(graphics: Graphics): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(graphics));
  } catch {
    // The choice still counts until the page is closed.
  }
}
