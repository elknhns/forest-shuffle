// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "game-table.module.css"), "utf8").replaceAll(/:global\(([^)]+)\)/g, "$1");

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

it("keeps presses on the cards and buttons at the bottom from reaching the 3D world", () => {
  document.head.innerHTML = `<style>${css}</style>`;
  document.body.innerHTML = `
    <div class="bottom">
      <div class="prompts"><div class="options"><button class="option"></button></div></div>
      <div class="moves"><button></button></div>
      <section class="hand"><button class="card"></button></section>
      <div class="views"><button></button></div>
    </div>`;
  expect(getComputedStyle(document.querySelector(".bottom")!).pointerEvents).toBe("none");
  expect([...document.querySelectorAll("button")].map((button) => getComputedStyle(button).pointerEvents)).toEqual(["auto", "auto", "auto", "auto"]);
});
