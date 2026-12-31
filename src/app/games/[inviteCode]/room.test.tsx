// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import React from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { applyAction } from "../../../game/engine/engine";
import { cardPicker, testGame } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { defaultSettings } from "../../../game/room";
import { sceneMs } from "../../../game/scene-time";
import { MistProvider } from "../../components/mist";
import { SoundProvider } from "../../sound/sound-provider";
import { createForestWorld } from "./forest-3d/world";
import { Room } from "./room";

const navigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), pathname: "/games/MOSS42" }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation, usePathname: () => navigation.pathname }));
vi.mock("../actions", () => ({ createRoom: vi.fn() }));
vi.mock("./actions", () => ({ addBot: vi.fn(), playAgain: vi.fn(), removePlayer: vi.fn(), setReady: vi.fn(), joinFromInvite: vi.fn(), leaveRoom: vi.fn(), renameGuest: vi.fn(), updateSettings: vi.fn() }));
vi.mock("./forest-3d/world", () => ({ createForestWorld: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  });
});
const world = { show: vi.fn(), leave: vi.fn(), table: vi.fn(), frame: vi.fn(), lookDown: vi.fn(), shine: vi.fn(), letGo: vi.fn(), markSpots: vi.fn(), pick: vi.fn(), graphics: vi.fn(), linger: vi.fn(), endWatch: vi.fn(), winter: vi.fn(), bloom: vi.fn(), overview: vi.fn(), highlight: vi.fn(), watch: vi.fn(() => new Promise<void>(() => undefined)), dispose: vi.fn() };
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.mocked(createForestWorld).mockReturnValue(world as unknown as ReturnType<typeof createForestWorld>);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const players = [
  { userId: "user-1", name: "Ana", avatarCard: "birch" as const, isHost: true, isBot: false, isReady: false },
  { userId: "user-2", name: "Budi", avatarCard: "oak" as const, isHost: false, isBot: false, isReady: false }
];
const table = { inviteCode: "MOSS42", hostDisplayName: "Ana", players, settings: defaultSettings };
const user = (id: string) => ({ id, displayName: "Ana", avatarCard: "birch" as const, isGuest: true });
const room = (props: Partial<React.ComponentProps<typeof Room>> = {}) => (
  <MantineProvider>
    <SoundProvider><MistProvider>
      <Room header={<nav><Link href="/games">Rooms</Link></nav>} table={table} user={user("user-1")} view={null} {...props} />
    </MistProvider></SoundProvider>
  </MantineProvider>
);
const mist = () => screen.getByText("Growing the forest").closest("[data-parted]")!;
const started = () => waitFor(() => expect(createForestWorld).toHaveBeenCalled());
const handlers = () => vi.mocked(createForestWorld).mock.calls[0][1];

describe("room", () => {
  it("keeps the same world and the same islands when the host starts the game", async () => {
    const { rerender } = render(room());
    await started();
    const before = world.show.mock.calls.at(-1)![0].map(({ id, name }: { id: string; name: string }) => [id, name]);
    rerender(room({ view: viewGame(testGame(), "ana") }));

    expect(createForestWorld).toHaveBeenCalledTimes(1);
    expect(world.dispose).not.toHaveBeenCalled();
    expect(world.show.mock.calls.at(-1)![0].map(({ id, name }: { id: string; name: string }) => [id, name])).toEqual(before);
  });

  it("changes the graphics without building the world again, and shows how it goes", async () => {
    localStorage.clear();
    render(room());
    await started();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    act(() => handlers().onPace?.({ rate: 41, level: "medium", struggling: false }));
    expect(screen.getByRole("complementary", { name: "Settings" }).textContent).toContain("Now: Medium.");
    expect(screen.queryByText("41 fps")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Low" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show frame rate" }));
    expect(world.graphics).toHaveBeenLastCalledWith({ quality: "low", frameRate: 60, showRate: true, movesIn3d: true });
    act(() => handlers().onPace?.({ rate: 58, level: "low", struggling: false }));
    expect(screen.getByText("58 fps")).toBeTruthy();
    expect(createForestWorld).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("forest-shuffle:graphics")!).quality).toBe("low");
    localStorage.clear();
  });

  it("tells the world where to look, once the mist is gone", async () => {
    const pick = cardPicker();
    const birch = pick.tree("birch");
    const before = testGame({}, [birch]);
    const after = applyAction(before, "ana", { type: "play", cardId: birch, as: "sapling", payment: [] });
    render(room({ view: viewGame(after, "budi") }));
    await started();
    expect(world.watch).not.toHaveBeenCalled();
    act(() => handlers().onReady?.());
    const [tree] = after.players[0].forest;
    expect(world.watch).toHaveBeenCalledWith({ event: expect.objectContaining({ type: "plant", cardId: null, treeId: tree.id }), islandId: "seat-0", spot: tree.spot }, sceneMs(viewGame(after, "budi").events.find(({ type }) => type === "plant")!, false));
    expect(world.show.mock.calls.at(-1)![0][0].trees).toHaveLength(0);
  });

  it("goes to the forest of whoever plays with every new turn, and leaves everybody free in between", async () => {
    vi.useFakeTimers();
    let pass = () => {};
    world.watch.mockImplementation(() => new Promise<void>((resolve) => (pass = resolve)));
    const visited = () => world.show.mock.calls.at(-1)![1];
    const pick = cardPicker();
    const birch = pick.tree("birch");
    const before = testGame({ deck: [pick.tree("oak"), pick.tree("beech")] }, [birch]);
    const played = applyAction(before, "ana", { type: "play", cardId: birch, as: "sapling", payment: [] });
    let now = before;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ view: viewGame(now, "ana") })));
    const poll = async (next: typeof before) => {
      now = next;
      await act(() => vi.advanceTimersByTimeAsync(1100));
    };
    render(room({ view: viewGame(before, "ana") }));
    await act(() => vi.dynamicImportSettled());
    act(() => handlers().onReady?.());
    expect(visited()).toBe("seat-0");

    await poll(played);
    expect(world.watch).toHaveBeenCalled();
    expect(visited()).toBe("seat-0");
    for (const event of played.events!) {
      expect(event.version).toBe(played.version);
      await act(async () => pass());
    }
    expect(visited()).toBe("seat-1");

    act(() => handlers().onVisit("seat-0"));
    expect(visited()).toBe("seat-0");
    await poll({ ...played, version: played.version + 1 });
    expect(visited()).toBe("seat-0");
    // Budi goes on with an extra turn.
    await poll({ ...played, version: played.version + 2, turn: played.turn + 1 });
    expect(visited()).toBe("seat-1");
  });

  it("announces one's own turn once, also when two cards are drawn in it, and an extra turn as such", async () => {
    vi.useFakeTimers();
    let pass = () => {};
    world.watch.mockImplementation(() => new Promise<void>((resolve) => (pass = resolve)));
    const before = testGame();
    let now = before;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ view: viewGame(now, "ana") })));
    const poll = async (next: typeof before) => {
      now = next;
      await act(() => vi.advanceTimersByTimeAsync(1100));
    };
    const announced = () => screen.queryAllByRole("status").map(({ textContent }) => textContent).filter((text) => /turn$/.test(text ?? ""));
    render(room({ view: viewGame(before, "ana") }));
    await act(() => vi.dynamicImportSettled());
    act(() => handlers().onReady?.());
    expect(announced()).toEqual(["Your turn"]);

    const drawn = applyAction(before, "ana", { type: "draw", from: ["deck"] });
    await poll(drawn);
    expect(announced()).toEqual([]);
    await act(async () => pass());
    expect(announced()).toEqual([]);

    await poll({ ...drawn, version: drawn.version + 1, turn: drawn.turn + 1 });
    expect(announced()).toEqual(["Extra turn"]);
    await poll({ ...drawn, version: drawn.version + 2, turn: drawn.turn + 2, currentPlayer: 1 });
    expect(announced()).toEqual([]);
    await poll({ ...drawn, version: drawn.version + 3, turn: drawn.turn + 3, currentPlayer: 1 });
    expect(announced()).toEqual(["Budi takes an extra turn"]);
  });

  /** Ana draws the third winter card, or the last card of the deck. */
  const ended = (deck: string[]) => viewGame(applyAction(testGame({ winterCards: 2, deck }), "ana", { type: "draw", from: ["deck", "deck"].slice(0, Math.max(1, Math.min(2, deck.length))) }), "budi");

  it("hides the count until the blizzard has passed, and spares the blizzard on a second visit", async () => {
    localStorage.clear();
    let pass = () => {};
    world.watch.mockImplementation(() => new Promise<void>((resolve) => (pass = resolve)));
    const view = ended(["winter-3"]);
    const { unmount } = render(room({ view }));
    await started();
    act(() => handlers().onReady?.());
    // First everybody sees the card itself.
    await act(async () => pass());
    expect(screen.getByText("Winter is here")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Final count" })).toBeNull();
    await act(async () => pass());
    expect(screen.queryByText("Winter is here")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.getByRole("table")).toBeTruthy();
    unmount();

    world.watch.mockClear();
    render(room({ view }));
    await waitFor(() => expect(createForestWorld).toHaveBeenCalledTimes(2));
    act(() => vi.mocked(createForestWorld).mock.calls[1][1].onReady?.());
    expect(world.watch).not.toHaveBeenCalled();
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("remembers the count of a game that left nothing to watch", async () => {
    localStorage.clear();
    const view = viewGame(testGame({ status: "finished" }), "budi");
    const { unmount } = render(room({ view }));
    await started();
    act(() => handlers().onReady?.());
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    unmount();
    render(room({ view }));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("goes straight to the table for whoever wants less motion", async () => {
    localStorage.clear();
    const matchMedia = vi.fn((query: string) => ({ matches: query.includes("reduced-motion"), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal("matchMedia", matchMedia);
    render(room({ view: viewGame(testGame({ status: "finished" }), "budi") }));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("counts without a blizzard when the deck ran out, and keeps the season on the final boards", async () => {
    localStorage.clear();
    render(room({ view: ended([]) }));
    await started();
    act(() => handlers().onReady?.());
    expect(screen.queryByText("Winter is here")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    fireEvent.click(screen.getByRole("button", { name: "View final boards" }));
    expect(world.bloom).toHaveBeenLastCalledWith(["seat-0", "seat-1"]);
    expect(screen.getByRole("heading", { name: "Final boards" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("lifts the mist once the first picture is ready", async () => {
    render(room());
    expect(screen.getByText("Entering MOSS42")).toBeTruthy();
    await started();
    expect(mist().getAttribute("data-parted")).toBe("false");
    act(() => handlers().onReady?.());
    expect(mist().getAttribute("data-parted")).toBe("true");
  });

  it("lifts the mist onto the cards when 3D cannot start", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(createForestWorld).mockImplementation(() => {
      throw new Error("No WebGL");
    });
    render(room());
    await waitFor(() => expect(mist().getAttribute("data-parted")).toBe("true"));
    expect(screen.getByRole("region", { name: "Cards view" })).toBeTruthy();
  });

  it("goes on with the cards when the 3D picture is lost during the game", async () => {
    render(room({ view: viewGame(testGame(), "ana") }));
    await started();
    act(() => handlers().onReady?.());
    expect(screen.queryByRole("region", { name: "Cards of Ana" })).toBeNull();
    act(() => handlers().onLost?.());
    expect(screen.getByRole("region", { name: "Cards of Ana" })).toBeTruthy();
    expect(world.dispose).toHaveBeenCalled();
  });

  it("does not keep anyone waiting when 3D never answers", async () => {
    vi.useFakeTimers();
    render(room());
    act(() => vi.advanceTimersByTime(10_000));
    expect(mist().getAttribute("data-parted")).toBe("true");
    expect(screen.getByRole("region", { name: "Cards view" })).toBeTruthy();
  });

  it("folds the room panel", () => {
    render(room());
    fireEvent.click(screen.getByRole("button", { name: "Hide room panel" }));
    expect(screen.queryByRole("radio", { name: "Shown" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show room panel" }));
    expect(screen.getByRole("radio", { name: "Shown" })).toBeTruthy();
  });

  it("only lets the host change the points setting", () => {
    const { rerender } = render(room());
    expect((screen.getByRole("radio", { name: "Hidden" }) as HTMLInputElement).disabled).toBe(false);
    rerender(room({ user: user("user-2") }));
    expect((screen.getByRole("radio", { name: "Hidden" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("closes the mist before leaving through a link", async () => {
    vi.useFakeTimers();
    render(room());
    fireEvent.click(screen.getByRole("link", { name: "Rooms" }));
    expect(navigation.push).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(navigation.push).toHaveBeenCalledWith("/games");
  });

  it("keeps looking for a start only while waiting", async () => {
    vi.useFakeTimers();
    const answers = vi.fn(async () => Response.json({ view: viewGame(testGame(), "ana") }));
    vi.stubGlobal("fetch", answers);
    const { rerender } = render(room());
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    // Without a connection a refresh would lead to an error page of the browser.
    answers.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    rerender(room({ view: viewGame(testGame(), "ana") }));
    await act(() => vi.advanceTimersByTimeAsync(8000));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});
