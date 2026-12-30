import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, Object3D, Points, RingGeometry, ShaderMaterial, type Vector3 } from "three";

import { PLANTED } from "../../../../game/scene-time";
import type { Biome } from "./biomes";
import { smooth } from "./camera";
import type { Pose } from "./flying-cards";
import { hash } from "./hash";
import { soilNoise } from "./soil-noise";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** A hand presses three times: when each push begins and ends, and how deep the card is by then. */
const PUSHES = [
  { from: 0, to: 0.24, deep: 0.26 },
  { from: 0.36, to: 0.6, deep: 0.58 },
  { from: 0.72, to: 1, deep: 1 }
];

/** How much of the card is in the ground, from 0 to 1. */
export function pressedAt(share: number): number {
  return PUSHES.reduce((deep, push, index) => {
    const before = index === 0 ? 0 : PUSHES[index - 1].deep;
    return deep + (push.deep - before) * smooth(clamp((share - push.from) / (push.to - push.from)));
  }, 0);
}

/** The way of a card into the ground: `stand` is where it stands on it, and `high` how tall it is. */
export const pressed = (stand: Pose, high: number) => (share: number): Pose => ({ ...stand, position: stand.position.clone().setY(stand.position.y - pressedAt(share) * high * 1.12) });

/** The heap of loose earth: how wide and high it is, how long it needs to open, and to settle again, in milliseconds. */
const HEAP = { wide: 0.98, deep: 0.62, high: 0.24, opensMs: 260, settlesMs: 2600 };
const CRUMBS = 84;
const CRUMB_MS = 1500;
const FALLS = 9;
const GLOW_MS = 1100;

/** Loose earth, higher in the middle and with an uneven rim. It is as wide as 1 and as high as 1. */
function heapShape(soil: Biome["soil"]): BufferGeometry {
  const [rings, parts] = [9, 30];
  const [positions, colors, faces]: number[][] = [[], [], []];
  const [damp, earth, dry] = [soil.damp, soil.earth, soil.dry].map((shade) => new Color(shade));
  for (let ring = 0; ring <= rings; ring += 1) {
    for (let part = 0; part < parts; part += 1) {
      const angle = (part / parts) * Math.PI * 2;
      const away = ring / rings;
      const rough = hash(ring * 3 + 1, part * 5 + 2);
      const edge = 0.86 + hash(part, 3) * 0.24;
      // The middle is pushed in a little, where the card goes down.
      const high = ring === rings ? -0.12 : Math.max(0, (1 - away ** 2.2) * (0.72 + rough * 0.5) - 0.38 * Math.exp(-away * away * 22));
      positions.push(Math.cos(angle) * away * edge, high, Math.sin(angle) * away * edge);
      const shade = damp.clone().lerp(earth, rough).lerp(dry, away > 0.75 ? rough * 0.35 : 0);
      colors.push(shade.r, shade.g, shade.b);
      if (ring < rings) {
        const [here, next, out, outNext] = [ring * parts + part, ring * parts + ((part + 1) % parts), (ring + 1) * parts + part, (ring + 1) * parts + ((part + 1) % parts)];
        faces.push(here, next, out, next, outNext, out);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

const cloudVertex = /* glsl */ `
uniform float uAge, uScale;
attribute vec3 aSpeed;
attribute vec4 aLife; // when it begins, how long it lasts, its size at the end, and its seed
attribute vec3 color;
varying vec3 vColor;
varying float vShown, vSeed;
void main() {
  float age = uAge - aLife.x;
  float share = clamp(age / aLife.y, 0.0, 1.0);
  // The air soon stops what is as light as dust.
  vec4 seen = modelViewMatrix * vec4(position + aSpeed * (1.0 - exp(-2.4 * max(age, 0.0))) / 2.4, 1.0);
  gl_Position = projectionMatrix * seen;
  vShown = step(0.0, age) * smoothstep(0.0, 0.12, share) * (1.0 - smoothstep(0.3, 1.0, share));
  gl_PointSize = vShown > 0.0 ? aLife.z * mix(0.35, 1.0, sqrt(share)) * uScale / -seen.z : 0.0;
  vColor = color;
  vSeed = aLife.w;
}
`;
const cloudFragment = /* glsl */ `
uniform float uStrength;
varying vec3 vColor;
varying float vShown, vSeed;
${soilNoise}
void main() {
  vec2 at = gl_PointCoord - 0.5;
  float rough = soilNoise(gl_PointCoord * 3.0 + vSeed * 40.0);
  float soft = smoothstep(0.5, 0.05, length(at) + (rough - 0.5) * 0.28 * uStrength);
  gl_FragColor = vec4(vColor, soft * vShown * mix(1.0, 0.42, uStrength));
  #include <colorspace_fragment>
}
`;

type Puff = { at: [number, number, number]; speed: [number, number, number]; life: [begins: number, lasts: number, size: number, seed: number]; color: Color };

function cloudOf(puffs: Puff[], isDust: boolean) {
  const geometry = new BufferGeometry();
  const attribute = (name: string, size: number, of: (puff: Puff) => number[]) => geometry.setAttribute(name, new Float32BufferAttribute(puffs.flatMap(of), size));
  attribute("position", 3, ({ at }) => at);
  attribute("aSpeed", 3, ({ speed }) => speed);
  attribute("aLife", 4, ({ life }) => life);
  attribute("color", 3, ({ color }) => color.toArray());
  const uniforms = { uAge: { value: -1 }, uScale: { value: 800 }, uStrength: { value: isDust ? 1 : 0 } };
  const cloud = new Points(geometry, new ShaderMaterial({ vertexShader: cloudVertex, fragmentShader: cloudFragment, uniforms, transparent: true, depthWrite: false, blending: isDust ? NormalBlending : AdditiveBlending }));
  cloud.frustumCulled = false;
  return { cloud, uniforms };
}

/** Everything that happens on the ground while one card is planted. The clock begins when the card touches it. */
function createDig(soil: Biome["soil"], size: number, shines: boolean) {
  const group = new Group();
  group.name = "dig";
  const seconds = PLANTED.pressMs / 1000;
  // The last push lets the new life out.
  const wakes = PLANTED.wakesMs / 1000;
  const heap = new Mesh(heapShape(soil), new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  heap.receiveShadow = true;
  heap.castShadow = true;

  const crumbShape = new IcosahedronGeometry(1, 0);
  const crumbs = new InstancedMesh(crumbShape, new MeshStandardMaterial({ roughness: 1, flatShading: true }), CRUMBS);
  crumbs.frustumCulled = false;
  const shades = [soil.damp, soil.earth, soil.crack].map((shade) => new Color(shade));
  const flights = Array.from({ length: CRUMBS }, (_, index) => {
    const [a, b, c, d] = [1, 2, 3, 4].map((salt) => hash(index + salt * 11, salt * 7 + 3));
    crumbs.setColorAt(index, shades[index % shades.length]);
    // A few fly with each push, and most with the last one, when something comes up.
    const push = index % 7;
    const begins = push < 2 ? PUSHES[0].to * seconds * 0.4 : push < 4 ? (PUSHES[1].from + 0.08) * seconds : wakes;
    const strength = push < 4 ? 0.6 : 1;
    const angle = a * Math.PI * 2;
    return { angle, begins: begins + d * 0.06, out: (0.5 + b * 1.5) * strength, up: (1.2 + c * 2.1) * strength, size: 0.018 + d ** 2 * 0.05, spin: 4 + b * 9 };
  });

  const pale = new Color(soil.dry).lerp(new Color("#d9c8ac"), 0.35);
  const dust = cloudOf(
    Array.from({ length: 34 }, (_, index): Puff => {
      const [a, b, c] = [1, 2, 3].map((salt) => hash(index + salt * 5, salt + 21));
      const late = index % 2 === 0;
      const angle = a * Math.PI * 2;
      return { at: [Math.cos(angle) * 0.4, 0.08 + c * 0.1, Math.sin(angle) * 0.3], speed: [Math.cos(angle) * (0.8 + b * 1.7), 0.35 + c * (late ? 1.7 : 0.6), Math.sin(angle) * (0.6 + b * 1.4)], life: [late ? wakes : b * seconds * 0.6, 0.9 + c * 1.1, 0.55 + b * 0.8, a], color: pale };
    }),
    true
  );
  const gold = [new Color("#ffd98a"), new Color("#fff1c4"), new Color("#c8e88a")];
  const sparks = cloudOf(
    Array.from({ length: 38 }, (_, index): Puff => {
      const [a, b, c] = [1, 2, 3].map((salt) => hash(index + salt * 9, salt + 47));
      const angle = a * Math.PI * 2;
      return { at: [Math.cos(angle) * 0.45 * b, 0.1, Math.sin(angle) * 0.35 * b], speed: [Math.cos(angle) * 0.7, 1.6 + c * 3.2, Math.sin(angle) * 0.7], life: [wakes + b * 0.35, 0.8 + c * 1, 0.05 + a * 0.06, c], color: gold[index % gold.length] };
    }),
    false
  );
  const ring = new Mesh(new RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffe3a0", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false }));
  ring.position.y = 0.09;
  // Where an animal comes, the light goes to that instead of staying at the hole.
  group.add(heap, crumbs, dust.cloud, ...(shines ? [sparks.cloud, ring] : []));
  const place = new Object3D();

  return {
    group,
    lastsMs: PLANTED.pressMs + HEAP.settlesMs,
    /** `age` counts from the moment in which the card touches the ground; `height` is that of the picture in its own pixels. */
    update(age: number, height: number) {
      const time = age / 1000;
      group.visible = age > -HEAP.opensMs;
      const opened = smooth(clamp((age + HEAP.opensMs) / HEAP.opensMs));
      const settled = smooth(clamp((age - PLANTED.pressMs) / HEAP.settlesMs));
      heap.scale.set(HEAP.wide * size * (0.35 + 0.65 * opened), HEAP.high * size * (opened * (0.55 + 0.45 * pressedAt(clamp(age / PLANTED.pressMs))) * (1 - settled)) + 0.001, HEAP.deep * size * (0.35 + 0.65 * opened));
      heap.position.y = -0.03 * settled;
      flights.forEach(({ angle, begins, out, up, size: wide, spin }, index) => {
        const flown = time - begins;
        const lands = (2 * up) / FALLS;
        const now = Math.min(Math.max(0, flown), lands);
        const left = 1 - clamp((flown * 1000 - CRUMB_MS) / 500);
        place.position.set(Math.cos(angle) * (0.18 + out * now), 0.03 + up * now - (FALLS / 2) * now * now, Math.sin(angle) * (0.12 + out * now));
        place.rotation.set(spin * now, angle, spin * now * 0.7);
        place.scale.setScalar(flown > 0 ? Math.max(0.0001, wide * left * size) : 0.0001);
        place.updateMatrix();
        crumbs.setMatrixAt(index, place.matrix);
      });
      crumbs.instanceMatrix.needsUpdate = true;
      for (const { uniforms } of [dust, sparks]) {
        uniforms.uAge.value = time;
        uniforms.uScale.value = height;
      }
      const glow = clamp((age - PLANTED.wakesMs) / GLOW_MS);
      ring.visible = glow > 0 && glow < 1;
      ring.scale.setScalar(0.4 + 2.1 * (1 - (1 - glow) ** 3) * size);
      ring.material.opacity = 0.75 * (1 - glow) ** 1.6;
    },
    dispose() {
      for (const part of [heap, crumbs, ring]) {
        part.geometry.dispose();
        (part.material as MeshStandardMaterial).dispose();
      }
      crumbs.dispose();
      for (const { cloud } of [dust, sparks]) {
        cloud.geometry.dispose();
        cloud.material.dispose();
      }
    }
  };
}

/** The ground opens for a card that is planted, and closes over it. */
export function createPlanting() {
  let digs: Array<ReturnType<typeof createDig> & { touches: number; startedAt: number | null }> = [];

  function remove(dig: (typeof digs)[number]) {
    dig.group.removeFromParent();
    dig.dispose();
  }
  return {
    /** The card reaches the ground at `at` on the island's own map after `touches` milliseconds. The hole belongs to the island and goes along when that drifts. */
    dig(island: Object3D, at: Vector3, soil: Biome["soil"], touches: number, facing: number, size = 1, shines = true) {
      const dig = createDig(soil, size, shines);
      dig.group.position.copy(at);
      dig.group.rotation.y = facing;
      dig.group.visible = false;
      island.add(dig.group);
      digs.push({ ...dig, touches, startedAt: null });
    },
    /** Returns whether the ground still moves. */
    update(now: number, height: number): boolean {
      digs = digs.filter((dig) => {
        dig.startedAt ??= now;
        const age = now - dig.startedAt - dig.touches;
        if (age > dig.lastsMs) {
          remove(dig);
          return false;
        }
        dig.update(age, height);
        return true;
      });
      return digs.length > 0;
    },
    clear() {
      digs.forEach(remove);
      digs = [];
    }
  };
}
