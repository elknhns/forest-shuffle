import { DirectionalLight, ShaderChunk, type Scene, type Vector3 } from "three";

/** Shadows of a place come and go within so many milliseconds. */
export const SHADE_MS = 300;
/** Where nobody is looking closely, shadows are redrawn this seldom: this many times slower on a flight, and in this many milliseconds at rest. */
const [SLOWER, RESTING_MS] = [3, 1000];

const loop = "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )";
const shadeOf = (index: number) => /* glsl */ `
    if (directionalLightShadows[${index}].shadowIntensity > 0.0) {
      shade = min(shade, getShadow(directionalShadowMap[${index}], directionalLightShadows[${index}].shadowMapSize, directionalLightShadows[${index}].shadowIntensity, directionalLightShadows[${index}].shadowBias, directionalLightShadows[${index}].shadowRadius, vDirectionalShadowCoord[${index}]));
    }`;
/** One sun with two pictures of its shadows: a place is as dark as the darker of them says. Any other number of lights works as it always does. */
const oneSun = /* glsl */ `
#if ( NUM_DIR_LIGHTS == 2 ) && ( NUM_DIR_LIGHT_SHADOWS == 2 ) && defined( USE_SHADOWMAP ) && defined( RE_Direct )
  getDirectionalLightInfo(directionalLights[0], directLight);
  if (receiveShadow) {
    float shade = 1.0;${shadeOf(0)}${shadeOf(1)}
    directLight.color *= shade;
  }
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`;
if (!ShaderChunk.lights_fragment_begin.includes("float shade = 1.0;")) {
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(loop, oneSun);
}

/** An island, or the clearing, as the sun sees it. */
type Lit = { position: Vector3; radius: number };
type Slot = { light: DirectionalLight; id: string | null; strength: number; drawnAt: number };

/**
 * The sun. Its shadows are sharp because they only cover one place, but there is room for two of them. So the place that the
 * camera flies to gets its shadows at once, and the one it comes from keeps them for as long as it can be seen.
 */
export function createSunlight(scene: Scene, litAt: (id: string) => Lit | null) {
  const slots: Slot[] = [0, 1].map(() => {
    const light = new DirectionalLight();
    light.castShadow = true;
    light.shadow.normalBias = 0.05;
    light.shadow.bias = -0.0005;
    light.shadow.intensity = 0;
    light.shadow.autoUpdate = false;
    scene.add(light, light.target);
    return { light, id: null, strength: 0, drawnAt: -Infinity };
  });
  // The second one only lends its shadows.
  slots[1].light.intensity = 0;
  let current: string | null = null;
  let towards: Vector3 | null = null;
  let changedAt: number | null = null;

  function aim(slot: Slot) {
    const lit = slot.id === null ? null : litAt(slot.id);
    if (!lit || !towards) {
      Object.assign(slot, { id: null, strength: 0 });
      return;
    }
    const { light } = slot;
    const { position, radius } = lit;
    // Far enough for the tallest trees at the edge to stand between it and the ground.
    const from = position.clone().addScaledVector(towards, radius + 8);
    if (slot.drawnAt !== -Infinity && light.position.equals(from) && light.target.position.equals(position)) {
      return;
    }
    light.target.position.copy(position);
    light.position.copy(from);
    Object.assign(light.shadow.camera, { left: -radius - 2, right: radius + 2, top: radius + 4, bottom: -radius - 2, near: 0.1, far: radius * 5 + 20 });
    light.shadow.camera.updateProjectionMatrix();
    slot.drawnAt = -Infinity;
  }

  return {
    /** The light that has a colour and a strength. */
    sun: slots[0].light,
    /** The place that everybody looks at, or will in a moment; `direction` points to the sun. */
    follow(id: string, direction: Vector3) {
      [current, towards] = [id, direction];
      slots.forEach(aim);
    },
    /** `size` is that of the picture of the shadows, `blur` how soft their edges are. */
    refine(size: number, blur: number) {
      slots.forEach((slot) => {
        const { shadow } = slot.light;
        shadow.mapSize.setScalar(size);
        shadow.radius = blur;
        shadow.map?.dispose();
        shadow.map = null;
        slot.drawnAt = -Infinity;
      });
    },
    /** Returns whether shadows have to be drawn. `presence` is how much of the models can be seen. */
    update(now: number, { isSeen, pace, travelling, still, presence }: { isSeen: (id: string) => boolean; pace: number; travelling: boolean; still: boolean; presence: number }): boolean {
      const step = still ? 1 : (now - (changedAt ?? now)) / SHADE_MS;
      changedAt = now;
      const isFirst = slots.every(({ id }) => id === null);
      for (const slot of slots) {
        // Nobody notices when shadows end that are out of the picture.
        if (slot.id !== null && slot.id !== current && !isSeen(slot.id)) {
          Object.assign(slot, { id: null, strength: 0 });
        }
      }
      const isWaiting = current !== null && !slots.some(({ id }) => id === current);
      const isFull = slots.every(({ id }) => id !== null);
      // With three places in the picture, the one with the oldest shadows makes room.
      const leaving = isWaiting && isFull ? slots.reduce((first, slot) => ((slot.strength - first.strength || slot.drawnAt - first.drawnAt) < 0 ? slot : first)) : null;
      if (leaving) {
        leaving.strength = Math.max(0, leaving.strength - step);
      }
      const free = isWaiting ? slots.find((slot) => slot.id === null || (slot === leaving && slot.strength === 0)) : undefined;
      if (free) {
        Object.assign(free, { id: current, strength: isFirst ? 1 : 0, drawnAt: -Infinity });
        aim(free);
      }
      let isDue = false;
      const inOrder = [...slots].sort((a, b) => Number(b.id === current) - Number(a.id === current));
      for (const slot of inOrder) {
        const isNew = slot.drawnAt === -Infinity;
        const wait = slot.id === current ? pace : travelling ? pace * SLOWER : RESTING_MS;
        // Only one of them in the same picture, unless there is nothing to show yet.
        const leaves = slot === leaving && slot !== free;
        if (slot.id !== null && !leaves && (isNew || (!isDue && now - slot.drawnAt >= wait))) {
          slot.light.shadow.needsUpdate = true;
          slot.drawnAt = now;
          isDue = true;
        }
        if (slot.id !== null && slot !== leaving && slot !== free) {
          slot.strength = Math.min(1, slot.strength + step);
        }
        slot.light.shadow.intensity = slot.strength * presence;
      }
      return isDue;
    },
    dispose() {
      slots.forEach(({ light }) => light.shadow.dispose());
    }
  };
}
