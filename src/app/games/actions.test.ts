import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getOrCreateUser } from "../../auth/server";
import { defaultSettings } from "../../game/room";
import { getTableStore } from "../../game/server";
import { createRoom, joinPublicRoom, openRoom } from "./actions";

vi.mock("../../auth/server", () => ({ getOrCreateUser: vi.fn(), signOut: vi.fn() }));
vi.mock("../../game/server", () => ({ getTableStore: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const guest = { id: "guest-1", displayName: "Mossy Birch", avatarCard: "birch" as const, isGuest: true };

afterEach(() => {
  vi.resetAllMocks();
});

function mockStore(store: object) {
  vi.mocked(getOrCreateUser).mockResolvedValue(guest);
  vi.mocked(getTableStore).mockReturnValue(store as ReturnType<typeof getTableStore>);
}

describe("rooms", () => {
  it("creates a room at once, also for a guest", async () => {
    const create = vi.fn().mockResolvedValue({ inviteCode: "MOSS42" });
    mockStore({ create });
    await createRoom();
    expect(create).toHaveBeenCalledWith({ host: { id: "guest-1", displayName: "Mossy Birch" }, settings: defaultSettings });
    expect(redirect).toHaveBeenCalledWith("/games/MOSS42");
  });

  it("joins a public room without claiming to have an invitation", async () => {
    const join = vi.fn().mockResolvedValue({ inviteCode: "FERN42" });
    mockStore({ join });
    await joinPublicRoom("FERN42");
    expect(join).toHaveBeenCalledWith({ inviteCode: "FERN42", player: { id: "guest-1", displayName: "Mossy Birch" } });
    expect(redirect).toHaveBeenCalledWith("/games/FERN42");
  });

  it("opens a room by its code, however it was typed", async () => {
    const formData = new FormData();
    formData.set("code", " fern42 ");
    await openRoom(formData);
    expect(redirect).toHaveBeenCalledWith("/games/FERN42");
  });
});
