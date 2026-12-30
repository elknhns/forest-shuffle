// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HomeContent } from "./components/home-content";

vi.mock("./games/actions", () => ({ createRoom: vi.fn(), leaveAccount: vi.fn() }));
// jsdom has no WebGL; the page has to work without the forest anyway.
vi.mock("./games/[inviteCode]/forest-3d/world", () => ({
  createForestWorld: () => {
    throw new Error("No WebGL");
  }
}));

vi.stubGlobal("matchMedia", () => ({ matches: false }));

afterEach(cleanup);

describe("home page", () => {
  it("lets a visitor create a room or learn the game without signing in", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<HomeContent user={null} waitingGames={0} />);

    expect(screen.getByRole("heading", { name: "Forest Shuffle 3D" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create a room" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Learn to play" }).getAttribute("href")).toBe("/learn");
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText("Alone against bots, or with up to 5 players. No account needed.")).toBeTruthy();
  });

  it("tells a returning player where they are needed", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<HomeContent user={{ id: "user-1", displayName: "Moss", avatarCard: "birch", isGuest: false }} waitingGames={2} />);

    expect(screen.getByRole("link", { name: "It is your turn in 2 games" }).getAttribute("href")).toBe("/games");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });
});
