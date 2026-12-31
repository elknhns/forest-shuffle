// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { MistProvider } from "../../components/mist";
import { FinalCount } from "./final-count";
import type { ForestWorld } from "./forest-3d/world";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/games/MOSS42" }));
vi.mock("../actions", () => ({ createRoom: vi.fn() }));
vi.mock("./actions", () => ({ playAgain: vi.fn() }));

const world = { lookDown: vi.fn(), letGo: vi.fn(), overview: vi.fn(), bloom: vi.fn(), highlight: vi.fn() };
const counted = vi.fn();
const boards = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperty(window, "matchMedia", { writable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const pick = cardPicker();
const won = viewGame(testGame({ status: "finished" }, [], [testTree("t1", pick.tree("douglas-fir"))]), "budi");
const level = viewGame(testGame({ status: "finished" }), "budi");
type Props = Partial<React.ComponentProps<typeof FinalCount>>;
function Count(props: Props) {
  return <MistProvider><FinalCount arrived counted={false} onBoards={boards} onCounted={counted} onCover={() => undefined} ready still={false} view={won} world={useRef(world as unknown as ForestWorld)} {...props} /></MistProvider>;
}
const after = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000); });
const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
const table = () => screen.queryByRole("table");

describe("FinalCount", () => {
  it("tells that the winner is known, but not before everybody could see it", () => {
    const decided = vi.fn();
    const { unmount } = render(<Count onDecided={decided} />);
    after(16);
    expect(decided).not.toHaveBeenCalled();
    after(4.5);
    expect(heading()).toBe("Ana wins");
    expect(decided).toHaveBeenCalledTimes(1);
    unmount();
    // Whoever comes back later starts with the table, once the mist has gone.
    const again = vi.fn();
    const { rerender } = render(<Count counted onDecided={again} ready={false} />);
    expect(again).not.toHaveBeenCalled();
    rerender(<Count counted onDecided={again} />);
    expect(again).toHaveBeenCalled();
  });

  it("counts every group, then shows the winner's island without snow, then the table", () => {
    render(<Count />);
    expect(world.overview).toHaveBeenLastCalledWith("all");
    expect(world.bloom).toHaveBeenLastCalledWith(null);
    after(6);
    expect(heading()).toBe("Trees");
    expect(world.highlight).toHaveBeenLastCalledWith("trees", { "seat-0": "+5", "seat-1": "+0" });
    after(9);
    expect(heading()).toBe("One left");
    after(5);
    expect(heading()).toBe("Ana wins");
    expect(screen.getByText("5 points, 5 ahead of Budi")).toBeTruthy();
    expect(world.overview).toHaveBeenLastCalledWith({ islandId: "seat-0" });
    expect(world.bloom).toHaveBeenLastCalledWith(["seat-0"]);
    expect(counted).not.toHaveBeenCalled();
    after(4);
    expect(table()).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Ana wins");
    expect(counted).toHaveBeenCalled();
  });

  it("waits until the mist has gone", () => {
    const { rerender } = render(<Count ready={false} />);
    after(30);
    expect(table()).toBeNull();
    rerender(<Count ready />);
    after(1);
    expect(table()).toBeNull();
  });

  it.each<[string, Props]>([["with reduced motion", { still: true }], ["on a second visit", { counted: true }]])("goes straight to the table %s", (_, props) => {
    render(<Count {...props} />);
    expect(table()).toBeTruthy();
  });

  it("can be skipped, and played again", () => {
    render(<Count />);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(table()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Watch the count again" }));
    expect(table()).toBeNull();
    expect(world.bloom).toHaveBeenLastCalledWith(null);
    after(3);
    expect(heading()).toBe("Cave");
  });

  it("draws empty bars when nobody scored, and brings spring to everybody who shares the win", () => {
    const { container } = render(<Count view={level} />);
    after(20);
    expect(container.innerHTML).not.toContain("NaN");
    expect(heading()).toBe("Ana and Budi win");
    expect(world.overview).toHaveBeenLastCalledWith("all");
    expect(world.bloom).toHaveBeenLastCalledWith(["seat-0", "seat-1"]);
  });

  it("waits for somebody who looks away", () => {
    let now = 0;
    let tick: FrameRequestCallback = () => undefined;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { tick = callback; return 1; });
    const frame = (ms: number) => act(() => { now += ms; tick(now); });
    render(<Count />);
    for (let index = 0; index < 200; index += 1) {
      frame(16);
    }
    expect(heading()).toBe("Cave");
    // No frames come while the tab is hidden.
    frame(60_000);
    expect(heading()).toBe("Cave");
    expect(counted).not.toHaveBeenCalled();
  });

  it("uses a world that only arrives during the count", () => {
    const late: { current: ForestWorld | null } = { current: null };
    const { rerender } = render(<Count arrived={false} world={late} />);
    late.current = world as unknown as ForestWorld;
    rerender(<Count arrived world={late} />);
    expect(world.overview).toHaveBeenLastCalledWith("all");
  });

  it("gives the camera back when it goes", () => {
    render(<Count counted />);
    fireEvent.click(screen.getByRole("button", { name: "View final boards" }));
    expect(boards).toHaveBeenCalled();
    cleanup();
    expect(world.overview).toHaveBeenLastCalledWith(null);
    expect(world.highlight).toHaveBeenLastCalledWith(null);
  });
});
