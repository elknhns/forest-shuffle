// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import styles from "./game-table.module.css";
import { Gliding } from "./gliding";

/** jsdom knows no layout and no animations, so the test says where things are. */
const animate = vi.fn((): { cancel(): void; onfinish: (() => void) | null } => ({ cancel: vi.fn(), onfinish: null }));
const onLeave = vi.fn();
beforeEach(() => {
  Object.assign(Element.prototype, { animate });
  vi.stubGlobal("CSS", { escape: (text: string) => text });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(Number(this.getAttribute("data-at")), 0, 80, 112);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
const table = (hand: Record<string, number>, payment: Record<string, number> = {}, still = false) => (
  <Gliding onLeave={onLeave} still={still}>
    {[hand, payment].map((cards, index) => (
      <section key={index}>{Object.entries(cards).map(([id, at]) => <div data-at={at} data-card={id} key={id}><span className={styles.art} /></div>)}</section>
    ))}
  </Gliding>
);
const animated = () => animate.mock.contexts.map((element) => (element as unknown as HTMLElement).dataset.card);

describe("cards on the table", () => {
  it("lets cards make room, and a new one come up from below", () => {
    const { rerender } = render(table({ oak: 0, birch: 100 }));
    expect(animate).not.toHaveBeenCalled();
    rerender(table({ oak: 0, fox: 100, birch: 200 }));
    expect(animated()).toEqual(["fox", "birch"]);
    expect(animate.mock.calls[1]).toEqual([[{ translate: "-100px 0px" }, { translate: "0 0" }], expect.anything()]);
  });

  it("tells where a card was when it leaves", () => {
    const { rerender } = render(table({ oak: 0, birch: 100 }));
    rerender(table({ oak: 0 }));
    expect(onLeave).toHaveBeenCalledExactlyOnceWith("birch", expect.objectContaining({ left: 100, width: 80 }));
  });

  it("flies above everything from one part of the table to another", () => {
    const { rerender } = render(table({ oak: 0, birch: 100 }));
    rerender(table({ oak: 0 }, { birch: 300 }));
    expect(document.querySelectorAll("[data-ghost]")).toHaveLength(1);
    expect(onLeave).not.toHaveBeenCalled();
    animate.mock.results[0].value.onfinish!();
    expect(document.querySelector("[data-ghost]")).toBeNull();
  });

  it("moves nothing when the player wants no motion", () => {
    const { rerender } = render(table({ oak: 0, birch: 100 }));
    rerender(table({ birch: 0 }, {}, true));
    expect(animate).not.toHaveBeenCalled();
  });
});
