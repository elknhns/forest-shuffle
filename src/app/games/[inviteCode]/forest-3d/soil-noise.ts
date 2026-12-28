const fract = (value: number) => value - Math.floor(value);
function hashAt(x: number, y: number): number {
  let [px, py] = [fract(x * 0.1031), fract(y * 0.1137)];
  const shift = px * (py + 33.33) + py * (px + 33.33);
  [px, py] = [px + shift, py + shift];
  return fract((px + py) * px * 97.31);
}
/** The same smooth noise as `soilNoise` in the shaders, for what has to match the painted ground. */
export function noiseAt(x: number, y: number): number {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [partX, partY] = [x - column, y - row].map((part) => part * part * (3 - 2 * part));
  const [top, bottom] = [row, row + 1].map((at) => hashAt(column, at) * (1 - partX) + hashAt(column + 1, at) * partX);
  return top * (1 - partY) + bottom * partY;
}

/** Random numbers and smooth noise from 0 to 1 for the shaders of the ground, the cliffs and the mist. */
export const soilNoise = /* glsl */ `
float soilHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1137));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 97.31);
}
float soilNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 part = fract(p);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(soilHash(cell), soilHash(cell + vec2(1.0, 0.0)), part.x), mix(soilHash(cell + vec2(0.0, 1.0)), soilHash(cell + 1.0), part.x), part.y);
}
`;
