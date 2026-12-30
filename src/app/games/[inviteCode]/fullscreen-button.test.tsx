// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FullscreenButton } from "./fullscreen-button";

const set = (target: object, values: Record<string, unknown>) => Object.entries(values).forEach(([name, value]) => Object.defineProperty(target, name, { configurable: true, value }));
const become = (element: Element | null) => act(() => {
  set(document, { fullscreenElement: element });
  document.dispatchEvent(new Event("fullscreenchange"));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"].forEach((name) => Reflect.deleteProperty(document, name));
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
});

describe("full screen button", () => {
  beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false })));

  it("saves to the home screen on a phone instead, even where the browser could fill the screen", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("pointer") }));
    set(document, { fullscreenEnabled: true, fullscreenElement: null });
    render(<FullscreenButton />);
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Save to home screen" })));
    expect(screen.getByRole("complementary", { name: "Save to home screen" })).toBeTruthy();
  });

  it("is not needed when the game was opened from the home screen, or where the browser cannot do it", () => {
    render(<FullscreenButton />);
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<FullscreenButton />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens and leaves the full screen, and notices when Esc leaves it", () => {
    const [enter, exit] = [vi.fn(async () => undefined), vi.fn(async () => undefined)];
    set(document, { fullscreenEnabled: true, fullscreenElement: null, exitFullscreen: exit });
    set(document.documentElement, { requestFullscreen: enter });
    render(<FullscreenButton />);
    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
    expect(enter).toHaveBeenCalledOnce();
    become(document.documentElement);
    fireEvent.click(screen.getByRole("button", { name: "Leave full screen" }));
    expect(exit).toHaveBeenCalledOnce();
    become(null);
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
  });

  it("stays as it is when the browser refuses", async () => {
    set(document, { fullscreenEnabled: true, fullscreenElement: null });
    set(document.documentElement, { requestFullscreen: async () => { throw new TypeError("refused"); } });
    render(<FullscreenButton />);
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
  });
});
