// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "../../../auth/server";
import { getMatchStore, getTableStore } from "../../../game/server";
import type { Match } from "../../../game/match-store";
import TablePage from "./page";

vi.mock("../../../auth/server", () => ({
  getCurrentUser: vi.fn()
}));

vi.mock("./actions", () => ({
  joinFromInvite: vi.fn(),
  startMatch: vi.fn()
}));

vi.mock("../../../game/server", () => ({
  getMatchStore: vi.fn(),
  getTableStore: vi.fn()
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() })
}));

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function renderTable({ userId, match, expansions = [] }: { userId: string | null; match: Partial<Match>; expansions?: string[] }) {
  vi.mocked(getCurrentUser).mockResolvedValue(
    userId ? { id: userId, email: "moss@example.com", displayName: "Moss", avatarCard: "birch" } : null
  );
  vi.mocked(getMatchStore).mockReturnValue({
    find: vi.fn().mockResolvedValue({ status: "waiting", isHost: false, isMember: false, view: null, ...match })
  } as unknown as ReturnType<typeof getMatchStore>);
  vi.mocked(getTableStore).mockReturnValue({
    findByInviteCode: vi.fn().mockResolvedValue({
      inviteCode: "MOSS42",
      hostDisplayName: "Moss",
      playerCount: 2,
      playerDisplayNames: ["Moss", "Fern"],
      settings: { visibility: "private", maxPlayers: 4, expansions }
    })
  } as unknown as ReturnType<typeof getTableStore>);

  render(<MantineProvider>{await TablePage({ params: Promise.resolve({ inviteCode: "moss42" }) })}</MantineProvider>);
}

describe("table page", () => {
  it("shows the created table's invite code and selected rules", async () => {
    await renderTable({ userId: "user-1", match: { isHost: true, isMember: true }, expansions: ["alpine", "exploration"] });

    expect(screen.getByRole("heading", { name: "Your table is ready" })).toBeTruthy();
    expect(screen.getByText("MOSS42")).toBeTruthy();
    expect(screen.getByText("Private link")).toBeTruthy();
    expect(screen.getByText("Moss · Fern")).toBeTruthy();
    expect(screen.getByText("2 of 4 seats")).toBeTruthy();
    expect(screen.getByText("Base game · Alpine · Exploration")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Start/ })).toBeNull();
  });

  it("lets only the host start the game", async () => {
    await renderTable({ userId: "user-1", match: { isHost: true, isMember: true } });
    expect(screen.getByRole("button", { name: "Start with 2 players" })).toBeTruthy();
    cleanup();

    await renderTable({ userId: "user-2", match: { isMember: true } });
    expect(screen.queryByRole("button", { name: /^Start/ })).toBeNull();
    expect(screen.getByText("Waiting for Moss to start the game.")).toBeTruthy();
  });

  it("invites visitors to join, signing in first when needed", async () => {
    await renderTable({ userId: "user-3", match: {} });
    expect(screen.getByRole("button", { name: "Join this table" })).toBeTruthy();
    cleanup();

    await renderTable({ userId: null, match: {} });
    expect(screen.getByRole("link", { name: "Sign in to join" }).getAttribute("href")).toBe("/login?next=%2Fgames%2FMOSS42");
  });
});
