// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { existsSync } from "node:fs";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "../../../auth/server";
import type { Match } from "../../../game/match-store";
import { defaultSettings, type RoomSettings } from "../../../game/room";
import { getMatchStore, getTableStore } from "../../../game/server";
import type { SeatedPlayer } from "../../../game/table-store";
import { addBot, removePlayer, setReady, updateSettings } from "./actions";
import RoomPage from "./page";

vi.mock("../../../auth/server", () => ({ getCurrentUser: vi.fn() }));
vi.mock("../../../game/server", () => ({ getMatchStore: vi.fn(), getTableStore: vi.fn() }));
vi.mock("../actions", () => ({ leaveAccount: vi.fn(), createRoom: vi.fn() }));
vi.mock("./actions", () => ({ addBot: vi.fn(), joinFromInvite: vi.fn(), leaveRoom: vi.fn(), playAgain: vi.fn(), removePlayer: vi.fn(), renameGuest: vi.fn(), setReady: vi.fn(), updateSettings: vi.fn() }));
vi.mock("./forest-3d/forest-scene", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));

beforeAll(() => {
  // jsdom lays nothing out, so there is nothing to observe.
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const moss: SeatedPlayer = { userId: "user-1", name: "Moss", avatarCard: "birch", isHost: true, isBot: false, isReady: false };
const fern: SeatedPlayer = { userId: "user-2", name: "Fern", avatarCard: "oak", isHost: false, isBot: false, isReady: true };

type Situation = { userId: string | null; isGuest?: boolean; players?: SeatedPlayer[]; settings?: Partial<RoomSettings>; status?: Match["status"] };

async function renderRoom({ userId, isGuest = true, players = [moss, fern], settings = {}, status = "waiting" }: Situation) {
  vi.mocked(getCurrentUser).mockResolvedValue(userId ? { id: userId, displayName: "Lark", avatarCard: "birch", isGuest } : null);
  vi.mocked(getMatchStore).mockReturnValue({
    find: vi.fn().mockResolvedValue({ status, isHost: false, isMember: false, view: null })
  } as unknown as ReturnType<typeof getMatchStore>);
  vi.mocked(getTableStore).mockReturnValue({
    findByInviteCode: vi.fn().mockResolvedValue({ inviteCode: "MOSS42", hostDisplayName: "Moss", players, settings: { ...defaultSettings, ...settings } })
  } as unknown as ReturnType<typeof getTableStore>);
  render(<MantineProvider>{await RoomPage({ params: Promise.resolve({ inviteCode: "moss42" }) })}</MantineProvider>);
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const choice = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;

describe("waiting room", () => {
  it("lets the host change the settings while waiting", async () => {
    await renderRoom({ userId: "user-1" });
    expect(screen.getByText("MOSS42")).toBeTruthy();
    expect(screen.getAllByText("Open seat")).toHaveLength(3);
    expect(choice("Private").checked).toBe(true);

    fireEvent.click(choice("3 minutes"));
    await waitFor(() => expect(updateSettings).toHaveBeenCalled());
    const [inviteCode, formData] = vi.mocked(updateSettings).mock.calls[0];
    expect(inviteCode).toBe("MOSS42");
    expect(Object.fromEntries(formData)).toEqual({ visibility: "private", maxPlayers: "5", turnSeconds: "180", showPoints: "shown", environment: "canyon" });
  });

  it("lets the host move the forests to the meadow", async () => {
    await renderRoom({ userId: "user-1" });
    expect(choice("Canyon").checked).toBe(true);
    fireEvent.click(choice("Meadow"));
    await waitFor(() => expect(updateSettings).toHaveBeenCalled());
    expect(vi.mocked(updateSettings).mock.calls[0][1].get("environment")).toBe("meadow");
  });

  it("never offers fewer seats than there are players", async () => {
    await renderRoom({ userId: "user-1", players: [moss, fern, { ...fern, userId: "user-3", name: "Lark" }] });
    expect(choice("2").disabled).toBe(true);
    expect(choice("3").disabled).toBe(false);
  });

  it("starts with two players and without expansions", async () => {
    await renderRoom({ userId: "user-1", players: [moss] });
    expect(button("Waiting for a second player").disabled).toBe(true);
    cleanup();
    await renderRoom({ userId: "user-1" });
    expect(button("Start with 2 players").disabled).toBe(false);
    cleanup();

    await renderRoom({ userId: "user-1", settings: { expansions: ["alpine"] } });
    expect(button("Turn off the expansions to start").disabled).toBe(true);
    // Nothing can be switched on yet, but an older room has to get rid of what is on.
    expect(screen.queryByRole("button", { name: "Turn off Exploration" })).toBeNull();
    fireEvent.click(button("Turn off Alpine"));
    await waitFor(() => expect(updateSettings).toHaveBeenCalled());
    expect(vi.mocked(updateSettings).mock.calls[0][1].getAll("expansions")).toEqual([]);
  });

  it("announces the expansions without offering them", async () => {
    await renderRoom({ userId: "user-1" });
    expect(screen.getByRole("heading", { name: "Expansions Coming soon" })).toBeTruthy();
    expect(["Alpine", "Woodland Edge", "Exploration"].every((name) => screen.getByText(name))).toBe(true);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows the cover of the real box for every expansion", async () => {
    await renderRoom({ userId: "user-1" });
    const covers = ["Alpine", "Woodland Edge", "Exploration"].map((name) => screen.getByText(name).parentElement?.querySelector("img")?.getAttribute("src"));
    expect(covers).toEqual(["/assets/boxes/alpine.jpg", "/assets/boxes/woodland-edge.jpg", "/assets/boxes/exploration.jpg"]);
    expect(covers.every((cover) => existsSync(`public${cover}`))).toBe(true);
  });

  it("starts only when everybody is ready, and lets anybody be the last", async () => {
    const lark: SeatedPlayer = { ...fern, userId: "user-3", name: "Lark", isReady: false };
    await renderRoom({ userId: "user-1", players: [moss, fern, lark] });
    expect(screen.getByText("Waiting for Lark.")).toBeTruthy();
    fireEvent.click(button("I’m ready"));
    await waitFor(() => expect(vi.mocked(setReady).mock.calls[0]?.slice(0, 2)).toEqual(["MOSS42", true]));
    cleanup();
    await renderRoom({ userId: "user-2", players: [{ ...moss, isReady: true }, { ...fern, isReady: false }] });
    expect(button("Start with 2 players").disabled).toBe(false);
  });

  it("keeps whoever has a seat in the room, and shows them the rules there", async () => {
    await renderRoom({ userId: "user-1" });
    const banner = screen.getByRole("banner");
    expect([...banner.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([]);
    fireEvent.click(button("How to play"));
    expect(await screen.findByRole("dialog", { name: "How to play" })).toBeTruthy();
    cleanup();
    await renderRoom({ userId: null });
    expect(screen.getByRole("link", { name: "Rooms" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fgames%2FMOSS42");
  });

  it("does not offer to sign in to whoever has an account", async () => {
    await renderRoom({ userId: "user-1", isGuest: false });
    expect(screen.queryByRole("link", { name: /Sign in|Create account/ })).toBeNull();
  });

  it("lets only the host fill open seats with bots and send them away", async () => {
    const acorn: SeatedPlayer = { userId: "bot-1", name: "Acorn", avatarCard: "red-fox", isHost: false, isBot: true, isReady: true };
    await renderRoom({ userId: "user-1", players: [moss, acorn] });
    expect(button("Start with 2 players").disabled).toBe(false);
    expect(screen.getAllByRole("button", { name: "Add a bot" })).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("button", { name: "Add a bot" })[0]);
    await waitFor(() => expect(vi.mocked(addBot).mock.calls[0]?.[0]).toBe("MOSS42"));
    fireEvent.click(button("Remove Acorn"));
    await waitFor(() => expect(vi.mocked(removePlayer).mock.calls[0]?.slice(0, 2)).toEqual(["MOSS42", "bot-1"]));
    cleanup();

    await renderRoom({ userId: "user-2", players: [moss, fern, acorn] });
    expect(screen.queryByRole("button", { name: "Add a bot" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Acorn" })).toBeNull();
  });

  it("shows other players the settings but leaves them to the host", async () => {
    await renderRoom({ userId: "user-2" });
    expect(button("Not ready yet")).toBeTruthy();
    expect(screen.getByText("You are ready. Waiting for Moss.")).toBeTruthy();
    expect(choice("Public").disabled).toBe(true);
    expect(button("Leave room")).toBeTruthy();
  });

  it("lets a visitor join without an account, unless the room is full", async () => {
    await renderRoom({ userId: null });
    expect(screen.getByRole("textbox", { name: "Your name" })).toBeTruthy();
    expect(button("Join this room").disabled).toBe(false);
    cleanup();

    await renderRoom({ userId: null, settings: { maxPlayers: 2 } });
    expect(screen.queryByRole("button", { name: "Join this room" })).toBeNull();
    expect(screen.getByText("This room is full.")).toBeTruthy();
  });

  it("explains a room that can no longer be joined", async () => {
    await renderRoom({ userId: null, status: "active" });
    expect(screen.getByRole("heading", { name: "This game has begun without you" })).toBeTruthy();
    cleanup();
    await renderRoom({ userId: null, status: "abandoned" });
    expect(screen.getByRole("heading", { name: "This room is closed" })).toBeTruthy();
  });
});
