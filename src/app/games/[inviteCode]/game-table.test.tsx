// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React, { useRef, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { baseCards, getSpecies } from "../../../game/engine/cards";
import { applyAction } from "../../../game/engine/engine";
import type { EventView } from "../../../game/engine/events";
import { playOptions } from "../../../game/engine/options";
import type { GameState } from "../../../game/engine/state";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import type { ForestWorld } from "./forest-3d/world";
import { cardFaces } from "./card-art";
import { CardDetails } from "./card-details";
import { GameTable, type SceneHandlers } from "./game-table";
import { Hand } from "./hand";
import { useGame } from "./use-game";

vi.mock("../actions", () => ({ createRoom: vi.fn() }));

const world = { leave: vi.fn(), lookDown: vi.fn(), letGo: vi.fn(), pick: vi.fn(), markSpots: vi.fn(), spotAt: vi.fn<(x: number, y: number) => number | null>() };
let scene: React.RefObject<SceneHandlers>;
let visited: string;
const back = vi.fn();
const lighten = vi.fn();

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const leave = vi.fn();
/** What the room does around the table. */
function Table({ view, hasPicture, struggling, watching, waiting = false, movesIn3d = true }: { watching: EventView | null; /** For the second card of somebody else. */ waiting?: boolean; movesIn3d?: boolean; view: ReturnType<typeof viewGame>; hasPicture: boolean; struggling: boolean }) {
  const { view: current, ...game } = useGame("MOSS42", view);
  const [visitedId, visit] = useState("ana");
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const handlers = useRef<SceneHandlers>({});
  scene = handlers;
  visited = visitedId;
  return <GameTable settings={{ open: graphicsOpen, onToggle: setGraphicsOpen, struggling, movesIn3d, onLighten: lighten }} game={{ ...game, view: current! }} hasPicture={hasPicture} onCover={() => undefined} onResults={back} onVisit={visit} scene={handlers} turnId={watching?.playerId ?? current!.currentPlayerId} visitedId={visitedId} onLeave={leave} playing={watching !== null || waiting} watching={watching} world={useRef(world as unknown as ForestWorld)} />;
}
function show(view: ReturnType<typeof viewGame>, hasPicture = true, struggling = false, watching: EventView | null = null) {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  return render(<MantineProvider><Table hasPicture={hasPicture} struggling={struggling} view={view} watching={watching} /></MantineProvider>);
}
/** A server that plays by the rules and remembers. */
function serve(state: GameState) {
  const server = { state, sent: [] as unknown[], fetch: vi.fn() };
  server.fetch.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.body) {
      const { action } = JSON.parse(String(init.body));
      server.sent.push(JSON.parse(String(init.body)));
      server.state = applyAction(server.state, "ana", action);
    }
    return Response.json({ view: viewGame(server.state, "ana") });
  });
  vi.stubGlobal("fetch", server.fetch);
  return server;
}
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const cards = () => screen.queryByRole("region", { name: /^Cards of/ });

/** Ana holds a fox and its payment, and has room for it beside two trees. */
function withFox() {
  const pick = cardPicker();
  const fox = pick.dweller("red-fox", "left");
  const payment = [pick.tree("birch"), pick.tree("beech")];
  return { fox, payment, state: testGame({}, [fox, ...payment], [testTree("t1", pick.tree("oak")), testTree("t2", pick.tree("linden"))]) };
}

describe("game table", () => {
  it("shows everyone's total and nothing about where it comes from", () => {
    show(viewGame(testGame({}, [], [testTree("t1", cardPicker().tree("linden"))]), "ana"));
    const total = viewGame(testGame({}, [], [testTree("t1", cardPicker().tree("linden"))]), "ana").players[0].score!.total;
    expect(within(button(/^Ana \(you\)/)).getByText(String(total), { selector: "b" })).toBeTruthy();
    expect(within(button(/^Budi/)).getByText("0", { selector: "b" })).toBeTruthy();
    expect(screen.queryByText(/butterfl/i)).toBeNull();
  });

  it("shows no numbers while points are hidden", () => {
    show(viewGame(testGame(), "ana", { showPoints: false }));
    expect(button(/^Budi/).querySelector("b")).toBeNull();
    expect(button(/^Budi/).getAttribute("aria-label")).not.toContain("point");
  });

  it("greys out the cards and the halves that an effect does not allow", () => {
    const pick = cardPicker();
    const [fox, oak, bird] = [pick.dweller("red-fox", "left"), pick.tree("oak"), pick.dweller("bullfinch", "top")];
    const free = (tag: "paw" | null) => testGame({ steps: [{ type: "play", reason: "free", tag: tag ?? undefined, remaining: 1, deferred: [] }] } as Partial<GameState>, [fox, oak, bird], [testTree("t1", pick.tree("linden"))]);
    const blocked = (cardId: string) => [...document.querySelectorAll(`[aria-label="Your hand"] [data-card="${cardId}"] img`)].map((image) => image.hasAttribute("data-blocked"));
    show(viewGame(free("paw"), "ana"));
    const halves = playOptions(viewGame(free("paw"), "ana"), fox).map(({ blocked: reason }) => reason !== null);
    expect(halves).toContain(false);
    expect(blocked(fox)).toEqual(halves);
    expect(blocked(oak)).toEqual([true]);
    expect(blocked(bird)).toEqual([true, true]);
    expect(button("Oak, not allowed now")).toBeTruthy();
    cleanup();

    show(viewGame(free(null), "ana"));
    expect(document.querySelector('[aria-label="Your hand"] [data-blocked]')).toBeNull();
  });

  it("goes to the middle, confirms every card by itself and comes home after the second", async () => {
    const pick = cardPicker();
    const [birch, beech] = [pick.tree("birch"), pick.tree("beech")];
    const server = serve(testGame({ clearing: [birch, beech], deck: [pick.tree("oak"), pick.tree("linden"), pick.tree("oak")] }, []));
    const actions = () => server.sent.map((sent) => (sent as { action: unknown }).action);
    show(viewGame(server.state, "ana"));
    click("Draw cards");
    expect(visited).toBe("middle");
    expect(screen.getByText("Pick your first card from the deck or the clearing")).toBeTruthy();
    expect(button("Take card").disabled).toBe(true);

    click("Take Birch from the clearing");
    expect(world.pick).toHaveBeenLastCalledWith([birch]);
    expect(screen.getByText("Birch chosen")).toBeTruthy();
    // Nothing is taken yet: another press puts it back, and another card replaces it.
    click("Take Birch from the clearing");
    expect(world.pick).toHaveBeenLastCalledWith([]);
    click("Take Beech from the clearing");
    act(() => scene.current.onTake?.("deck"));
    expect(world.pick).toHaveBeenLastCalledWith(["deck"]);
    expect(screen.getByText("Top card of the deck chosen")).toBeTruthy();
    expect(actions()).toEqual([]);

    click("Take card");
    await screen.findByText("Pick your second card from the deck or the clearing");
    expect(actions()).toEqual([{ type: "draw", from: ["deck"] }]);
    await waitFor(() => expect(world.pick).toHaveBeenLastCalledWith([]));
    expect(button("Oak")).toBeTruthy();
    expect(visited).toBe("middle");

    click("Take Birch from the clearing");
    click("Take card");
    await waitFor(() => expect(visited).toBe("ana"));
    expect(actions()[1]).toEqual({ type: "draw", from: [birch] });
  });

  it("always offers the way back, which forgets what was chosen", async () => {
    const server = serve(testGame({ clearing: ["oak-1"], deck: ["birch-1", "birch-2", "birch-3"] }));
    show(viewGame(server.state, "ana"));
    click("Draw cards");
    click(/^Take from the deck/);
    click("Back");
    expect(visited).toBe("ana");
    click("Draw cards");
    expect(button("Take card").disabled).toBe(true);
    click(/^Take from the deck/);
    click("Take card");
    await screen.findByText("Pick your second card from the deck or the clearing");
    click("Back");
    expect(visited).toBe("ana");
    click("Draw second card");
    expect(visited).toBe("middle");
    expect(server.sent).toHaveLength(1);
  });

  it("comes home after one card when there is room for no more", async () => {
    const server = serve(testGame({ deck: ["birch-1", "birch-2", "birch-3"] }, baseCards.slice(0, 9).map(({ id }) => id)));
    show(viewGame(server.state, "ana"));
    click("Draw 1 card");
    click(/^Take from the deck/);
    click("Take card");
    await waitFor(() => expect(visited).toBe("ana"));
    expect(server.sent).toHaveLength(1);
  });

  it("warns before and while drawing that only one card fits into the hand", () => {
    const warning = "You hold 9 of 10 cards, so you can draw only 1";
    const holding = (count: number) => viewGame(testGame({}, baseCards.slice(0, count).map(({ id }) => id)), "ana");
    show(holding(8));
    expect(screen.queryByText(warning)).toBeNull();
    expect(button("Draw cards")).toBeTruthy();
    cleanup();
    show(holding(9));
    expect(screen.getByText(warning)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Draw cards" })).toBeNull();
    click("Draw 1 card");
    expect(screen.getByText("Pick 1 card from the deck or the clearing")).toBeTruthy();
    expect(screen.getByText(warning)).toBeTruthy();
  });

  it("draws two cards at once from the deck when nothing lies in the clearing", async () => {
    const pick = cardPicker();
    const server = serve(testGame({ clearing: [], deck: [pick.tree("oak"), pick.tree("linden"), pick.tree("oak")] }, []));
    show(viewGame(server.state, "ana"));
    click("Draw cards");
    click(/^Take from the deck/);
    expect(screen.getByText("Top 2 cards of the deck chosen")).toBeTruthy();
    click("Take 2 cards");
    await waitFor(() => expect(server.sent).toMatchObject([{ action: { type: "draw", from: ["deck", "deck"] } }]));
    await waitFor(() => expect(visited).toBe("ana"));
  });

  it("counts the tree symbols of a forest, and says what a Roe Deer would bring", () => {
    const pick = cardPicker();
    const deer = pick.dweller("roe-deer", "right");
    const symbol = playOptions(viewGame(testGame({}, [deer]), "ana"), deer).find(({ as }) => as === "right")!.face!.symbol;
    const lit = () => [...document.querySelectorAll('[aria-label="Tree symbols of Ana"] [data-lit="true"]')].map(({ textContent }) => textContent);
    show(viewGame(testGame({}, [deer, pick.tree("oak"), pick.tree("oak")], [testTree("t1", pick.tree(symbol)), testTree("t2", pick.tree(symbol))]), "ana"));
    expect(lit()).toEqual([]);
    click(/Roe Deer/);
    expect(lit()).toHaveLength(1);
    click(/^Roe Deer.*Right half/);
    expect(lit()[0]).toMatch(/2$/);
    expect(screen.getByText("9 points if played now")).toBeTruthy();
  });

  it("lets the player choose again when the server refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.body ? Response.json({ error: "No" }, { status: 422 }) : new Response(null, { status: 204 })));
    show(viewGame(testGame(), "ana"));
    click("Draw cards");
    click(/^Take from the deck/);
    click("Take 2 cards");
    await screen.findByRole("alert");
    await waitFor(() => expect(world.pick).toHaveBeenLastCalledWith([]));
    expect(visited).toBe("middle");
  });

  it("tells everybody how many cards each player holds", () => {
    const state = testGame({}, ["birch-1", "birch-2"]);
    state.players[1].hand = ["oak-1", "oak-2", "oak-3"];
    show(viewGame(state, "ana"));
    expect(within(button(/^Budi/)).getByTitle("3 cards in hand")).toBeTruthy();
    expect(within(button(/^Ana/)).getByTitle("2 cards in hand")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Your hand" })).getByTitle("2 cards in hand").textContent).toBe("2/10");
  });

  describe("paying for a card", () => {
    /** Ana prepares an oak, which costs two and gives its bonus for two brown leaves. */
    const prepare = () => {
      const pick = cardPicker();
      const [oak, other, birch] = [pick.tree("oak"), pick.tree("oak"), pick.tree("birch")];
      const state = testGame({}, [oak, other, birch, pick.tree("beech")]);
      const server = serve(state);
      show(viewGame(state, "ana"));
      fireEvent.click(screen.getAllByRole("button", { name: "Oak" })[0]);
      return { server, oak, other, birch };
    };
    const zone = () => screen.getByRole("region", { name: "Pay for a card" });
    const stage = () => within(screen.getByRole("region", { name: "Play a card" }));
    const hand = () => within(screen.getByRole("region", { name: "Your hand" }));

    it("lights a leaf for each card with the right symbol, and promises nothing before the last", () => {
      prepare();
      expect(stage().getByText("Take another turn")).toBeTruthy();
      expect(stage().getByRole("img", { name: "0 of 2 brown leaves" })).toBeTruthy();
      expect(within(zone()).getByText("Drop 2 cards here to pay")).toBeTruthy();
      click("Oak");
      expect(stage().getByRole("img", { name: "1 of 2 brown leaves" })).toBeTruthy();
      expect(stage().queryByText("You get the bonus")).toBeNull();
      expect(button("Play card").disabled).toBe(true);
    });

    it("says before it is played that other cards give no bonus, and lets the player take them back", async () => {
      const { server, oak, other, birch } = prepare();
      click("Oak");
      click("Birch");
      expect(stage().getByText("No bonus with these cards")).toBeTruthy();
      expect(hand().queryByRole("button", { name: "Birch" })).toBeNull();
      click("Take back Birch");
      expect(hand().getByRole("button", { name: "Birch" })).toBeTruthy();
      click("Birch");
      expect(hand().getByRole("button", { name: "Beech" }).getAttribute("aria-disabled")).toBe("true");
      click("Beech");
      click("Play without bonus");
      await waitFor(() => expect(server.sent[0]).toMatchObject({ action: { cardId: oak, payment: [other, birch] } }));
    });

    it("takes a card that is dropped on it, and no other", () => {
      prepare();
      Element.prototype.setPointerCapture = vi.fn();
      vi.spyOn(screen.getByRole("region", { name: "Play a card" }), "getBoundingClientRect").mockReturnValue({ left: 100, right: 700, top: 80, bottom: 360 } as DOMRect);
      const drop = (name: string, y: number) => {
        const card = hand().getByRole("button", { name });
        for (const [type, at] of [["pointerdown", 700], ["pointermove", 680], ["pointermove", y], ["pointerup", y]] as const) {
          fireEvent(card, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 400, clientY: at }));
        }
      };
      drop("Birch", 500);
      expect(within(zone()).queryByRole("button")).toBeNull();
      drop("Birch", 200);
      expect(within(zone()).getByRole("button", { name: "Take back Birch" })).toBeTruthy();
      expect(world.markSpots.mock.lastCall![0]).not.toBeNull();
      expect(button("Cancel")).toBeTruthy();
    });

    it("gives everything back with Cancel", () => {
      prepare();
      click("Birch");
      click("Cancel");
      expect(screen.queryByRole("region", { name: "Pay for a card" })).toBeNull();
      expect(hand().getAllByRole("button")).toHaveLength(4);
    });
  });

  it("shows the cards of a scene in the cards view, and the clearing when something happens there", () => {
    const view = viewGame(testGame({ clearing: ["oak-1"] }), "ana");
    const scene = (event: object) => show(view, false, false, { id: 1, version: 1, playerId: "budi", ...event } as EventView);
    scene({ type: "pay", cards: ["birch-1", "birch-2"] });
    expect(document.querySelectorAll("[class*=shown] [class*=art]")).toHaveLength(2);
    expect(cards()).toBeTruthy();
    cleanup();
    scene({ type: "reveal", cardId: "birch-1" });
    expect(screen.getByRole("region", { name: "Deck and clearing" })).toBeTruthy();
    expect(cards()).toBeNull();
  });

  it("shows the same places for a card that is pressed as for one that is dragged, and takes the tree that is pressed", async () => {
    const { fox, state } = withFox();
    const server = serve(state);
    show(viewGame(state, "ana"));
    click(/^Red Fox \//);
    expect(world.markSpots.mock.lastCall![0]).toEqual(expect.arrayContaining([0, 1]));
    click(/^Red Fox.*Left half/);
    expect(cards()).toBeNull();
    expect(world.markSpots.mock.lastCall).toEqual([[0, 1], null, []]);
    expect(button("Play card").disabled).toBe(true);
    act(() => scene.current.onSpot!(1));
    expect(world.markSpots.mock.lastCall![1]).toBe(1);
    click("Birch");
    click("Beech");
    click("Play card");
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toMatchObject({ action: { cardId: fox, as: "left", treeId: "t2" } });
  });

  it("asks for the half after the tree was pressed first, and ignores a full tree", () => {
    const { state } = withFox();
    const [me, ...rest] = state.players;
    const [oak, linden] = me.forest;
    const full = { ...linden, slots: { ...linden.slots, left: [cardPicker().dweller("red-fox", "left")], right: [cardPicker().dweller("red-fox", "right")] } };
    show(viewGame({ ...state, players: [{ ...me, forest: [oak, full] }, ...rest] }, "ana"));
    click(/^Red Fox \//);
    expect(world.markSpots.mock.lastCall![2]).toEqual([1]);
    act(() => scene.current.onSpot!(1));
    expect(world.markSpots.mock.lastCall![0]).toContain(0);
    act(() => scene.current.onSpot!(0));
    click(/^Red Fox.*Left half/);
    expect(screen.getByRole("region", { name: "Pay for a card" })).toBeTruthy();
  });

  it("keeps the cards open when the player opened them", () => {
    const { state } = withFox();
    show(viewGame(state, "ana"));
    click("Cards view");
    click(/^Red Fox \//);
    click(/^Red Fox.*Left half/);
    click("Cancel");
    expect(cards()).toBeTruthy();
    click("3D view");
    expect(cards()).toBeNull();
  });

  it("watches every move in 3D and returns to the cards after it", () => {
    const view = viewGame(testGame({}, [], [testTree("t1", cardPicker().tree("oak"))]), "ana");
    const move = { id: 1, version: 1, playerId: "budi", type: "pay", cards: ["birch-1"] } as EventView;
    const { rerender } = show(view);
    const table = (watching: EventView | null, movesIn3d = true) => rerender(<MantineProvider><Table hasPicture movesIn3d={movesIn3d} struggling={false} view={view} watching={watching} /></MantineProvider>);
    click("Cards view");
    expect(cards()).toBeTruthy();
    table(move);
    expect(cards()).toBeNull();
    expect(world.lookDown).toHaveBeenLastCalledWith(false);
    expect(document.querySelector("[class*=shown]")).toBeNull();
    table(null);
    expect(cards()).toBeTruthy();
    expect(world.lookDown).toHaveBeenLastCalledWith(true);

    // Whoever changes their mind during a scene gets the other view after it.
    table(move);
    click("3D view");
    table(null);
    expect(cards()).toBeNull();
    table(move);
    click("Cards view");
    expect(cards()).toBeNull();
    table(null);
    expect(cards()).toBeTruthy();

    table(move, false);
    expect(cards()).toBeTruthy();
    expect(world.lookDown).toHaveBeenLastCalledWith(true);
    expect(document.querySelector("[class*=shown]")).toBeTruthy();
  });

  it("lays the trees out in the order of planting, without room for sides that are empty", () => {
    const pick = cardPicker();
    const trees = [testTree("t1", pick.tree("oak")), testTree("t2", pick.tree("birch"), { left: [pick.dweller("red-fox", "left")] })].map((tree, index) => ({ ...tree, spot: 5 - index }));
    show(viewGame(testGame({}, [], trees), "ana"), false);
    expect([...document.querySelectorAll<HTMLElement>("[data-tree]")].map(({ dataset }) => dataset.tree)).toEqual(["t1", "t2"]);
    expect(document.querySelectorAll("[data-tree] button")).toHaveLength(3);
  });

  it("keeps the chosen card when something new arrives, until the turn is over", async () => {
    vi.useFakeTimers();
    const { state } = withFox();
    const server = serve(state);
    show(viewGame(state, "ana"));
    click(/^Red Fox \//);
    click(/^Red Fox.*Left half/);
    server.state = { ...state, version: state.version + 1 };
    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(button("Play card")).toBeTruthy();
    server.state = { ...state, version: state.version + 2, turn: state.turn + 1, currentPlayer: 1 };
    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(screen.queryByRole("button", { name: "Play card" })).toBeNull();
    expect(screen.getByText(/^Waiting for Budi/)).toBeTruthy();
  });

  it("can be played without a 3D picture", () => {
    show(viewGame(testGame({}, [], [testTree("t1", cardPicker().tree("oak"))]), "ana"), false);
    expect(cards()).toBeTruthy();
    expect(screen.queryByRole("button", { name: "3D view" })).toBeNull();
    click("Draw cards");
    expect(button(/^Take from the deck/).disabled).toBe(false);
  });

  it("opens the log with the newest first", () => {
    const state = testGame();
    show(viewGame({ ...state, log: [{ version: 1, playerId: "ana", text: "drew 2 cards" }, { version: 2, playerId: "budi", text: "played Birch" }] }, "ana"));
    click("Log");
    const entries = within(screen.getByRole("complementary", { name: "Log" })).getAllByRole("listitem");
    expect(entries.map(({ textContent }) => textContent)).toEqual(["Budi played Birch", "Ana drew 2 cards"]);
    click("Close");
    expect(screen.queryByRole("complementary", { name: "Log" })).toBeNull();
  });

  it("shows only the part of the card that belongs to what was clicked in the forest", async () => {
    show(viewGame(testGame(), "ana"));
    const fox = { species: "red-fox", symbol: "oak", image: "/fox.jpg" } as const;
    act(() => scene.current.onInspect?.(fox));
    const card = screen.getByRole("complementary", { name: "Red Fox" });
    expect(card.querySelector("img")?.getAttribute("src")).toBe("/fox.jpg");
    expect(within(card).getAllByRole("paragraph").map(({ textContent }) => textContent)).toEqual(["Costs 2 cards", "2 points per European Hare", "Draw 1 card per European Hare"]);
    // Nothing covers the forest, so the camera can stay with the fox.
    expect(screen.queryByRole("dialog")).toBeNull();
    click("Back to the forest");
    expect(world.letGo).toHaveBeenCalledTimes(1);
    act(() => scene.current.onInspect?.(null));
    expect(screen.queryByRole("complementary", { name: "Red Fox" })).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(world.letGo).toHaveBeenCalledTimes(1);
    act(() => scene.current.onInspect?.(fox));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(world.letGo).toHaveBeenCalledTimes(2);
  });

  it("leads straight back to the cards while everybody waits for a second card", () => {
    const view = viewGame(testGame(), "budi");
    const table = (waiting: boolean) => <MantineProvider><Table hasPicture struggling={false} view={view} waiting={waiting} watching={null} /></MantineProvider>;
    const { rerender } = show(view);
    fireEvent.click(screen.getByRole("button", { name: "Cards view" }));
    expect(screen.getByRole("button", { name: "3D view" })).toBeTruthy();
    leave.mockClear();
    rerender(table(true));
    fireEvent.click(screen.getByRole("button", { name: "Cards view" }));
    expect(leave).toHaveBeenCalledTimes(1);
    rerender(table(false));
    expect(screen.getByRole("button", { name: "3D view" })).toBeTruthy();
  });

  it("suggests Cards view once when the lowest level is still slow", () => {
    show(viewGame(testGame(), "ana"), true, true);
    expect(screen.getByText(/The 3D picture is slow on this device/)).toBeTruthy();
    click("Use cards view");
    expect(world.lookDown).toHaveBeenLastCalledWith(true);
    expect(lighten).toHaveBeenCalled();
    click("3D view");
    expect(screen.queryByText(/The 3D picture is slow/)).toBeNull();
  });

  it("keeps what was being prepared while everybody watches, but lets nobody act", () => {
    const pick = cardPicker();
    const view = viewGame(testGame({}, [pick.tree("birch"), pick.tree("beech")]), "ana");
    const table = (watching: EventView | null) => <MantineProvider><Table hasPicture struggling={false} view={view} watching={watching} /></MantineProvider>;
    const { rerender } = show(view);
    click("Birch");
    click("Flip to sapling");
    rerender(table({ id: 1, version: 1, playerId: "budi", type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }] }));
    expect(screen.getByText(/takes 1 card from the deck$/)).toBeTruthy();
    // The card lies in the hand meanwhile, so that everybody sees the scene.
    expect(button("Birch, playing").getAttribute("aria-disabled")).toBe("true");
    expect((button("Plant sapling") as HTMLButtonElement).disabled).toBe(true);
    rerender(table(null));
    expect((button("Plant sapling") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows either the log or the graphics settings", () => {
    show(viewGame(testGame(), "ana"));
    click("Log");
    click("Settings");
    expect(button("Settings").getAttribute("aria-expanded")).toBe("true");
    expect(button("Log").getAttribute("aria-expanded")).toBe("false");
    click("Log");
    expect(button("Settings").getAttribute("aria-expanded")).toBe("false");
  });

  describe("planting", () => {
    const pick = cardPicker();
    const [birch, beech] = [pick.tree("birch"), pick.tree("beech")];
    const state = testGame({}, [birch, beech], [testTree("t1", pick.tree("oak"))]);
    /** jsdom knows no pointer events with coordinates. */
    const pointer = (type: string, clientX: number, clientY: number) => fireEvent(button("Birch"), new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY }));
    const pull = () => {
      Element.prototype.setPointerCapture = vi.fn();
      pointer("pointerdown", 400, 700);
      pointer("pointermove", 402, 680);
      pointer("pointermove", 420, 400);
    };

    it("starts with the first open spot, so Play card works without a pointer", async () => {
      const server = serve(state);
      show(viewGame(state, "ana"));
      click("Birch");
      click("Flip to sapling");
      const [spots, chosen] = world.markSpots.mock.lastCall!;
      expect(chosen).toBe(spots[0]);
      click("Plant sapling");
      await waitFor(() => expect(server.sent).toHaveLength(1));
      expect(server.sent[0]).toMatchObject({ action: { as: "sapling", spot: spots[0] } });
      await waitFor(() => expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []));
    });

    it("plants where the card is dropped, after asking how to play it", async () => {
      const server = serve(state);
      world.spotAt.mockReturnValue(3);
      show(viewGame(state, "ana"));
      pull();
      expect(world.markSpots.mock.lastCall![1]).toBe(3);
      pointer("pointerup", 420, 400);
      expect(within(screen.getByRole("region", { name: "Play a card" })).getByRole("heading", { name: "Birch" })).toBeTruthy();
      click("Flip to sapling");
      click("Plant sapling");
      await waitFor(() => expect(server.sent[0]).toMatchObject({ action: { cardId: birch, as: "sapling", spot: 3 } }));
    });

    it("lets an animal that is dropped on open ground become a sapling there, or go beside a tree", async () => {
      const { fox, payment, state: withTrees } = withFox();
      const server = serve(withTrees);
      world.spotAt.mockReturnValue(5);
      show(viewGame(withTrees, "ana"));
      Element.prototype.setPointerCapture = vi.fn();
      const card = button(/^Red Fox/);
      for (const [type, y] of [["pointerdown", 700], ["pointermove", 680], ["pointermove", 400], ["pointerup", 400]] as const) {
        fireEvent(card, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 400, clientY: y }));
      }
      // The hand does not take the click that the browser reports after a drop.
      await act(() => new Promise((resolve) => setTimeout(resolve)));
      expect(screen.getByText("Press a half to choose it")).toBeTruthy();
      expect(button("Play card").disabled).toBe(true);
      click(/^Red Fox.*Left half/);
      expect(screen.getByText("Now press the tree it belongs to")).toBeTruthy();
      act(() => scene.current.onSpot!(1));
      payment.forEach((_, index) => click(["Birch", "Beech"][index]));
      expect(button("Play card").disabled).toBe(false);
      // Turned over it needs no payment, and it still knows where it was dropped.
      click("Flip to sapling");
      expect(screen.queryByRole("region", { name: "Pay for a card" })).toBeNull();
      click("Plant sapling");
      await waitFor(() => expect(server.sent[0]).toMatchObject({ action: { cardId: fox, as: "sapling", spot: 5, payment: [] } }));
    });

    it("puts the card back when it is dropped elsewhere or the drag is cancelled", () => {
      show(viewGame(state, "ana"));
      for (const [spot, end] of [[null, "pointerup"], [3, "pointercancel"]] as const) {
        world.spotAt.mockReturnValue(spot);
        pull();
        pointer(end, 420, 400);
        expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
        expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []);
      }
    });

    describe("beside a tree", () => {
      const { state: withTree } = withFox();
      const treeSpot = 0;
      const drop = (name: RegExp) => {
        Element.prototype.setPointerCapture = vi.fn();
        const card = button(name);
        for (const [type, x, y] of [["pointerdown", 400, 700], ["pointermove", 402, 680], ["pointermove", 420, 400], ["pointerup", 420, 400]] as const) {
          fireEvent(card, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }));
        }
      };

      it("chooses the tree on which an animal is dropped", async () => {
        const server = serve(withTree);
        world.spotAt.mockReturnValue(treeSpot);
        show(viewGame(withTree, "ana"));
        drop(/^Red Fox/);
        expect(world.markSpots.mock.calls.some(([spots]) => spots?.includes(treeSpot) && spots.length > 1)).toBe(true);
        click(/^Red Fox.*Left half/);
        // The tree is known, so the 3D picture stays and the card can be paid at once.
        expect(cards()).toBeNull();
        expect(screen.getByRole("region", { name: "Pay for a card" })).toBeTruthy();
        expect(server.sent).toHaveLength(0);
      });

      it("plants a card that is flipped after it was dropped on a tree beside that tree", () => {
        world.spotAt.mockReturnValue(treeSpot);
        show(viewGame(withTree, "ana"));
        drop(/^Red Fox/);
        click("Flip to sapling");
        const [spots, chosen] = world.markSpots.mock.lastCall!;
        expect(spots).toContain(chosen);
        expect(button("Plant sapling").disabled).toBe(false);
        click("Flip back");
        expect(screen.getByText("Press a half to choose it")).toBeTruthy();
      });

      it("asks nothing when only one half still fits there", () => {
        const [tree, ...others] = withTree.players[0].forest;
        const right = cardPicker().dweller("red-fox", "right");
        const full = { ...tree, slots: { ...tree.slots, right: [right] } };
        const [me, ...rest] = withTree.players;
        world.spotAt.mockReturnValue(treeSpot);
        show(viewGame({ ...withTree, players: [{ ...me, forest: [full, ...others] }, ...rest] }, "ana"));
        drop(/^Red Fox/);
        expect(button(/^Red Fox.*Left half/).getAttribute("aria-pressed")).toBe("true");
        expect(document.querySelectorAll("[data-stage] button[aria-pressed]:disabled")).toHaveLength(1);
      });

      /** Ana's fox in the air above her first tree, which already has dwellers on these sides. */
      const holdOver = (taken: Array<"left" | "right">) => {
        const pick = cardPicker();
        const [tree, ...others] = withTree.players[0].forest;
        const slots = { ...tree.slots, ...Object.fromEntries(taken.map((side) => [side, [pick.dweller("red-fox", side)]])) };
        const [me, ...rest] = withTree.players;
        world.spotAt.mockReturnValue(treeSpot);
        show(viewGame({ ...withTree, players: [{ ...me, forest: [{ ...tree, slots }, ...others] }, ...rest] }, "ana"));
        Element.prototype.setPointerCapture = vi.fn();
        const card = button(/^Red Fox/);
        const move = (type: string, y: number) => fireEvent(card, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 420, clientY: y }));
        move("pointerdown", 700);
        move("pointermove", 680);
        move("pointermove", 400);
        return { drop: () => move("pointerup", 400), halves: () => [...document.querySelectorAll("[data-carried] img")].map((image) => image.hasAttribute("data-blocked")) };
      };

      it("greys out the half that has no room at the tree below it", () => {
        const { halves } = holdOver(["left"]);
        expect(halves()).toEqual([true, false]);
      });

      it("greys out nothing while both halves fit", () => {
        expect(holdOver([]).halves()).toEqual([false, false]);
      });

      it("greys out the whole card above a full tree, and does not play it elsewhere when it is dropped", () => {
        const { drop: letGo, halves } = holdOver(["left", "right"]);
        expect(world.markSpots.mock.lastCall![2]).toContain(treeSpot);
        expect(halves()).toEqual([true, true]);
        expect(document.querySelector("[data-refused=true]")).toBeTruthy();
        letGo();
        expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      });

      it("does not offer a tree without room for the card", () => {
        show(viewGame(state, "ana"));
        world.spotAt.mockReturnValue(null);
        pull();
        expect(world.markSpots.mock.lastCall![0]).not.toContain(treeSpot);
        pointer("pointercancel", 420, 400);
      });
    });

    it("lets a mouse pull a card in any direction, but a finger only upwards", () => {
      Element.prototype.setPointerCapture = vi.fn();
      show(viewGame(state, "ana"));
      const mouse = (type: string, x: number, y: number) => fireEvent(button("Birch"), Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y }), { pointerType: "mouse" }));
      mouse("pointerdown", 400, 700);
      expect(Element.prototype.setPointerCapture).toHaveBeenCalled();
      mouse("pointermove", 340, 690);
      expect(document.querySelectorAll("[data-over]")).toHaveLength(1);
      mouse("pointercancel", 340, 690);
    });

    it("lets go of a card with the finger that holds it, whatever other fingers do and wherever the hand went", () => {
      world.spotAt.mockReturnValue(null);
      show(viewGame(state, "ana"));
      const touch = (at: Element | Window, type: string, pointerId: number, y: number) => fireEvent(at, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 400, clientY: y }), { pointerId, isPrimary: pointerId === 1 }));
      const inTheAir = () => document.querySelectorAll("[data-carried]").length;
      touch(button("Birch"), "pointerdown", 1, 700);
      touch(button("Birch"), "pointermove", 1, 400);
      expect(inTheAir()).toBe(1);
      touch(button("Beech"), "pointerdown", 2, 700);
      touch(button("Beech"), "pointerup", 2, 700);
      expect(inTheAir()).toBe(1);
      // The button that was pressed may be gone by now, so only the window hears of this.
      touch(window, "pointerup", 1, 400);
      expect(inTheAir()).toBe(0);
    });

    it("lets go of a card when the player leaves the window", () => {
      show(viewGame(state, "ana"));
      pull();
      fireEvent(window, new Event("blur"));
      expect(document.querySelectorAll("[data-carried]")).toHaveLength(0);
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    });

    it("hides the hand while a card lies in the middle, except to pay for it", () => {
      show(viewGame(state, "ana"));
      const isHidden = () => screen.getByRole("region", { name: "Your hand" }).hasAttribute("data-hidden");
      world.spotAt.mockReturnValue(3);
      expect(isHidden()).toBe(false);
      click("Birch");
      click("Flip to sapling");
      expect(isHidden()).toBe(true);
      click("Cancel");
      expect(isHidden()).toBe(false);
    });

    it("keeps the hand while a card is paid, also once the price is met", () => {
      const { state } = withFox();
      show(viewGame(state, "ana"));
      const isHidden = () => screen.getByRole("region", { name: "Your hand" }).hasAttribute("data-hidden");
      click(/^Red Fox \//);
      expect(isHidden()).toBe(true);
      click(/^Red Fox.*Left half/);
      expect(isHidden()).toBe(true);
      act(() => scene.current.onSpot!(0));
      expect(isHidden()).toBe(false);
      click("Birch");
      click("Beech");
      expect((button("Play card")).disabled).toBe(false);
      expect(isHidden()).toBe(false);
    });

    it("asks for no payment that the player cannot make", () => {
      const oak = cardPicker().tree("oak");
      show(viewGame(testGame({}, [oak]), "ana"));
      click("Oak");
      expect(screen.getByText("Not enough cards to pay")).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Pay for a card" })).toBeNull();
      expect(screen.getByRole("region", { name: "Your hand" }).hasAttribute("data-hidden")).toBe(false);
    });

    it("clears the screen while a move is watched", () => {
      const view = viewGame(state, "ana");
      show(view, true, false, { id: 1, version: 1, playerId: "ana", type: "pay", cards: ["birch-1"] } as EventView);
      expect(document.querySelector("main")!.dataset.watching).toBe("true");
      expect(screen.getByRole("region", { name: "Your hand" }).hasAttribute("data-hidden")).toBe(true);
    });

    it("hides the hand from whoever waits, until they ask for it", () => {
      show(viewGame({ ...state, currentPlayer: 1 }, "ana"));
      const isHidden = () => screen.getByRole("region", { name: "Your hand" }).hasAttribute("data-hidden");
      expect(isHidden()).toBe(true);
      click("Show hand");
      expect(isHidden()).toBe(false);
      click("Hide hand");
      expect(isHidden()).toBe(true);
    });

    it("leaves a sideways movement to the hand itself", () => {
      show(viewGame(state, "ana"));
      pointer("pointerdown", 400, 700);
      pointer("pointermove", 340, 685);
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []);
    });

    it("moves the tree to another spot by pressing the ground", () => {
      show(viewGame(state, "ana"));
      click("Birch");
      click("Flip to sapling");
      act(() => scene.current.onSpot?.(4));
      expect(world.markSpots.mock.lastCall![1]).toBe(4);
    });

    it("plants at the end of the rows in the cards view, where the place is picked by itself", () => {
      show(viewGame(state, "ana"), false);
      click("Birch");
      click("Flip to sapling");
      const places = screen.getAllByRole("button", { name: "Plant here" });
      expect(places).toHaveLength(1);
      expect(places[0].getAttribute("aria-pressed")).toBe("true");
      expect(places[0].dataset.spot).toBe(String(world.markSpots.mock.lastCall![1]));
      expect(screen.queryByText(/another place/)).toBeNull();
    });

    it("plants a card that is dropped anywhere on the ground of the cards view", () => {
      show(viewGame(state, "ana"), false);
      pull();
      expect(document.querySelectorAll('[data-over="true"]')).toHaveLength(1);
      pointer("pointerup", 420, 400);
      expect(button("Cancel")).toBeTruthy();
      expect(world.markSpots.mock.lastCall![1]).not.toBeNull();
    });

    it("clears the marks and keeps the card in hand when the server refuses", async () => {
      vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.body ? Response.json({ error: "Plant next to your forest" }, { status: 422 }) : new Response(null, { status: 204 })));
      show(viewGame(state, "ana"));
      click("Birch");
      click("Flip to sapling");
      click("Plant sapling");
      expect((await screen.findByRole("alert")).textContent).toBe("Plant next to your forest");
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []);
      expect(button("Birch")).toBeTruthy();
    });

    it("leaves nothing in the air for the next turn when time ran out during a drag", async () => {
      vi.useFakeTimers();
      const server = serve(state);
      world.spotAt.mockReturnValue(3);
      show(viewGame(state, "ana"));
      pull();
      const inTheAir = () => document.querySelectorAll("[data-over]").length;
      expect(inTheAir()).toBe(1);
      const turn = async (by: number, currentPlayer: number) => {
        server.state = { ...state, version: state.version + by, turn: state.turn + by, currentPlayer };
        await act(() => vi.advanceTimersByTimeAsync(3100));
      };
      await turn(1, 1);
      pointer("pointerup", 420, 400);
      await turn(2, 0);
      expect(inTheAir()).toBe(0);
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []);
    });

    it("takes a card back that is dropped on the hand", () => {
      show(viewGame(state, "ana"));
      vi.spyOn(screen.getByRole("region", { name: "Your hand" }), "getBoundingClientRect").mockReturnValue(new DOMRect(300, 650, 200, 130));
      world.spotAt.mockReturnValue(3);
      pull();
      pointer("pointerup", 420, 700);
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    });

    it("takes the rings away with the table", () => {
      const { unmount } = show(viewGame(state, "ana"));
      click("Birch");
      click("Flip to sapling");
      expect(world.markSpots.mock.lastCall![0]).not.toBeNull();
      unmount();
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
    });

    it("drops nothing when time runs out during a drag", async () => {
      vi.useFakeTimers();
      const server = serve(state);
      world.spotAt.mockReturnValue(3);
      show(viewGame(state, "ana"));
      pull();
      server.state = { ...state, version: state.version + 1, turn: state.turn + 1, currentPlayer: 1 };
      await act(() => vi.advanceTimersByTimeAsync(3100));
      pointer("pointerup", 420, 400);
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null, []);
    });
  });

  it("shows the details of any card, also while nobody can play", async () => {
    const pick = cardPicker();
    const [oak, birch] = [pick.tree("oak"), pick.tree("birch")];
    show(viewGame({ ...testGame({ clearing: [birch], currentPlayer: 1 }, [oak]) }, "ana"));
    fireEvent.contextMenu(button("Oak"));
    expect(within(await screen.findByRole("dialog", { name: "Card details" })).getByText("Costs 2 cards")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /^Deck and clearing/ }));
    fireEvent.contextMenu(button("Take Birch from the clearing"));
    expect(await screen.findByText("Free to play")).toBeTruthy();
  });

  it("shows a card with two halves as a whole, with the text of each half", async () => {
    const onClose = vi.fn();
    const faces = cardFaces(cardPicker().dweller("european-hare", "left"));
    render(<MantineProvider><CardDetails faces={faces} onClose={onClose} /></MantineProvider>);
    const dialog = await screen.findByRole("dialog", { name: "Card details" });
    expect(within(dialog).getAllByRole("heading").map(({ textContent }) => textContent)).toEqual(faces.map(({ species }) => getSpecies(species).name));
    expect([...dialog.querySelectorAll("img")].map((image) => image.getAttribute("src"))).toEqual(faces.map(({ image }) => image));
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalled();
  });

  it("reads a card that is held, without choosing it, and not one that is pulled", () => {
    vi.useFakeTimers();
    const onRead = vi.fn();
    const onSelect = vi.fn();
    const oak = cardPicker().tree("oak");
    render(<Hand cards={[oak]} enabled laidOut={[]} loose={false} onDrag={vi.fn()} onRead={onRead} onSelect={onSelect} roleOf={() => null} />);
    const touch = (type: string, x: number) => fireEvent(button("Oak"), Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 10 }), { pointerType: "touch", pointerId: 1 }));
    touch("pointerdown", 10);
    touch("pointermove", 40);
    act(() => void vi.advanceTimersByTime(600));
    expect(onRead).not.toHaveBeenCalled();
    touch("pointerup", 40);

    touch("pointerdown", 10);
    act(() => void vi.advanceTimersByTime(600));
    expect(onRead).toHaveBeenCalledWith(oak);
    touch("pointerup", 10);
    fireEvent.click(button("Oak"));
    expect(onSelect).not.toHaveBeenCalled();
    touch("pointerdown", 10);
    touch("pointerup", 10);
    fireEvent.click(button("Oak"));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("brings a new card into view, because the hand may be wider than a phone", () => {
    const pick = cardPicker();
    const [oak, birch] = [pick.tree("oak"), pick.tree("birch")];
    const props = { laidOut: [], roleOf: () => null, enabled: true, loose: true, onSelect: vi.fn(), onDrag: vi.fn(), onRead: vi.fn() };
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    const { rerender } = render(<Hand cards={[oak]} {...props} />);
    rerender(<Hand cards={[oak]} {...props} enabled={false} />);
    expect(scroll).not.toHaveBeenCalled();
    rerender(<Hand cards={[oak, birch]} {...props} />);
    expect(scroll.mock.contexts).toEqual([button("Birch")]);
  });

  it("plays a card by choosing a half, a spot and the payment", async () => {
    const { fox, payment, state } = withFox();
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const { action } = JSON.parse(String(init.body));
      return Response.json({ view: viewGame(applyAction(state, "ana", action), "ana") });
    });
    vi.stubGlobal("fetch", fetchMock);
    show(viewGame(state, "ana"));
    click("Cards view");

    const play = () => screen.getByRole("button", { name: "Play card" }) as HTMLButtonElement;
    fireEvent.click(screen.getByRole("button", { name: /^Red Fox \// }));
    fireEvent.click(screen.getByRole("button", { name: /^Red Fox.*Left half/ }));
    expect(play().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Place on the left of Linden" }));
    fireEvent.click(screen.getByRole("button", { name: "Birch" }));
    expect(play().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Beech" }));
    fireEvent.click(play());

    await waitFor(() => expect(screen.getByText(/^Waiting for Budi/)).toBeTruthy());
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      version: 1,
      action: { type: "play", cardId: fox, as: "left", treeId: "t2", payment }
    });
    expect(button("Red Fox: details")).toBeTruthy();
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

    await waitFor(() => expect(button(/3 in hand, 2 in cave/)).toBeTruthy());
  });

  it("lets the player stop playing cards with a Mole", async () => {
    const state = testGame({ steps: [{ type: "play", reason: "mole", remaining: null, deferred: [] }] }, [cardPicker().tree("birch")]);
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      Response.json({ view: viewGame(applyAction(state, "ana", JSON.parse(String(init.body)).action), "ana") })
    );
    vi.stubGlobal("fetch", fetchMock);
    show(viewGame(state, "ana"));

    fireEvent.click(screen.getByRole("button", { name: "Done playing cards" }));
    await waitFor(() => expect(screen.getByText(/^Waiting for Budi/)).toBeTruthy());
  });

  it("does not let a waiting player act", () => {
    const birch = cardPicker().tree("birch");
    show(viewGame(testGame({ currentPlayer: 1 }, [birch]), "ana"));

    expect(screen.queryByRole("button", { name: "Draw cards" })).toBeNull();
    expect(button("Birch").getAttribute("aria-disabled")).toBe("true");
    click("Birch");
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    click(/^Deck and clearing/);
    expect(button(/^Take from the deck/).disabled).toBe(true);
  });

  it("counts down only when the room has a time limit", () => {
    show(viewGame(testGame(), "ana", { turnSecondsLeft: 65 }));
    expect(screen.getAllByText("1:05").length).toBeGreaterThan(0);
    cleanup();
    show(viewGame(testGame(), "ana"));
    expect(screen.queryByRole("time")).toBeNull();
    expect(screen.queryByText("1:05")).toBeNull();
  });

  it("shows the final boards without a hand, and the way back", () => {
    show(viewGame(testGame({ status: "finished" }), "ana"));
    expect(screen.getByRole("heading", { name: "Final boards" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Your hand" })).toBeNull();
    expect(button(/^Budi, 0 points/)).toBeTruthy();
    click("Back to results");
    expect(back).toHaveBeenCalled();
  });
});
