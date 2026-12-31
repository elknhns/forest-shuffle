// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TimeWarning } from "./turn-clock";

const cue = vi.hoisted(() => vi.fn());
vi.mock("../../sound/sound-provider", () => ({ useSound: () => ({ forest: { cue } }) }));
beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  cue.mockClear();
});
/** In small steps, because the page shows nothing between them. */
const pass = (seconds: number) => {
  for (let step = 0; step < seconds * 10; step += 1) {
    act(() => void vi.advanceTimersByTime(100));
  }
};
const told = () => screen.getByRole("alert").textContent;

describe("the warning before the time is up", () => {
  it("speaks up at 20 seconds, counts from 10 and says when it is over", () => {
    render(<TimeWarning deadline={1_000_000 + 25_000} />);
    expect(told()).toBe("");
    pass(5.2);
    expect(told()).toBe("20 seconds left");
    expect(cue.mock.calls).toEqual([["hurry"]]);
    pass(3);
    expect(told()).toBe("");
    pass(7);
    expect(screen.getByText("10")).toBeTruthy();
    pass(7);
    expect(screen.getByText("3")).toBeTruthy();
    expect(cue.mock.calls.slice(1).map(([name]) => name)).toEqual([...Array(7).fill("tick"), "last"]);
    pass(3);
    expect(told()).toBe("Time is up");
    expect(cue).toHaveBeenLastCalledWith("over");
  });

  it("stays silent in a turn with plenty of time", () => {
    render(<TimeWarning deadline={1_000_000 + 60_000} />);
    pass(30);
    expect(cue).not.toHaveBeenCalled();
  });
});
