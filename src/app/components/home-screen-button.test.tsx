// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";

import { HomeScreenButton } from "./home-screen-button";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open({ touch = true, installed = false, agent = "Android" } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("pointer") ? touch : installed }));
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
  render(<HomeScreenButton />);
}
const button = () => screen.queryByRole("button", { name: "Save to home screen" });
const press = () => act(async () => void fireEvent.click(button()!));
const steps = () => screen.queryByRole("complementary", { name: "Save to home screen" });

it("is only there on a touch screen, and not once the game was opened from the home screen", () => {
  open({ touch: false });
  expect(button()).toBeNull();
  cleanup();
  open({ installed: true });
  expect(button()).toBeNull();
});

it("lets the browser ask, once for each offer, and leaves when the game is saved", async () => {
  open();
  const prompt = vi.fn(async () => undefined);
  const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
  window.dispatchEvent(offer);
  expect(offer.defaultPrevented).toBe(true);
  await press();
  expect(prompt).toHaveBeenCalledOnce();
  expect(steps()).toBeNull();
  await press();
  expect(prompt).toHaveBeenCalledOnce();
  expect(steps()!.textContent).toContain("Install app");
  act(() => void window.dispatchEvent(new Event("appinstalled")));
  expect(button()).toBeNull();
});

it("tells the way on an iPhone", async () => {
  open({ agent: "iPhone" });
  await press();
  expect(steps()!.textContent).toContain("share menu");
  fireEvent.click(screen.getByRole("button", { name: "Got it" }));
  expect(steps()).toBeNull();
});
