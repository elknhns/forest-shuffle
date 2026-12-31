/** A woodpecker drums faster and faster. The sound and the picture of it follow the same knocks. */
export const KNOCKS = 15;
/** When a knock falls, in seconds after the first one, which has the number 0. */
export const knockAt = (knock: number): number => knock * 0.052 - 0.00035 * knock * (knock - 1);
export const DRUM_SECONDS = knockAt(KNOCKS - 1);
