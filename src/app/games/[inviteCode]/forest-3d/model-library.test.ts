import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

async function libraryWith(fetcher: (url: string) => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(fetcher));
  return import("./model-library");
}
const fromDisk = async (url: string) => new Response(new Uint8Array(await readFile(`public${url}`)));

describe("model library", () => {
  it("shows the light model first and the detailed one once it has arrived", async () => {
    const { lookOf } = await libraryWith(fromDisk);
    const onLoaded = vi.fn();
    expect(lookOf("birch", "birch-1", false, onLoaded)).toBeNull();
    await vi.waitFor(() => expect(onLoaded).toHaveBeenCalled());

    const light = lookOf("birch", "birch-1", true, onLoaded)!;
    await vi.waitFor(() => expect(lookOf("birch", "birch-1", true, onLoaded)!.geometry).not.toBe(light.geometry));
    expect(lookOf("birch", "birch-1", false, onLoaded)!.geometry).toBe(light.geometry);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("falls back to the simple shape when a file is missing", async () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { lookOf } = await libraryWith(async () => new Response(null, { status: 404 }));
    const onLoaded = vi.fn();
    lookOf("oak", "oak-1", false, onLoaded);
    await vi.waitFor(() => expect(onLoaded).toHaveBeenCalled());

    expect(lookOf("oak", "oak-1", true, onLoaded)?.smooth).toBe(false);
    expect(reported).toHaveBeenCalledOnce();
  });

  it("shows every sapling with the same model, so it does not give its species away", async () => {
    const { lookOf } = await libraryWith(fromDisk);
    const onLoaded = vi.fn();
    lookOf(null, "tree-1", false, onLoaded);
    await vi.waitFor(() => expect(onLoaded).toHaveBeenCalled());

    expect(lookOf(null, "tree-1", false, onLoaded)!.geometry).toBe(lookOf(null, "tree-2", false, onLoaded)!.geometry);
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/models/sapling-far.bin");
  });

  it("spreads the wings of a bird in the air, without changing its size", async () => {
    const { lookOf } = await libraryWith(fromDisk);
    const onLoaded = vi.fn();
    lookOf("chaffinch", "bird-1", false, onLoaded);
    await vi.waitFor(() => expect(onLoaded).toHaveBeenCalled());

    const sitting = lookOf("chaffinch", "bird-1", false, onLoaded)!;
    // Until the second model is here, it flies with folded wings.
    expect(lookOf("chaffinch", "bird-1", false, onLoaded, true)!.geometry).toBe(sitting.geometry);
    await vi.waitFor(() => expect(lookOf("chaffinch", "bird-1", false, onLoaded, true)!.geometry).not.toBe(sitting.geometry));
    expect(lookOf("chaffinch", "bird-1", false, onLoaded, true)!.scale).toBe(sitting.scale);
  });
});
