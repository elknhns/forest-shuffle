/** What this device plays. It belongs to the device and not to the room. */
export type SoundSettings = { on: boolean; /** From 0 to 1. */ volume: number; music: boolean };

const KEY = "forest-shuffle:sound";

export function readSound(): SoundSettings {
  let saved: Partial<Record<keyof SoundSettings, unknown>> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // Blocked or broken storage only means that nothing was chosen yet.
  }
  const { on, volume, music } = saved ?? {};
  return { on: on !== false, volume: typeof volume === "number" && volume >= 0 && volume <= 1 ? volume : 0.6, music: music !== false };
}

export function saveSound(settings: SoundSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // The choice still counts until the page is closed.
  }
}
