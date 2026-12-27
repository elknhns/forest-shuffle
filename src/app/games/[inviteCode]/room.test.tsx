// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import React from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { testGame } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { defaultSettings } from "../../../game/room";
import { MistProvider } from "../../components/mist";
import { createForestWorld } from "./forest-3d/world";
import { Room } from "./room";

const navigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), pathname: "/games/MOSS42" }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation, usePathname: () => navigation.pathname }));
vi.mock("../actions", () => ({ createRoom: vi.fn() }));
vi.mock("./actions", () => ({ joinFromInvite: vi.fn(), leaveRoom: vi.fn(), renameGuest: vi.fn(), startMatch: vi.fn(), updateSettings: vi.fn() }));
vi.mock("./forest-3d/world", () => ({ createForestWorld: vi.fn() }));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  });
});
const world = { show: vi.fn(), table: vi.fn(), frame: vi.fn(), lookDown: vi.fn(), markSpots: vi.fn(), graphics: vi.fn(), dispose: vi.fn() };
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.mocked(createForestWorld).mockReturnValue(world as unknown as ReturnType<typeof createForestWorld>);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

const players = [
  { userId: "user-1", name: "Ana", avatarCard: "birch" as const, isHost: true },
  { userId: "user-2", name: "Budi", avatarCard: "oak" as const, isHost: false }
];
const table = { inviteCode: "MOSS42", hostDisplayName: "Ana", players, settings: defaultSettings };
const user = (id: string) => ({ id, displayName: "Ana", avatarCard: "birch" as const, isGuest: true });
const room = (props: Partial<React.ComponentProps<typeof Room>> = {}) => (
  <MantineProvider>
    <MistProvider>
      <Room header={<nav><Link href="/games">Rooms</Link></nav>} table={table} user={user("user-1")} view={null} {...props} />
    </MistProvider>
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
    fireEvent.click(screen.getByRole("button", { name: "Graphics" }));
    act(() => handlers().onPace?.({ rate: 41, level: "medium", struggling: false }));
    expect(screen.getByRole("complementary", { name: "Graphics" }).textContent).toContain("Now: Medium.");
    expect(screen.queryByText("41 fps")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Low" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show frame rate" }));
    expect(world.graphics).toHaveBeenLastCalledWith({ quality: "low", frameRate: 60, showRate: true });
    act(() => handlers().onPace?.({ rate: 58, level: "low", struggling: false }));
    expect(screen.getByText("58 fps")).toBeTruthy();
    expect(createForestWorld).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("forest-shuffle:graphics")!).quality).toBe("low");
    localStorage.clear();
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

  it("keeps looking for a start only while waiting", () => {
    vi.useFakeTimers();
    const { rerender } = render(room());
    act(() => vi.advanceTimersByTime(4000));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    rerender(room({ view: viewGame(testGame(), "ana") }));
    act(() => vi.advanceTimersByTime(8000));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});
