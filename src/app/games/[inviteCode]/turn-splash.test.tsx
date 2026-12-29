// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { TurnSplash } from "./turn-splash";

afterEach(cleanup);

describe("TurnSplash", () => {
  it.each([[false, "Your turn"], [true, "Extra turn"]])("announces one's own turn (extra: %s)", (extra, text) => {
    render(<TurnSplash splash={{ turn: 4, extra, name: null }} />);
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it("only mentions an extra turn of somebody else, and no other", () => {
    const { rerender } = render(<TurnSplash splash={{ turn: 4, extra: true, name: "Budi" }} />);
    expect(screen.getByRole("status").textContent).toBe("Budi takes an extra turn");
    rerender(<TurnSplash splash={{ turn: 5, extra: false, name: "Budi" }} />);
    expect(screen.queryByRole("status")).toBeNull();
    rerender(<TurnSplash splash={null} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
