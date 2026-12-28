// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Graphics } from "./forest-3d/graphics";
import { GraphicsPanel } from "./graphics-panel";

afterEach(cleanup);

const onChange = vi.fn();
function Panel() {
  const [graphics, setGraphics] = useState<Graphics>({ quality: "auto", frameRate: 60, showRate: false, movesIn3d: true });
  return <GraphicsPanel graphics={graphics} level="medium" onChange={(next) => { onChange(next); setGraphics(next); }} onClose={() => undefined} />;
}
const panel = () => screen.getByRole("complementary", { name: "Graphics" }).textContent;

describe("graphics panel", () => {
  it("shows the level that Auto uses now, and only for Auto", () => {
    render(<Panel />);
    expect(panel()).toContain("Auto lowers the detail when the picture slows down. Now: Medium.");
    fireEvent.click(screen.getByRole("radio", { name: "Low" }));
    expect(onChange).toHaveBeenLastCalledWith({ quality: "low", frameRate: 60, showRate: false, movesIn3d: true });
    expect(panel()).not.toContain("Now:");
  });

  it("offers a limit for the frame rate and shows the number on request", () => {
    render(<Panel />);
    expect((screen.getByRole("radio", { name: "60" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "No limit" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show frame rate" }));
    expect(onChange).toHaveBeenLastCalledWith({ quality: "auto", frameRate: null, showRate: true, movesIn3d: true });
  });

  it("lets a slow device stay in the cards during moves", () => {
    render(<Panel />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Always watch moves in 3D" }));
    expect(onChange).toHaveBeenLastCalledWith({ quality: "auto", frameRate: 60, showRate: false, movesIn3d: false });
  });
});
