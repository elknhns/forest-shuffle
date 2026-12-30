import { Scene, ShaderChunk, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { createSunlight, SHADE_MS } from "./sunlight";

const places: Record<string, Vector3> = { home: new Vector3(0, 0, 40), middle: new Vector3(), other: new Vector3(0, 0, -40) };
const direction = new Vector3(-1, 0.68, 0.35);

function open() {
  const scene = new Scene();
  const sunlight = createSunlight(scene, (id) => (places[id] ? { position: places[id], radius: 8 } : null));
  const lights = scene.children.filter((child) => "isDirectionalLight" in child) as Array<typeof sunlight.sun>;
  let now = 0;
  const hidden = new Set<string>();
  const draw = (ms = 0, travelling = false) => {
    now += ms;
    sunlight.update(now, { isSeen: (id) => !hidden.has(id), pace: 30, travelling, still: false, presence: 1 });
    const drawnNow = lights.filter(({ shadow }) => shadow.needsUpdate).length;
    lights.forEach(({ shadow }) => (shadow.needsUpdate = false));
    return drawnNow;
  };
  /** How strong the shadows of a place are. */
  const shade = (id: string) => Math.max(0, ...lights.filter(({ target }) => target.position.equals(places[id])).map(({ shadow }) => shadow.intensity));
  const run = (ms: number, travelling = false) => {
    for (let passed = 0; passed < ms; passed += 16) {
      draw(16, travelling);
    }
  };
  sunlight.follow("home", direction);
  draw();
  return { sunlight, lights, hidden, draw, run, shade };
}

describe("the shadows of the sun", () => {
  it("are there from the first picture on, and only one light shines", () => {
    const { lights, shade } = open();
    expect(shade("home")).toBe(1);
    expect(lights.map(({ intensity }) => intensity > 0)).toEqual([true, false]);
  });

  it("come to where the camera flies before it arrives, and stay where it comes from", () => {
    const { sunlight, draw, run, shade } = open();
    sunlight.follow("middle", direction);
    draw(16, true);
    expect(shade("home")).toBe(1);
    run(SHADE_MS + 32, true);
    expect([shade("home"), shade("middle")]).toEqual([1, 1]);
    // Also long after it arrived, as long as the place is in the picture.
    run(5000);
    expect([shade("home"), shade("middle")]).toEqual([1, 1]);
  });

  it("end where nobody can see them", () => {
    const { sunlight, hidden, run, shade } = open();
    sunlight.follow("middle", direction);
    run(500, true);
    hidden.add("home");
    run(16);
    sunlight.follow("other", direction);
    run(SHADE_MS + 48, true);
    expect([shade("middle"), shade("other")]).toEqual([1, 1]);
    expect(shade("home")).toBe(0);
  });

  it("fade out for a third place, and never where the camera just was", () => {
    const { sunlight, draw, run, shade } = open();
    sunlight.follow("middle", direction);
    run(500, true);
    sunlight.follow("other", direction);
    draw(16, true);
    expect(shade("home") + shade("middle")).toBeGreaterThan(1.8);
    run(2 * SHADE_MS + 64, true);
    expect(shade("other")).toBe(1);
    expect([shade("home"), shade("middle")].sort()).toEqual([0, 1]);
  });

  it("are drawn for one place at a time, and seldom where nobody looks closely", () => {
    const { sunlight, draw } = open();
    sunlight.follow("middle", direction);
    draw(16, true);
    const flight = Array.from({ length: 60 }, () => draw(16, true));
    expect(Math.max(...flight)).toBe(1);
    const rest = Array.from({ length: 120 }, () => draw(16)).reduce((sum, count) => sum + count, 0);
    expect(rest).toBeLessThanOrEqual(62);
  });

  it("still fits the shader of this version of three.js", () => {
    expect(ShaderChunk.lights_fragment_begin).toContain("shade = min(shade, getShadow(directionalShadowMap[1]");
    expect(ShaderChunk.lights_fragment_begin).toContain("#elif ( NUM_DIR_LIGHTS > 0 )");
  });
});
