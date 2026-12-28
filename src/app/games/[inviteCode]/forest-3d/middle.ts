/** The id of the island that belongs to nobody, where the deck and the clearing lie. Apart from three.js, so the page can use it at once. */
export const MIDDLE = "middle";

/** Islands belong to seats: somebody has another id while waiting than in the game. */
export const islandOf = (seat: number) => `seat-${seat}`;
