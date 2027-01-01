import { BoxGeometry, type BufferGeometry, type Camera, Float32BufferAttribute, FrontSide, Group, InstancedMesh, type Material, Mesh, type Object3D, type Scene, Vector3, WebGLRenderTarget, type WebGLRenderer } from "three";

import { layoutForest } from "../../../../game/engine/forest-layout";
import { createAwakening } from "./awakening";
import { biomeOf } from "./biomes";
import { createCard } from "./card-picture";
import { fadeMaterial } from "./fade";
import { createLitter } from "./litter";
import { createMovingMaterial } from "./moving-material";
import { createPlanting } from "./planting";
import { caveStone, nestStone } from "./rocks";
import { createSpotMarks } from "./spot-marks";
import { blanketOf, driftMaterial } from "./snow-blanket";
import { createSteam } from "./steam";
import { beamOn } from "./sunbeams";

/** A box with a colour for each of its corners, like every model. */
function painted(): BufferGeometry {
  const shape = new BoxGeometry();
  shape.deleteAttribute("uv");
  return shape.setAttribute("color", new Float32BufferAttribute(new Float32Array(shape.getAttribute("position").count * 3), 3));
}

/** One of everything that only comes later in a game: plants, animals, their shadows, and what happens around a card that is planted. */
export function createExtras() {
  const [pictures, shadows] = [new Group(), new Group()];
  const shape = painted();
  const snow = { value: 1 };
  const materials: Material[] = [];
  const undo: Array<() => void> = [() => shape.dispose()];
  const one = (material: Material) => new Mesh(shape, material);
  const many = (material: Material) => {
    const mesh = new InstancedMesh(shape, material, 1);
    undo.push(() => mesh.dispose());
    return mesh;
  };

  // Models are smooth or have edges, and stand alone or among many.
  for (const smooth of [true, false]) {
    for (const make of [one, many]) {
      const moving = createMovingMaterial({ kind: "sway", amount: 0.05 }, 1, 0);
      moving.dress(smooth);
      const model = make(moving.picture);
      model.name = "model";
      pictures.add(model);
      shadows.add(make(moving.shadow));
      undo.push(() => moving.dispose());
    }
  }
  const blades = createMovingMaterial({ kind: "sway", amount: 0.05 }, 0.25, 0, undefined, undefined, "grass");
  blades.picture.side = FrontSide;
  pictures.add(one(blades.picture));
  undo.push(() => blades.dispose());

  for (const share of [1, 0.5]) {
    for (const stone of [caveStone(snow), nestStone(snow)]) {
      fadeMaterial(stone, share);
      pictures.add(one(stone));
      materials.push(stone);
    }
  }

  const beam = beamOn(shape);
  pictures.add(beam);
  materials.push(beam.material);

  const litter = createLitter(pictures, snow, snow, false);
  litter.show(layoutForest([{ id: "extra", cardId: "oak-1", slots: { top: [], bottom: [], left: [], right: [] } }]), true);
  const drift = new Mesh(blanketOf([{ x: 0, z: 0, wide: 1, high: 0.3, turn: 0 }], 3, () => 1), driftMaterial(snow));
  drift.name = "snow-hills";
  drift.receiveShadow = true;
  pictures.add(drift);
  materials.push(drift.material);
  undo.push(() => drift.geometry.dispose());
  const steam = createSteam(pictures, () => 1, snow);
  steam.show({ trees: [], radius: 2 });
  steam.update(1);
  undo.push(() => steam.dispose());
  const light = createAwakening(new Vector3());
  const planting = createPlanting();
  planting.dig(pictures, new Vector3(), biomeOf(0).soil, 0, 0);
  const card = createCard(null, () => undefined);
  const marks = createSpotMarks();
  marks.show([0], 0);
  pictures.add(light.group, card.card, marks.group);
  undo.push(() => litter.dispose(), () => light.dispose(), () => planting.clear(), () => card.dispose(), () => marks.dispose());

  return {
    pictures,
    shadows,
    dispose() {
      materials.forEach((material) => material.dispose());
      undo.forEach((step) => step());
    }
  };
}

type Program = { isReady?(): boolean; getUniforms(): unknown };
type Renderer = Pick<WebGLRenderer, "compile" | "setRenderTarget"> & { info: { programs: readonly unknown[] | null } };

/** How long the game goes on between two steps, in milliseconds. */
const PAUSE = 30;

/**
 * Has the graphics card prepare the shaders of what is still to come, so that nothing stutters when it does. It goes in
 * small steps beside the game, and nothing is drawn. `asFaint` calls back while everything in the scene looks as if it
 * were fading. The shaders last until `dispose`, because three.js forgets those that nobody uses.
 */
export function warmUp(renderer: Renderer, scene: Scene, camera: Camera, asFaint: (prepare: () => void) => void): { dispose(): void } {
  const extras = createExtras();
  // Shadows are drawn on a texture, which has other colours than the screen, and without any haze.
  const texture = new WebGLRenderTarget(1, 1);
  function prepareShadow(shadow: Object3D) {
    const { fog } = scene;
    scene.fog = null;
    renderer.setRenderTarget(texture);
    renderer.compile(shadow, camera, scene);
    renderer.setRenderTarget(null);
    scene.fog = fog;
  }
  const steps = [
    ...extras.pictures.children.map((picture) => () => void renderer.compile(picture, camera, scene)),
    ...extras.shadows.children.map((shadow) => () => prepareShadow(shadow)),
    // Some of what is in the scene is still hidden, such as the rim around a card.
    () => void renderer.compile(scene, camera),
    () => asFaint(() => renderer.compile(scene, camera))
  ];

  const used = new Set<Program>();
  /** The browser puts off the last part of a shader until somebody uses it, and then everything waits. So this uses each of them once. Returns whether that was all. */
  function finishNext(): boolean {
    const left = ((renderer.info.programs ?? []) as readonly Program[]).filter((program) => !used.has(program));
    const ready = left.find((program) => program.isReady?.() ?? true);
    if (ready) {
      ready.getUniforms();
      used.add(ready);
    }
    return left.length === (ready ? 1 : 0);
  }
  let timer = setTimeout(goOn, PAUSE);
  function goOn() {
    const step = steps.shift();
    step?.();
    if (step || !finishNext()) {
      timer = setTimeout(goOn, PAUSE);
    }
  }
  return {
    dispose() {
      clearTimeout(timer);
      texture.dispose();
      extras.dispose();
    }
  };
}
