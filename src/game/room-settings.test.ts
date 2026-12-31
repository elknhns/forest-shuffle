import { describe, expect, it } from "vitest";

import { parseRoomSettings } from "./room-settings";

describe("table settings", () => {
  it("accepts a private four-player table with selected expansions", () => {
    const formData = new FormData();
    formData.set("visibility", "private");
    formData.set("maxPlayers", "4");
    formData.set("turnSeconds", "86400");
    formData.set("showPoints", "hidden");
    formData.set("environment", "meadow");
    formData.append("expansions", "alpine");
    formData.append("expansions", "exploration");

    expect(parseRoomSettings(formData)).toEqual({
      visibility: "private",
      maxPlayers: 4,
      expansions: ["alpine", "exploration"],
      turnSeconds: 86_400,
      showPoints: false,
      environment: "meadow"
    });
  });

  it("knows only the listed turn limits, and none at all", () => {
    const formData = new FormData();
    formData.set("visibility", "public");
    formData.set("maxPlayers", "2");
    formData.set("turnSeconds", "");
    formData.set("showPoints", "shown");
    formData.set("environment", "canyon");
    expect(parseRoomSettings(formData).turnSeconds).toBeNull();
    formData.set("turnSeconds", "1");
    expect(() => parseRoomSettings(formData)).toThrow("turn limits");
  });

  it("rejects an unknown points setting", () => {
    const formData = new FormData();
    Object.entries({ visibility: "public", maxPlayers: "2", showPoints: "maybe" }).forEach(([name, value]) => formData.set(name, value));
    expect(() => parseRoomSettings(formData)).toThrow("points");
  });

  it("rejects an unknown environment", () => {
    const formData = new FormData();
    Object.entries({ visibility: "public", maxPlayers: "2", showPoints: "shown", environment: "moon" }).forEach(([name, value]) => formData.set(name, value));
    expect(() => parseRoomSettings(formData)).toThrow("environments");
  });

  it("rejects settings outside the supported options", () => {
    const formData = new FormData();
    formData.set("visibility", "friends-only");
    formData.set("maxPlayers", "6");
    formData.append("expansions", "unreleased");

    expect(() => parseRoomSettings(formData)).toThrow("Choose a public or private table");
  });
});
