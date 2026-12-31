// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";

import { testGame } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { defaultSettings } from "../../../game/room";
import { MistProvider } from "../../components/mist";
import { Room } from "./room";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/games/MOSS42" }));
vi.mock("../actions", () => ({ createRoom: vi.fn() }));
vi.mock("./actions", () => ({ joinFromInvite: vi.fn(), leaveRoom: vi.fn(), renameGuest: vi.fn(), playAgain: vi.fn(), updateSettings: vi.fn() }));
vi.mock("./forest-3d/forest-scene", () => {
  throw new Error("The download failed");
});
afterEach(cleanup);

it("opens the cards when the code for 3D cannot be downloaded", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const table = { inviteCode: "MOSS42", hostDisplayName: "Ana", players: [{ userId: "ana", name: "Ana", avatarCard: "birch" as const, isHost: true, isBot: false, isReady: false }], settings: defaultSettings };
  render(
    <MantineProvider>
      <MistProvider>
        <Room header={null} table={table} user={{ id: "ana", displayName: "Ana", avatarCard: "birch", isGuest: true }} view={viewGame(testGame(), "ana")} />
      </MistProvider>
    </MantineProvider>
  );
  await waitFor(() => expect(screen.getByRole("region", { name: "Cards of Ana" })).toBeTruthy());
  expect(screen.getByText("Growing the forest").closest("[data-parted]")!.getAttribute("data-parted")).toBe("true");
});
