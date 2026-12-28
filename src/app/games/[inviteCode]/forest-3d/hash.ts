/** A number from 0 to 1 that always belongs to the same place, so that everybody sees the same. */
export const hash = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
