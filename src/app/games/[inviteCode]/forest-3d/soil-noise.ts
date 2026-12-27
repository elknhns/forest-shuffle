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
