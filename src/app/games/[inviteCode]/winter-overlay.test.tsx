// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sceneMs, STORM } from "../../../game/scene-time";
import { stormAt } from "./storm";
import { WinterOverlay } from "./winter-overlay";

// There is no canvas in jsdom.
beforeEach(() => void vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("WinterOverlay", () => {
  it.each([[1, "Winter is getting closer"], [2, "Winter is almost here"], [3, "Winter is here"]] as const)("announces winter card %s", (stage, text) => {
    render(<WinterOverlay stage={stage} still={false} />);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it("is a storm only for the third card, and never with reduced motion", () => {
    const { container, rerender } = render(<WinterOverlay stage={2} still={false} />);
    expect(container.querySelector("canvas")).toBeNull();
    rerender(<WinterOverlay stage={3} still={false} />);
    expect(container.querySelector("canvas")).toBeTruthy();
    rerender(<WinterOverlay stage={3} still />);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("has covered everything before its words appear, and is gone when the scene is over", () => {
    expect(stormAt(STORM.wordsFrom)).toMatchObject({ white: 1, words: 0, over: 0 });
    expect(stormAt(STORM.overFrom)).toMatchObject({ words: 1, over: 0 });
    expect(stormAt(STORM.ms).over).toBe(1);
    expect(sceneMs({ id: 1, version: 1, playerId: "ana", type: "winter", stage: 3 }, false)).toBe(STORM.ms);
  });

  it("draws as many pictures a second as the forest", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    const clear = vi.fn();
    const context = new Proxy({ clearRect: clear, createRadialGradient: () => ({ addColorStop: vi.fn() }), createLinearGradient: () => ({ addColorStop: vi.fn() }) } as Record<string, unknown>, { get: (known, name: string) => known[name] ?? vi.fn(), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    render(<WinterOverlay frameRate={30} stage={3} still={false} />);
    vi.advanceTimersByTime(1000);
    expect(clear.mock.calls.length).toBeGreaterThan(26);
    expect(clear.mock.calls.length).toBeLessThan(33);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is not there without a winter card", () => {
    const { container } = render(<WinterOverlay stage={null} still={false} />);
    expect(container.innerHTML).toBe("");
  });
});
