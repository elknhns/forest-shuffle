/** Small dents out of the same noise that paints a surface, so nothing has to be loaded. Goes before `main`; `height` is in metres. */
export const bumps = /* glsl */ `
vec3 bumped(vec3 normal, float height) {
  vec3 right = dFdx(vViewPosition);
  vec3 up = dFdy(vViewPosition);
  vec3 across = cross(up, normal);
  vec3 along = cross(normal, right);
  float area = dot(right, across);
  return normalize(abs(area) * normal - sign(area) * (dFdx(height) * across + dFdy(height) * along));
}
`;
