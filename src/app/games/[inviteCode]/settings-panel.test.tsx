// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Graphics } from "./forest-3d/graphics";
import { SettingsPanel } from "./settings-panel";
import type { SoundSettings } from "../../sound/settings";

afterEach(cleanup);

const onChange = vi.fn();
const onSound = vi.fn();
function Panel({ withPicture = true }: { withPicture?: boolean }) {
  const [graphics, setGraphics] = useState<Graphics>({ quality: "auto", frameRate: 60, showRate: false, movesIn3d: true });
  const [sound, setSound] = useState<SoundSettings>({ on: true, volume: 0.6, music: true });
  return <SettingsPanel onSound={(next) => { onSound(next); setSound(next); }} sound={sound} graphics={withPicture ? graphics : null} level="medium" onChange={(next) => { onChange(next); setGraphics(next); }} onClose={() => undefined} />;
}
const panel = () => screen.getByRole("complementary", { name: "Settings" }).textContent;

describe("settings panel", () => {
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

  it("turns the forest down or off, also without a 3D picture", () => {
    render(<Panel withPicture={false} />);
    expect(screen.queryByRole("radio", { name: "Low" })).toBeNull();
    fireEvent.change(screen.getByRole("slider", { name: "Volume" }), { target: { value: "25" } });
    expect(onSound).toHaveBeenLastCalledWith({ on: true, volume: 0.25, music: true });
    fireEvent.click(screen.getByRole("checkbox", { name: "Soft music" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Forest sounds" }));
    expect(onSound).toHaveBeenLastCalledWith({ on: false, volume: 0.25, music: false });
    expect(screen.queryByRole("slider")).toBeNull();
  });
});
