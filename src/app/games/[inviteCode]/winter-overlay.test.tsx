// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { WinterOverlay } from "./winter-overlay";

afterEach(cleanup);

describe("WinterOverlay", () => {
  it.each([[1, "Winter is getting closer"], [2, "Winter is almost here"], [3, "Winter is here"]] as const)("announces winter card %s", (stage, text) => {
    render(<WinterOverlay stage={stage} still={false} />);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it("is a storm only for the third card, and never with reduced motion", () => {
    const { container, rerender } = render(<WinterOverlay stage={2} still={false} />);
    expect(container.querySelectorAll("i")).toHaveLength(0);
    rerender(<WinterOverlay stage={3} still={false} />);
    expect(container.querySelectorAll("i").length).toBeGreaterThan(20);
    rerender(<WinterOverlay stage={3} still />);
    expect(container.querySelectorAll("i")).toHaveLength(0);
  });

  it("is not there without a winter card", () => {
    const { container } = render(<WinterOverlay stage={null} still={false} />);
    expect(container.innerHTML).toBe("");
  });
});
