import { Vector3, type BufferGeometry } from "three";

/** From here up a plant has leaves, as a share of its height, where its model does not say so itself. */
const LEAVES_FROM = 0.36;
/** The outline of a crown is known well enough from this many sides. */
const SIDES = 96;
const UP = new Vector3(0, 1, 0);

const crowns = new WeakMap<BufferGeometry, Vector3[]>();

/** The outermost leaves of a tree, as places in its model. */
export function crownOf(geometry: BufferGeometry): Vector3[] {
  const known = crowns.get(geometry);
  if (known) {
    return known;
  }
  const [position, grain] = [geometry.getAttribute("position"), geometry.getAttribute("aGrain")];
  const all = Array.from({ length: position.count }, (_, index) => new Vector3().fromBufferAttribute(position, index));
  const marked = grain ? all.filter((_, index) => grain.getX(index) < 0) : [];
  const top = all.reduce((highest, { y }) => Math.max(highest, y), 0);
  const leaves = marked.length > 0 ? marked : all.filter(({ y }) => y >= top * LEAVES_FROM);
  const crown = new Set<Vector3>();
  for (let side = 0; side < SIDES; side += 1) {
    // Evenly spread over a ball.
    const y = 1 - (2 * side + 1) / SIDES;
    const around = side * Math.PI * (3 - Math.sqrt(5));
    const flat = Math.sqrt(1 - y * y);
    const way = new Vector3(Math.cos(around) * flat, y, Math.sin(around) * flat);
    crown.add(leaves.reduce((furthest, leaf) => (leaf.dot(way) > furthest.dot(way) ? leaf : furthest)));
  }
  crowns.set(geometry, [...crown]);
  return [...crown];
}

/**
 * How near a camera can come so that all these places just fit into the picture, and what it has to look at.
 * `way` leads from there to the camera; the slopes are those of the edges of the picture.
 */
export function frameOf(places: Vector3[], way: Vector3, { across, up }: { across: number; up: number }): { at: Vector3; away: number } {
  const ahead = way.clone().normalize().negate();
  const right = ahead.clone().cross(UP).normalize();
  const upwards = right.clone().cross(ahead);
  const middle = places.reduce((sum, place) => sum.add(place), new Vector3()).divideScalar(places.length);
  const offsets = places.map((place) => place.clone().sub(middle));
  /** The nearest distance at which both edges just touch, and the middle between them. */
  const fit = (axis: Vector3, slope: number) => {
    const reach = (sign: number) => Math.max(...offsets.map((offset) => (sign * offset.dot(axis)) / slope - offset.dot(ahead)));
    const [one, other] = [reach(1), reach(-1)];
    return { away: (one + other) / 2, shift: (slope * (one - other)) / 2 };
  };
  const [wide, high] = [fit(right, across), fit(upwards, up)];
  return { at: middle.addScaledVector(right, wide.shift).addScaledVector(upwards, high.shift), away: Math.max(wide.away, high.away) };
}
