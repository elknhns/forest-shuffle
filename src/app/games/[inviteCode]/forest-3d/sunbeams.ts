import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, SpotLight, Vector3, type Scene } from "three";

import { clock } from "./moving-material";
import { soilNoise } from "./soil-noise";

/** How long a beam takes to break through the clouds, or to go. */
export const BEAM_MS = 1400;
/** The gap in the clouds is so high, in forest units, and stands aside of the island by this share of it, towards the sun. */
const [HIGH, LEAN] = [38, 0.55];
/** The beam is narrow where it leaves the clouds; several of them stand inside each other, so that it has a depth. */
const [NARROW, SHELLS] = [0.3, [1, 0.74, 0.46]];
const [AROUND, STEPS] = [56, 10];
const WARM = "#ffdca6";
/** What it adds to the light on the ground. */
const POOL = 2;

const vertexShader = /* glsl */ `
attribute vec3 aAt; // the angle, how far up, and how wide this shell is
uniform float uTime, uWide;
uniform vec2 uLean;
varying float vRay, vUp, vEdge, vNear;
${soilNoise}
void main() {
  vec2 side = vec2(cos(aAt.x), sin(aAt.x));
  float wide = uWide * aAt.z * mix(1.0, ${NARROW}, aAt.y);
  vec3 place = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz + vec3(side.x * wide, aAt.y * ${HIGH.toFixed(1)}, side.y * wide) + vec3(uLean.x, 0.0, uLean.y) * aAt.y * ${HIGH.toFixed(1)};
  // Leaves of cloud pass before the sun, so single rays come and go.
  vec2 at = side * (2.6 + aAt.z) + aAt.z * 23.0 + 60.0;
  vRay = smoothstep(0.3, 0.72, soilNoise(at + uTime * 0.05) * 0.65 + soilNoise(at * 2.7 - uTime * 0.07) * 0.35);
  vUp = aAt.y;
  vec3 toEye = cameraPosition - place;
  // Seen along its skin a shell would show its outline.
  vEdge = abs(dot(side, normalize(toEye.xz + 1e-4)));
  vNear = smoothstep(4.0, 16.0, length(toEye));
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
`;
const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
varying float vRay, vUp, vEdge, vNear;
void main() {
  float fades = smoothstep(0.0, 0.07, vUp) * pow(1.0 - vUp, 0.8);
  gl_FragColor = vec4(uColor, uStrength * fades * vEdge * vEdge * vNear * mix(0.2, 1.0, vRay) * 0.135);
  #include <colorspace_fragment>
}
`;

function shells(): BufferGeometry {
  const [at, index]: [number[], number[]] = [[], []];
  for (const wide of SHELLS) {
    const first = at.length / 3;
    for (let step = 0; step <= STEPS; step += 1) {
      for (let turn = 0; turn <= AROUND; turn += 1) {
        at.push((turn / AROUND) * Math.PI * 2, step / STEPS, wide);
        if (step < STEPS && turn < AROUND) {
          const corner = first + step * (AROUND + 1) + turn;
          index.push(corner, corner + 1, corner + AROUND + 1, corner + 1, corner + AROUND + 2, corner + AROUND + 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("aAt", new BufferAttribute(new Float32Array(at), 3));
  // three.js counts the points by this one, although the shader finds their places itself.
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  return geometry;
}

/** An island as the light finds it. */
type Lit = { position: Vector3; radius: number };
type Beam = { mesh: Mesh<BufferGeometry, ShaderMaterial>; strength: number };

/** The light of one beam, which is still off. */
export function beamOn(shape: BufferGeometry): Beam["mesh"] {
  const uniforms = { uTime: clock, uWide: { value: 1 }, uLean: { value: [0, 0] }, uColor: { value: new Color(WARM) }, uStrength: { value: 0 } };
  const mesh = new Mesh(shape, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }));
  mesh.name = "sunbeam";
  mesh.frustumCulled = false;
  // After the sky and the mist, which it shines through.
  mesh.renderOrder = 12;
  return mesh;
}

/** The sun breaks through the clouds above an island: whoever is to play, and in the end whoever has won, stands in its light. */
export function createSunbeams(scene: Scene, litAt: (id: string) => Lit | null) {
  const geometry = shells();
  const beams = new Map<string, Beam>();
  // One warm light for the ground and everything on it. It is always there, because another number of lights would need new shaders.
  const pool = new SpotLight(new Color(WARM), 0, 0, 0.3, 0.55, 0);
  pool.name = "sunbeam-pool";
  scene.add(pool, pool.target);
  let wanted: string[] = [];
  let [poolId, poolStrength]: [string | null, number] = [null, 0];
  const lean = new Vector3();
  let changedAt: number | null = null;

  function beamOf(id: string): Beam {
    const known = beams.get(id);
    if (known) {
      return known;
    }
    const mesh = beamOn(geometry);
    scene.add(mesh);
    const beam = { mesh, strength: 0 };
    beams.set(id, beam);
    return beam;
  }

  function drop(id: string, { mesh }: Beam) {
    scene.remove(mesh);
    mesh.material.dispose();
    beams.delete(id);
  }

  return {
    /** On these islands and no others. */
    shine(ids: string[]) {
      wanted = ids;
    },
    /** `towards` points to the sun, `presence` is how much of the models can be seen. Returns whether a beam still comes or goes. */
    update(now: number, towards: Vector3, { presence, still }: { presence: number; still: boolean }): boolean {
      const step = still ? 1 : (now - (changedAt ?? now)) / BEAM_MS;
      changedAt = now;
      lean.set(towards.x, 0, towards.z).setLength(LEAN);
      let changes = false;
      wanted.filter((id) => litAt(id)).forEach(beamOf);
      beams.forEach((beam, id) => {
        const lit = litAt(id);
        const goal = lit && wanted.includes(id) ? 1 : 0;
        beam.strength = goal > beam.strength ? Math.min(goal, beam.strength + step) : Math.max(goal, beam.strength - step);
        if (!lit || (goal === 0 && beam.strength === 0)) {
          drop(id, beam);
          return;
        }
        changes ||= beam.strength !== goal;
        const { uniforms } = beam.mesh.material;
        beam.mesh.position.set(lit.position.x, 0, lit.position.z);
        beam.mesh.visible = presence > 0;
        uniforms.uWide.value = lit.radius * 0.92;
        uniforms.uLean.value = [lean.x, lean.z];
        uniforms.uStrength.value = beam.strength * beam.strength * (3 - 2 * beam.strength) * presence;
      });
      // Several winners share the first place, so the ground of none of them is brighter.
      const place = wanted.length === 1 ? wanted[0] : null;
      if (poolStrength === 0) {
        poolId = place;
      }
      const lit = poolId === null ? null : litAt(poolId);
      const goal = lit && poolId === place ? 1 : 0;
      poolStrength = goal > poolStrength ? Math.min(goal, poolStrength + step * 1.4) : Math.max(goal, poolStrength - step * 1.4);
      if (lit) {
        pool.target.position.set(lit.position.x, 0, lit.position.z);
        pool.position.copy(pool.target.position).addScaledVector(lean, HIGH).setY(HIGH);
        pool.angle = Math.atan((lit.radius * 1.05) / pool.position.distanceTo(pool.target.position));
      }
      pool.intensity = POOL * poolStrength * presence;
      return changes || poolStrength !== goal || poolId !== place;
    },
    /** Where the brightest beam leaves the clouds, and how strong it is. */
    gap(): { at: Vector3; strength: number } | null {
      const [first] = [...beams.values()].sort((a, b) => b.strength - a.strength);
      return first ? { at: first.mesh.position.clone().addScaledVector(lean, HIGH).setY(HIGH), strength: first.strength } : null;
    },
    dispose() {
      beams.forEach((beam, id) => drop(id, beam));
      geometry.dispose();
      pool.dispose();
    }
  };
}
