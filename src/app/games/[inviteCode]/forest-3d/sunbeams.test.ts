import { Scene, ShaderChunk, Vector3, type SpotLight } from "three";
import { describe, expect, it } from "vitest";

import "./ground-haze";
import { BEAM_MS, createSunbeams } from "./sunbeams";

const places: Record<string, Vector3> = { ana: new Vector3(0, 0, 40), budi: new Vector3(0, 0, -40) };

function open() {
  const scene = new Scene();
  const beams = createSunbeams(scene, (id) => (places[id] ? { position: places[id], radius: 8 } : null));
  const pool = scene.getObjectByName("sunbeam-pool") as SpotLight;
  let now = 0;
  const run = (ms: number, more: { presence?: number; still?: boolean } = {}) => {
    let busy = false;
    for (let passed = 0; passed < ms; passed += 20) {
      now += 20;
      busy = beams.update(now, new Vector3(-1, 0.68, 0.35), { presence: 1, still: false, ...more });
    }
    return busy;
  };
  return { scene, beams, pool, run, shafts: () => scene.getObjectsByProperty("name", "sunbeam").length };
}

describe("the beam of sunlight", () => {
  it("comes slowly, and the ground of the next player is lit after that of the one before", () => {
    const { beams, pool, run, shafts } = open();
    beams.shine(["ana"]);
    expect(run(BEAM_MS / 2)).toBe(true);
    const half = pool.intensity;
    expect(run(BEAM_MS)).toBe(false);
    expect(pool.intensity).toBeGreaterThan(half);
    expect(pool.target.position.z).toBe(40);
    beams.shine(["budi"]);
    run(200);
    expect(shafts()).toBe(2);
    expect(pool.target.position.z).toBe(40);
    run(3 * BEAM_MS);
    expect(shafts()).toBe(1);
    expect(pool.target.position.z).toBe(-40);
  });

  it("shines on several winners alike", () => {
    const { beams, pool, run, shafts } = open();
    beams.shine(["ana", "budi"]);
    run(3 * BEAM_MS);
    expect(shafts()).toBe(2);
    expect(pool.intensity).toBe(0);
  });

  it("is simply there for whoever wants less motion, and goes with the models behind the cards", () => {
    const { beams, pool, run } = open();
    beams.shine(["ana"]);
    expect(run(20, { still: true })).toBe(false);
    expect(pool.intensity).toBeGreaterThan(0);
    run(20, { still: true, presence: 0 });
    expect(pool.intensity).toBe(0);
  });

  it("finds the haze of this version of three.js", () => {
    expect(ShaderChunk.fog_vertex).toContain("vFogHeight =");
    expect(ShaderChunk.fog_fragment).toContain("fogThick * fogThick");
  });
});
