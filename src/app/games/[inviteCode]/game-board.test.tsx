// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { applyAction } from "../../../game/engine/engine";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import type { CardFace } from "../../../game/engine/cards";
import { viewGame, type PlayerView } from "../../../game/engine/view";
import { GameBoard } from "./game-board";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (view: ReturnType<typeof viewGame>) =>
  render(<MantineProvider><GameBoard initialView={view} inviteCode="MOSS42" /></MantineProvider>);

vi.mock("../actions", () => ({ createRoom: vi.fn() }));

// jsdom has no WebGL, so the 3D scene is replaced by its connections to the board.
vi.mock("./forest-3d/forest-scene", () => ({
  default: ({ players, visitedId, onInspect, onVisit }: { players: PlayerView[]; visitedId: string; onInspect: (faces: CardFace[]) => void; onVisit: (id: string) => void }) => (
    <>
      <button onClick={() => onInspect([{ species: "red-fox", symbol: "oak", image: "/fox.jpg" }])}>3D forest of {players.find(({ id }) => id === visitedId)?.name}</button>
      {players.filter(({ id }) => id !== visitedId).map(({ id, name }) => <button key={id} onClick={() => onVisit(id)}>Island of {name}</button>)}
    </>
  )
}));

describe("game board", () => {
  it("goes to another player's forest by clicking their island", async () => {
    show(viewGame(testGame(), "ana"));
    fireEvent.click(screen.getByRole("button", { name: "View in 3D" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Island of/ }));
    expect(await screen.findByRole("button", { name: "Island of Ana" })).toBeTruthy();
  });

  it("opens a separate 3D view and closes only the card details on Escape", async () => {
    show(viewGame(testGame(), "ana"));
    fireEvent.click(screen.getByRole("button", { name: "View in 3D" }));
    fireEvent.click(await screen.findByRole("button", { name: "3D forest of Ana" }));
    expect(await screen.findByText("Red Fox")).toBeTruthy();

    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText("Red Fox")).toBeNull());
    expect(screen.getByText("3D forest of Ana")).toBeTruthy();
  });

  it("plays a card by choosing a half, a spot and the payment", async () => {
    const pick = cardPicker();
    const fox = pick.dweller("red-fox", "left");
    const payment = [pick.tree("birch"), pick.tree("beech")];
    const forest = [testTree("t1", pick.tree("oak")), testTree("t2", pick.tree("linden"))];
    const state = testGame({}, [fox, ...payment], forest);
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const { action } = JSON.parse(String(init.body));
      return Response.json({ view: viewGame(applyAction(state, "ana", action), "ana") });
    });
    vi.stubGlobal("fetch", fetchMock);
    show(viewGame(state, "ana"));

    const play = () => screen.getByRole("button", { name: "Play card" }) as HTMLButtonElement;
    fireEvent.click(screen.getByRole("button", { name: /^Red Fox \// }));
    fireEvent.click(screen.getByRole("button", { name: /^Red Fox.*Left half/ }));
    expect(play().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Place on the left of Linden" }));
    fireEvent.click(screen.getByRole("button", { name: "Birch" }));
    expect(play().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Beech" }));
    fireEvent.click(play());

    await waitFor(() => expect(screen.getByRole("button", { name: "Red Fox: details" })).toBeTruthy());
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      version: 1,
      action: { type: "play", cardId: fox, as: "left", treeId: "t2", payment }
    });
    expect(screen.getByText("Waiting for Budi")).toBeTruthy();
  });

  it("sends the chosen cards to the cave when a Raccoon was played", async () => {
    const pick = cardPicker();
    const hand = [pick.tree("birch"), pick.tree("beech"), pick.tree("oak")];
    const state = testGame({ steps: [{ type: "raccoon" }] }, hand);
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      Response.json({ view: viewGame(applyAction(state, "ana", JSON.parse(String(init.body)).action), "ana") })
    );
    vi.stubGlobal("fetch", fetchMock);
    show(viewGame(state, "ana"));

    fireEvent.click(screen.getByRole("button", { name: "Birch" }));
    fireEvent.click(screen.getByRole("button", { name: "Oak" }));
    fireEvent.click(screen.getByRole("button", { name: "Put 2 in the cave" }));

    await waitFor(() => expect(screen.getByText(/3 in hand, 2 in cave/)).toBeTruthy());
  });

  it("lets the player stop playing cards with a Mole", async () => {
    const state = testGame({ steps: [{ type: "play", reason: "mole", remaining: null, deferred: [] }] }, [cardPicker().tree("birch")]);
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      Response.json({ view: viewGame(applyAction(state, "ana", JSON.parse(String(init.body)).action), "ana") })
    );
    vi.stubGlobal("fetch", fetchMock);
    show(viewGame(state, "ana"));

    fireEvent.click(screen.getByRole("button", { name: "Done playing cards" }));
    await waitFor(() => expect(screen.getByText("Waiting for Budi")).toBeTruthy());
  });

  it("does not let a waiting player act", () => {
    const birch = cardPicker().tree("birch");
    show(viewGame(testGame({ currentPlayer: 1 }, [birch]), "ana"));

    expect((screen.getByRole("button", { name: /^Draw from deck/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Birch" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("counts down only when the room has a time limit", () => {
    show(viewGame(testGame(), "ana", { turnSecondsLeft: 65 }));
    expect(screen.getAllByText("1:05").length).toBeGreaterThan(0);
    cleanup();
    show(viewGame(testGame(), "ana"));
    expect(screen.queryByRole("time")).toBeNull();
    expect(screen.queryByText("1:05")).toBeNull();
  });

  it("announces a shared victory", () => {
    show(viewGame(testGame({ status: "finished" }), "ana"));
    expect(screen.getByRole("heading", { name: "Ana and Budi share the victory" })).toBeTruthy();
  });
});
