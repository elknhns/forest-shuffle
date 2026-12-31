// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { saplingImage, winterCardIds, winterImage } from "../../../game/engine/cards";
import type { LogEntry } from "../../../game/engine/state";
import { testGame } from "../../../game/engine/testing";
import { viewGame } from "../../../game/engine/view";
import { cardFaces } from "./card-art";
import { LogPanel } from "./log-panel";

afterEach(cleanup);
function show(log: LogEntry[], viewerId: string) {
  const onInspect = vi.fn();
  render(<LogPanel onClose={vi.fn()} onInspect={onInspect} view={viewGame(testGame({ log }), viewerId)} />);
  const lines = screen.getAllByRole("listitem");
  return { onInspect, lines, imagesOf: (line: number) => [...lines[line].querySelectorAll("img")].map((image) => image.getAttribute("src")) };
}

describe("the log", () => {
  const drew: LogEntry = { version: 2, playerId: "ana", text: "drew 1 card from the deck", cards: ["oak-1"], secret: true };

  it("shows a card of one's own and opens it large", () => {
    const { lines, imagesOf, onInspect } = show([drew], "ana");
    expect(imagesOf(0)).toEqual(cardFaces("oak-1").map(({ image }) => image));
    fireEvent.click(within(lines[0]).getByRole("button", { name: "Oak: details" }));
    expect(onInspect).toHaveBeenCalledWith(cardFaces("oak-1"));
  });

  it("shows the back of a card that somebody else drew", () => {
    const { lines, imagesOf } = show([drew], "budi");
    expect(imagesOf(0)).toEqual([saplingImage]);
    expect(within(lines[0]).queryByRole("button")).toBeNull();
  });

  it("shows winter cards, and lines without any card as before", () => {
    const { lines, imagesOf } = show([{ version: 1, playerId: "ana", text: "starts the game" }, { version: 2, playerId: "ana", text: "revealed winter card 1 of 3", cards: [winterCardIds[0]] }], "budi");
    expect(imagesOf(0)).toEqual([winterImage]);
    expect(imagesOf(1)).toEqual([]);
    expect(lines[1].textContent).toContain("starts the game");
  });
});
