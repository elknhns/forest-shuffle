// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React, { useRef, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { baseCards } from "../../../game/engine/cards";
import { applyAction } from "../../../game/engine/engine";
import type { EventView } from "../../../game/engine/events";
import type { GameState } from "../../../game/engine/state";
import { cardPicker, testGame, testTree } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import type { ForestWorld } from "./forest-3d/world";
import { GameTable, type SceneHandlers } from "./game-table";
import { useGame } from "./use-game";

vi.mock("../actions", () => ({ createRoom: vi.fn() }));

const world = { lookDown: vi.fn(), pick: vi.fn(), markSpots: vi.fn(), spotAt: vi.fn<(x: number, y: number) => number | null>() };
let scene: React.RefObject<SceneHandlers>;
let visited: string;
const back = vi.fn();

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

/** What the room does around the table. */
function Table({ view, hasPicture, struggling, watching }: { watching: EventView | null; view: ReturnType<typeof viewGame>; hasPicture: boolean; struggling: boolean }) {
  const { view: current, ...game } = useGame("MOSS42", view);
  const [visitedId, visit] = useState("ana");
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const handlers = useRef<SceneHandlers>({});
  scene = handlers;
  visited = visitedId;
  return <GameTable graphics={{ open: graphicsOpen, onToggle: setGraphicsOpen, struggling }} game={{ ...game, view: current! }} hasPicture={hasPicture} onCover={() => undefined} onResults={back} onVisit={visit} scene={handlers} visitedId={visitedId} watching={watching} world={useRef(world as unknown as ForestWorld)} />;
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

  it("goes to the middle for two cards and home again", async () => {
    const pick = cardPicker();
    const birch = pick.tree("birch");
    const server = serve(testGame({ clearing: [birch], deck: [pick.tree("oak"), pick.tree("beech"), pick.tree("linden")] }, []));
    show(viewGame(server.state, "ana"));
    click("Draw cards");
    expect(visited).toBe("middle");
    expect(screen.getByText("Pick 2 cards from the deck or the clearing")).toBeTruthy();
    expect(button("Back")).toBeTruthy();

    click("Take Birch from the clearing");
    expect(world.pick).toHaveBeenLastCalledWith([birch]);
    expect(screen.getByText("Birch chosen. Pick 1 more.")).toBeTruthy();
    // Nothing is taken yet, so it can be put back.
    click("Take Birch from the clearing");
    expect(world.pick).toHaveBeenLastCalledWith([]);
    click(/^Take from the deck/);
    click("Choose again");
    click("Take Birch from the clearing");
    expect(server.sent).toEqual([]);
    await act(async () => scene.current.onTake?.("deck"));
    await waitFor(() => expect(visited).toBe("ana"));
    expect(server.sent.map((sent) => (sent as { action: unknown }).action)).toEqual([{ type: "draw", from: [birch, "deck"] }]);
  });

  it("takes two cards by pressing the deck twice, and one when there is room for no more", async () => {
    const hand = baseCards.slice(0, 9).map(({ id }) => id);
    for (const [held, from] of [[[], ["deck", "deck"]], [hand, ["deck"]]] as const) {
      const server = serve(testGame({ deck: ["birch-1", "birch-2", "birch-3"] }, [...held]));
      show(viewGame(server.state, "ana"));
      click(from.length === 2 ? "Draw cards" : "Draw 1 card");
      from.forEach(() => click(/^Take from the deck/));
      await waitFor(() => expect(server.sent).toHaveLength(1));
      expect(server.sent[0]).toMatchObject({ action: { type: "draw", from } });
      cleanup();
    }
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

  it("lets the player choose again when the server refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.body ? Response.json({ error: "No" }, { status: 422 }) : new Response(null, { status: 204 })));
    show(viewGame(testGame(), "ana"));
    click("Draw cards");
    click(/^Take from the deck/);
    click(/^Take from the deck/);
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
      click(/^Oak.*Tree/);
      return { server, oak, other, birch };
    };
    const zone = () => screen.getByRole("region", { name: "Pay for a card" });
    const hand = () => within(screen.getByRole("region", { name: "Your hand" }));

    it("lights a leaf for each card with the right symbol, and promises nothing before the last", () => {
      prepare();
      expect(within(zone()).getByText("Take another turn")).toBeTruthy();
      expect(within(zone()).getByRole("img", { name: "0 of 2 brown leaves" })).toBeTruthy();
      expect(within(zone()).getByText("Drop 2 cards here to pay")).toBeTruthy();
      click("Oak");
      expect(within(zone()).getByRole("img", { name: "1 of 2 brown leaves" })).toBeTruthy();
      expect(within(zone()).queryByText("You get the bonus")).toBeNull();
      expect(button("Play card").disabled).toBe(true);
    });

    it("says before it is played that other cards give no bonus, and lets the player take them back", async () => {
      const { server, oak, other, birch } = prepare();
      click("Oak");
      click("Birch");
      expect(within(zone()).getByText("No bonus with these cards")).toBeTruthy();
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
      vi.spyOn(zone(), "getBoundingClientRect").mockReturnValue({ left: 100, right: 700, top: 80, bottom: 360 } as DOMRect);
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

  it("opens the cards by itself for an animal, and closes them once it is played", async () => {
    const { payment, state } = withFox();
    serve(state);
    show(viewGame(state, "ana"));
    expect(cards()).toBeNull();
    click(/^Red Fox \//);
    click(/^Red Fox.*Left half/);
    expect(cards()).toBeTruthy();
    expect(world.lookDown).toHaveBeenLastCalledWith(true);
    expect(screen.getAllByRole("button", { name: /^Place on the left of/ })).toHaveLength(2);
    click("Place on the left of Oak");
    expect(payment).toHaveLength(2);
    click("Birch");
    click("Beech");
    click("Play card");
    await waitFor(() => expect(cards()).toBeNull());
    await waitFor(() => expect(world.lookDown).toHaveBeenLastCalledWith(false));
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

  it("shows the card of whatever was clicked in the forest", async () => {
    show(viewGame(testGame(), "ana"));
    act(() => scene.current.onInspect?.([{ species: "red-fox", symbol: "oak", image: "/fox.jpg" }]));
    expect(await screen.findByText("Red Fox")).toBeTruthy();
  });

  it("suggests Cards view once when the lowest level is still slow", () => {
    show(viewGame(testGame(), "ana"), true, true);
    expect(screen.getByText(/The 3D picture is slow on this device/)).toBeTruthy();
    click("Use cards view");
    expect(world.lookDown).toHaveBeenLastCalledWith(true);
    click("3D view");
    expect(screen.queryByText(/The 3D picture is slow/)).toBeNull();
  });

  it("keeps what was being prepared while everybody watches, but lets nobody act", () => {
    const pick = cardPicker();
    const view = viewGame(testGame({}, [pick.tree("birch"), pick.tree("beech")]), "ana");
    const table = (watching: EventView | null) => <MantineProvider><Table hasPicture struggling={false} view={view} watching={watching} /></MantineProvider>;
    const { rerender } = show(view);
    click("Birch");
    click(/^Sapling/);
    rerender(table({ id: 1, version: 1, playerId: "budi", type: "draw", cause: "turn", cards: [{ cardId: null, from: "deck" }] }));
    expect(screen.getByText(/takes 1 card from the deck$/)).toBeTruthy();
    expect(button("Birch, playing").getAttribute("aria-disabled")).toBe("true");
    expect((button("Plant sapling") as HTMLButtonElement).disabled).toBe(true);
    rerender(table(null));
    expect((button("Plant sapling") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows either the log or the graphics settings", () => {
    show(viewGame(testGame(), "ana"));
    click("Log");
    click("Graphics");
    expect(button("Graphics").getAttribute("aria-expanded")).toBe("true");
    expect(button("Log").getAttribute("aria-expanded")).toBe("false");
    click("Log");
    expect(button("Graphics").getAttribute("aria-expanded")).toBe("false");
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
      click(/^Sapling/);
      const [spots, chosen] = world.markSpots.mock.lastCall!;
      expect(chosen).toBe(spots[0]);
      click("Plant sapling");
      await waitFor(() => expect(server.sent).toHaveLength(1));
      expect(server.sent[0]).toMatchObject({ action: { as: "sapling", spot: spots[0] } });
      await waitFor(() => expect(world.markSpots).toHaveBeenLastCalledWith(null, null));
    });

    it("plants where the card is dropped, after asking how to play it", async () => {
      const server = serve(state);
      world.spotAt.mockReturnValue(3);
      show(viewGame(state, "ana"));
      pull();
      expect(world.markSpots.mock.lastCall![1]).toBe(3);
      pointer("pointerup", 420, 400);
      // The click that follows a drop does not put the card back.
      click("Birch, playing");
      expect(button(/^Birch.*Tree/)).toBeTruthy();
      click(/^Sapling/);
      click("Plant sapling");
      await waitFor(() => expect(server.sent[0]).toMatchObject({ action: { cardId: birch, as: "sapling", spot: 3 } }));
    });

    it("only asks to confirm a sapling when an animal is dropped on open ground", async () => {
      const { fox, state: withTrees } = withFox();
      const server = serve(withTrees);
      world.spotAt.mockReturnValue(5);
      show(viewGame(withTrees, "ana"));
      Element.prototype.setPointerCapture = vi.fn();
      const card = button(/^Red Fox/);
      for (const [type, y] of [["pointerdown", 700], ["pointermove", 680], ["pointermove", 400], ["pointerup", 400]] as const) {
        fireEvent(card, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 400, clientY: y }));
      }
      expect(screen.queryByRole("region", { name: "Play a card" })).toBeNull();
      expect(screen.getByText("Plant this card face down as a sapling?")).toBeTruthy();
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
        expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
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
        // Only what fits beside this tree is offered.
        expect(screen.queryByRole("button", { name: /^Sapling/ })).toBeNull();
        click(/^Red Fox.*Left half/);
        expect(button("Play card")).toBeTruthy();
        expect(document.querySelector("[data-target] [aria-pressed=true]")).toBeTruthy();
        expect(server.sent).toHaveLength(0);
      });

      it("asks nothing when only one half still fits there", () => {
        const [tree, ...others] = withTree.players[0].forest;
        const right = cardPicker().dweller("red-fox", "right");
        const full = { ...tree, slots: { ...tree.slots, right: [right] } };
        const [me, ...rest] = withTree.players;
        world.spotAt.mockReturnValue(treeSpot);
        show(viewGame({ ...withTree, players: [{ ...me, forest: [full, ...others] }, ...rest] }, "ana"));
        drop(/^Red Fox/);
        expect(screen.queryByRole("region", { name: "Play a card" })).toBeNull();
        expect(button("Play card")).toBeTruthy();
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
      const mouse = (type: string, x: number, y: number) => fireEvent(button("Birch"), Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }), { pointerType: "mouse" }));
      mouse("pointerdown", 400, 700);
      expect(Element.prototype.setPointerCapture).toHaveBeenCalled();
      mouse("pointermove", 340, 690);
      expect(document.querySelectorAll("[data-over]")).toHaveLength(1);
      mouse("pointercancel", 340, 690);
    });

    it("leaves a sideways movement to the hand itself", () => {
      show(viewGame(state, "ana"));
      pointer("pointerdown", 400, 700);
      pointer("pointermove", 340, 685);
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
    });

    it("moves the tree to another spot by pressing the ground", () => {
      show(viewGame(state, "ana"));
      click("Birch");
      click(/^Sapling/);
      act(() => scene.current.onSpot?.(4));
      expect(world.markSpots.mock.lastCall![1]).toBe(4);
    });

    it("offers the same places in the cards view", () => {
      show(viewGame(state, "ana"), false);
      click("Birch");
      click(/^Sapling/);
      const places = screen.getAllByRole("button", { name: /^Plant at place/ });
      expect(places[0].getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(places[2]);
      expect(screen.getAllByRole("button", { name: /^Plant at place/ })[2].getAttribute("aria-pressed")).toBe("true");
    });

    it("clears the marks and keeps the card in hand when the server refuses", async () => {
      vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => init?.body ? Response.json({ error: "Plant next to your forest" }, { status: 422 }) : new Response(null, { status: 204 })));
      show(viewGame(state, "ana"));
      click("Birch");
      click(/^Sapling/);
      click("Plant sapling");
      expect((await screen.findByRole("alert")).textContent).toBe("Plant next to your forest");
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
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
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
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
      click(/^Sapling/);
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
      expect(world.markSpots).toHaveBeenLastCalledWith(null, null);
    });
  });

  it("plays a card by choosing a half, a spot and the payment", async () => {
    const { fox, payment, state } = withFox();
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

    await waitFor(() => expect(screen.getByText(/^Waiting for Budi/)).toBeTruthy());
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      version: 1,
      action: { type: "play", cardId: fox, as: "left", treeId: "t2", payment }
    });
    click("Cards view");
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
