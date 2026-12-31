// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useRef, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GameTable, type SceneHandlers } from "../../games/[inviteCode]/game-table";
import { useTutorial } from "./use-tutorial";

vi.mock("../../games/actions", () => ({ createRoom: vi.fn() }));

const fetching = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", fetching);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The table without the 3D world, where nothing has to be watched. */
function Lesson() {
  const game = useTutorial("Ana");
  const [visitedId, visit] = useState("learner");
  const scene = useRef<SceneHandlers>({});
  const settings = { open: false, onToggle: vi.fn(), struggling: false, movesIn3d: true, onLighten: vi.fn() };
  return <GameTable game={game} hasPicture={false} onCover={vi.fn()} onResults={vi.fn()} onVisit={visit} playing={false} scene={scene} settings={settings} teaches turnId={game.view.currentPlayerId} visitedId={visitedId} watching={null} world={useRef(null)} />;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));
const coach = () => screen.getByRole("region", { name: "Tutorial" }).textContent;
const held = (cardId: string) => screen.getByRole("region", { name: "Your hand" }).querySelector(`[data-card="${cardId}"]`)!;

it("leads through the first tree, lets nothing else happen, and never asks the server", async () => {
  render(<MantineProvider><Lesson /></MantineProvider>);
  expect(coach()).toContain("Press Draw cards");
  // A card cannot be played yet.
  fireEvent.click(held("beech-1"));
  expect(screen.queryByRole("region", { name: "Play a card" })).toBeNull();

  await click("Draw cards");
  expect(button(/^Take Sycamore from/).disabled).toBe(true);
  expect(button(/^Take from the deck/).disabled).toBe(true);
  await click(/^Take Oak from/);
  await click("Take card");
  expect(held("oak-1")).toBeTruthy();

  if (coach()!.includes("Press Draw second card")) {
    await click(/second card/);
  }
  expect(button(/^Take Sycamore from/).disabled).toBe(true);
  await click(/^Take from the deck/);
  await click("Take card");
  expect(coach()).toContain("Hazel plants a Birch");

  await act(async () => vi.advanceTimersByTime(1000));
  expect(coach()).toContain("Drag the Beech");
  fireEvent.click(held("oak-1"));
  expect(screen.queryByRole("region", { name: "Play a card" })).toBeNull();
  fireEvent.click(held("beech-1"));
  // It has to be paid with a card that is not needed later.
  fireEvent.click(held("tb-5"));
  expect(button("Play card").disabled).toBe(true);
  fireEvent.click(held("tb-9"));
  expect(coach()).toContain("Press Play card");
  await click("Play card");
  expect(coach()).toContain("Hazel takes the card you paid with");
  expect(fetching).not.toHaveBeenCalled();
});
