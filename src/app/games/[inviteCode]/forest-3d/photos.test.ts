import { readdir } from "node:fs/promises";

import { Texture, TextureLoader } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the photos on the surfaces", () => {
  const loadAsync = () => vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  let load: ReturnType<typeof loadAsync>;
  beforeEach(() => {
    vi.resetModules();
    load = loadAsync();
  });
  afterEach(() => vi.restoreAllMocks());

  async function setUp() {
    const { createPhotos, photosOf } = await import("./photos");
    const renderer = { initTexture: vi.fn() };
    const onArrived = vi.fn();
    return { photos: createPhotos(renderer, onArrived), renderer, onArrived, share: photosOf("bark").uPhotos };
  }
  /** Lets so many pictures pass. */
  const watch = (photos: { update(now: number, calm: boolean): boolean }, from: number, pictures: number) => Array.from({ length: pictures }, (_, index) => photos.update(from + index * 50, false));

  it("are not even loaded at the lowest level", async () => {
    const { photos, share } = await setUp();
    photos.want(false);
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(watch(photos, 0, 3)).toEqual([false, false, false]);
    expect(share.value).toBe(0);
  });

  it("fade in once all of them have arrived, one going to the graphics card at a time", async () => {
    const { photos, renderer, onArrived, share } = await setUp();
    photos.want(true);
    expect(photos.update(0, false)).toBe(false);
    await settle();
    expect(onArrived).toHaveBeenCalledTimes(1);
    watch(photos, 100, 8);
    expect(renderer.initTexture).toHaveBeenCalledTimes(8);
    expect(share.value).toBe(0);
    watch(photos, 500, 10);
    expect(share.value).toBeGreaterThan(0.2);
    expect(share.value).toBeLessThan(0.8);
    expect(watch(photos, 1000, 30).at(-1)).toBe(false);
    expect(share.value).toBe(1);
  });

  it("go away again when the level drops, and come back without being loaded twice", async () => {
    const { photos, share } = await setUp();
    photos.want(true);
    await settle();
    watch(photos, 0, 60);
    photos.want(false);
    watch(photos, 5000, 40);
    expect(share.value).toBe(0);
    photos.want(true);
    watch(photos, 9000, 40);
    expect(share.value).toBe(1);
    expect(load).toHaveBeenCalledTimes(8);
  });

  it("change nothing when one cannot be loaded, and are tried again later", async () => {
    const { photos, share } = await setUp();
    load.mockRejectedValueOnce(new Error("offline"));
    photos.want(true);
    await settle();
    watch(photos, 0, 40);
    expect(share.value).toBe(0);
    photos.want(true);
    await settle();
    watch(photos, 5000, 60);
    expect(share.value).toBe(1);
  });

  it("are all there", async () => {
    const { photos } = await setUp();
    photos.want(true);
    const files = load.mock.calls.map(([url]) => url.replace("/textures/", ""));
    expect((await readdir("public/textures")).sort()).toEqual(files.sort());
  });
});
