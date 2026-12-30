// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SoundButton } from "../components/sound-button";
import type { ForestSound } from "./forest-sound";
import { readSound } from "./settings";
import { SoundProvider, useSound } from "./sound-provider";

const made = vi.hoisted(() => ({ forest: null as unknown as Record<string, ReturnType<typeof vi.fn>>, onHeard: (_: boolean) => undefined as void, onCall: (..._: [string, number, number]) => undefined as void }));
vi.mock("./forest-sound", () => ({
  createForestSound: (_: unknown, __: unknown, onHeard: (isHeard: boolean) => void, onCall: (id: string, startsIn: number, lasts: number) => void): ForestSound => {
    made.onHeard = onHeard;
    made.onCall = onCall;
    return made.forest as unknown as ForestSound;
  }
}));
beforeEach(() => {
  localStorage.clear();
  made.forest = Object.fromEntries(["settings", "gather", "season", "cue", "greet", "start", "rest", "dispose"].map((name) => [name, vi.fn()]));
});
afterEach(cleanup);
const gathered = () => made.forest.gather.mock.calls.at(-1)![0].map(({ id }: { id: string }) => id);

describe("sound on every page", () => {
  it("tries to begin at once, and again with the first touch", () => {
    render(<SoundProvider><p>Home</p></SoundProvider>);
    expect(made.forest.start).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(screen.getByText("Home"));
    expect(made.forest.start).toHaveBeenCalledTimes(2);
  });

  it("begins with the first press of the button instead of turning itself off", () => {
    render(<SoundProvider><SoundButton /></SoundProvider>);
    const press = (name: string) => {
      const button = screen.getByRole("button", { name });
      fireEvent.pointerDown(button);
      // The browser lets it begin before the click arrives.
      act(() => made.onHeard(true));
      fireEvent.click(button);
    };
    press("Turn sound on");
    expect(readSound().on).toBe(true);
    press("Turn sound off");
    expect(readSound().on).toBe(false);
    expect(made.forest.settings.mock.calls.at(-1)![0].on).toBe(false);
  });

  it("gives the place back to the birds far away, unless another forest has taken it", () => {
    let sounds = null as ReturnType<typeof useSound>;
    const Probe = () => {
      sounds = useSound();
      return null;
    };
    render(<SoundProvider><Probe /></SoundProvider>);
    const onCall = vi.fn();
    const first = sounds!.settle([{ id: "wolf", species: "wolf" }], () => null, onCall);
    expect(gathered()).toEqual(["wolf"]);
    // The forest on the screen is told who calls.
    made.onCall("wolf", 0.5, 3.6);
    expect(onCall).toHaveBeenCalledWith("wolf", 0.5, 3.6);
    const second = sounds!.settle([{ id: "owl", species: "tawny-owl" }], () => null);
    first();
    expect(gathered()).toEqual(["owl"]);
    second();
    expect(gathered()[0]).toMatch(/^far-/);
  });
});
