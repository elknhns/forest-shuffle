import { BoxGeometry, Float32BufferAttribute, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { crownOf, frameOf } from "./framing";

describe("the picture of a tree", () => {
  const crown = [[-2, 2, 0], [2.4, 3, 0.5], [0, 6, 0], [0, 3, 2.1], [0.3, 1.8, -1.9]].map(([x, y, z]) => new Vector3(x, y, z));
  const way = new Vector3(0.3, 0.42, 1);

  it.each([["wide", 2.2], ["square", 1], ["narrow", 0.45]])("is filled by the crown up to its edges, however %s it is", (_, aspect) => {
    const camera = new PerspectiveCamera(40, aspect, 0.1, 500);
    const up = Math.tan((40 * Math.PI) / 360);
    const { at, away } = frameOf(crown, way, { across: up * aspect, up });
    camera.position.copy(at).add(way.clone().setLength(away));
    camera.lookAt(at);
    camera.updateMatrixWorld();
    const seen = crown.map((place) => place.clone().project(camera));
    const [x, y] = [seen.map((place) => place.x), seen.map((place) => place.y)];
    for (const value of [...x, ...y]) {
      expect(Math.abs(value)).toBeLessThan(1.0001);
    }
    // Two edges that lie opposite each other are touched.
    expect(Math.max(Math.min(Math.max(...x), -Math.min(...x)), Math.min(Math.max(...y), -Math.min(...y)))).toBeCloseTo(1);
  });

  it("leaves out the trunk", () => {
    const plain = new BoxGeometry(1, 4, 1, 1, 8, 1).translate(0, 2, 0);
    expect(Math.min(...crownOf(plain).map(({ y }) => y))).toBeCloseTo(1.5);
    const marked = plain.clone();
    const position = marked.getAttribute("position");
    marked.setAttribute("aGrain", new Float32BufferAttribute(Array.from({ length: position.count }, (_, index) => (position.getY(index) > 2.9 ? -1 : 1)), 1));
    expect(Math.min(...crownOf(marked).map(({ y }) => y))).toBeCloseTo(3);
  });
});
