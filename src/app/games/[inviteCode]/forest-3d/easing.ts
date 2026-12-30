export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
/** A number that always belongs to the same seed and turn. */
export const vary = (seed: number, turn: number) => (Math.sin(seed * 91.7 + turn * 47.3) * 4375.85) % 1;
export const between = (low: number, high: number, seed: number, turn: number) => low + (high - low) * Math.abs(vary(seed, turn));

export type Keys = [at: number, value: number][];
/** Goes from one value to the next without a jerk. */
export function through(keys: Keys, at: number) {
  const next = keys.findIndex(([moment]) => moment >= at);
  if (next <= 0) {
    return next === 0 ? keys[0][1] : keys[keys.length - 1][1];
  }
  const [[from, low], [to, high]] = [keys[next - 1], keys[next]];
  return low + (high - low) * ease((at - from) / (to - from));
}
