// @vitest-environment jsdom
import { FogExp2, InstancedMesh, Mesh, PerspectiveCamera, Scene, type Material, type MeshStandardMaterial, type Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createExtras, warmUp } from "./warm-up";

function meshesOf(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((child) => child instanceof Mesh && meshes.push(child));
  return meshes;
}

beforeEach(() => {
  // jsdom cannot draw text or pictures.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the warm-up", () => {
  it("knows models with and without edges, alone and among many, and the shadows of both", () => {
    const extras = createExtras();
    const kinds = (root: Object3D) => new Set(meshesOf(root).filter(({ name }) => name === "model").map((mesh) => `${mesh instanceof InstancedMesh ? "many" : "one"} ${(mesh.material as MeshStandardMaterial).flatShading ? "edges" : "smooth"}`));
    expect(kinds(extras.pictures)).toEqual(new Set(["one smooth", "many smooth", "one edges", "many edges"]));
    expect(meshesOf(extras.shadows).map((mesh) => [mesh instanceof InstancedMesh, (mesh.material as Material).type])).toEqual(expect.arrayContaining([[false, "MeshDepthMaterial"], [true, "MeshDepthMaterial"]]));
    extras.dispose();
  });

  it("knows what happens around a card, the leaves on the ground and the snow", () => {
    const extras = createExtras();
    expect(["dig", "awakening", "marks", "leaves", "snow", "snow-hills", "steam"].filter((name) => !extras.pictures.getObjectByName(name))).toEqual([]);
    extras.dispose();
  });

  it("prepares pictures for the screen and shadows for a texture, a little at a time, and leaves the scene alone", () => {
    const prepared: Array<{ onTexture: boolean; haze: boolean; faint: boolean }> = [];
    let [onTexture, faint] = [false, false];
    const scene = new Scene();
    scene.fog = new FogExp2("#ffffff", 0.01);
    const renderer = { info: { programs: [] }, compile: () => (prepared.push({ onTexture, haze: scene.fog !== null, faint }), new Set<Material>()), setRenderTarget: (target: unknown) => void (onTexture = target !== null) };
    const warm = warmUp(renderer, scene, new PerspectiveCamera(), (compile) => {
      faint = true;
      compile();
      faint = false;
    });
    expect(prepared).toHaveLength(0);
    vi.advanceTimersByTime(30);
    expect(prepared).toEqual([{ onTexture: false, haze: true, faint: false }]);
    vi.advanceTimersByTime(3000);
    // Shadows know no haze.
    expect(prepared.filter((step) => step.onTexture)).toEqual(Array(4).fill({ onTexture: true, haze: false, faint: false }));
    expect(prepared.slice(-2).map((step) => step.faint)).toEqual([false, true]);
    expect(prepared.at(-1)).toEqual({ onTexture: false, haze: true, faint: true });
    expect([onTexture, scene.children.length, scene.fog instanceof FogExp2, vi.getTimerCount()]).toEqual([false, 0, true, 0]);
    warm.dispose();
  });

  it("uses every shader once as soon as it is ready, and stops when the world is gone", () => {
    const programs = [1, 2, 3].map(() => ({ ready: true, isReady() { return this.ready; }, getUniforms: vi.fn() }));
    programs[1].ready = false;
    const used = () => programs.map(({ getUniforms }) => getUniforms.mock.calls.length);
    const start = () => warmUp({ info: { programs }, compile: () => new Set<Material>(), setRenderTarget: () => undefined }, new Scene(), new PerspectiveCamera(), (compile) => compile());
    start().dispose();
    vi.advanceTimersByTime(3000);
    expect(used()).toEqual([0, 0, 0]);
    const warm = start();
    vi.advanceTimersByTime(3000);
    expect(used()).toEqual([1, 0, 1]);
    programs[1].ready = true;
    vi.advanceTimersByTime(300);
    expect(used()).toEqual([1, 1, 1]);
    expect(vi.getTimerCount()).toBe(0);
    warm.dispose();
  });
});
