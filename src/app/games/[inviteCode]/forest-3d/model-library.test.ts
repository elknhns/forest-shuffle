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

  it("needs no download for a sapling", async () => {
    const { lookOf } = await libraryWith(fromDisk);
    expect(lookOf(null, "tree-1", true, vi.fn())?.smooth).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
