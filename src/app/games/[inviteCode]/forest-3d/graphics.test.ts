// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readGraphics, saveGraphics } from "./graphics";

const key = "forest-shuffle:graphics";
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("graphics settings", () => {
  it("remembers what was chosen on this device", () => {
    saveGraphics({ quality: "low", frameRate: null, showRate: true, movesIn3d: false });
    expect(readGraphics(false)).toEqual({ quality: "low", frameRate: null, showRate: true, movesIn3d: false });
  });

  it("draws fewer pictures on a phone, to keep it cool", () => {
    expect(readGraphics(false)).toEqual({ quality: "auto", frameRate: 60, showRate: false, movesIn3d: true });
    expect(readGraphics(true).frameRate).toBe(30);
  });

  it.each(["{", "null", "7", "[]", JSON.stringify({ quality: "ultra", frameRate: 45, showRate: "yes" })])("uses the defaults when the saved settings are %s", (saved) => {
    localStorage.setItem(key, saved);
    expect(readGraphics(false)).toEqual({ quality: "auto", frameRate: 60, showRate: false, movesIn3d: true });
  });

  it("uses the defaults when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    saveGraphics({ quality: "low", frameRate: 30, showRate: true, movesIn3d: true });
    expect(readGraphics(false).quality).toBe("auto");
  });
});
