"use client";

import React, { useEffect, useRef } from "react";

import styles from "./frost.module.css";
import { chance } from "./storm";

/** How far the ice reaches in from the edges, as a share of the shorter side and in pixels. */
const REACH = { share: 0.25, least: 76, most: 200 };
/** From the thin rim of the ice to the thickest of it. */
const [THIN, THICK] = [[78, 134, 200], [232, 244, 255]] as const;
/** One crystal for this many pixels around the screen. */
const APART = 210;
const FEWEST = 10;

const smooth = (value: number) => value * value * (3 - 2 * value);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The same number between 0 and 1 for the same place. Quick, because it is asked for every pixel of the ice. */
function speck(x: number, y: number): number {
  let mixed = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
}

function cloud(x: number, y: number): number {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [right, down] = [smooth(x - column), smooth(y - row)];
  const top = speck(column, row) * (1 - right) + speck(column + 1, row) * right;
  const bottom = speck(column, row + 1) * (1 - right) + speck(column + 1, row + 1) * right;
  return top * (1 - down) + bottom * down;
}

export const reachOf = (width: number, height: number) => Math.min(REACH.most, Math.max(REACH.least, Math.min(width, height) * REACH.share));

/** How cold a place is: 1 at the edge, 0 where no ice gets to. Two edges meet in a corner, so it is the coldest. */
export function coldAt(x: number, y: number, width: number, height: number): number {
  const reach = reachOf(width, height);
  const near = (away: number, far: number) => clamp(1 - away / far) ** 1.7;
  const [side, above] = [near(Math.min(x, width - x), reach), near(Math.min(y, height - y), reach)];
  const corner = near(Math.hypot(Math.min(x, width - x), Math.min(y, height - y)), reach * 2.1);
  return 1 - (1 - side) * (1 - above) * (1 - corner * 0.75);
}

/** Paints the frozen glass: a blue breath of cold that turns into grains of ice, and those into solid white. */
function paintIce(pixels: Uint8ClampedArray, width: number, height: number) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cold = coldAt(x, y, width, height);
      if (cold < 0.004) {
        continue;
      }
      // Ice grows in patches, with a grain in each of them.
      const patch = cloud(x / 46, y / 46) * 0.55 + cloud(x / 15 + 40, y / 15) * 0.45;
      const grain = cloud(x / 3.1, y / 3.1 + 70) * 0.55 + speck(x, y) * 0.45;
      const thick = clamp(cold * 1.08 + (patch - 0.5) * 0.7 * clamp(cold * 3) - 0.1);
      const crust = smooth(clamp((thick + grain * 0.9 - 0.82) / 0.6));
      const white = clamp(crust * 0.62 + thick ** 3 * 0.5);
      const at = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[at + channel] = THIN[channel] + (THICK[channel] - THIN[channel]) * white;
      }
      pixels[at + 3] = 255 * Math.min(0.9, cold * 0.42 + thick * 0.2 + crust * 0.3);
    }
  }
}

type Crystal = { x: number; y: number; size: number; turn: number; shown: number; kind: number };

/** Crystals on the ice, where it is thin enough to see them. */
export function crystalsFor(width: number, height: number): Crystal[] {
  const reach = reachOf(width, height);
  const around = 2 * (width + height);
  const count = Math.max(FEWEST, Math.round(around / APART));
  return Array.from({ length: count }, (_, index) => {
    const random = (salt: number) => chance(index + 1, salt);
    let along = ((index + 0.15 + random(3) * 0.7) / count) * around;
    const deep = reach * (0.2 + random(5) * 0.55);
    const size = reach * (0.05 + random(7) ** 2 * 0.1);
    const looks = { size, turn: random(11) * Math.PI, shown: 0.35 + random(13) * 0.55, kind: Math.floor(random(17) * 3) };
    if (along < width) {
      return { x: along, y: deep, ...looks };
    }
    along -= width;
    if (along < height) {
      return { x: width - deep, y: along, ...looks };
    }
    along -= height;
    return along < width ? { x: width - along, y: height - deep, ...looks } : { x: deep, y: height - (along - width), ...looks };
  });
}

/** Where the arms of a crystal branch, and how long the branches are, both as shares of an arm. */
const branches = [
  [[0.38, 0.3], [0.62, 0.34], [0.82, 0.18]],
  [[0.5, 0.42], [0.78, 0.22]],
  [[0.3, 0.2], [0.48, 0.28], [0.66, 0.24], [0.84, 0.14]]
];

function drawCrystal(context: CanvasRenderingContext2D, { x, y, size, turn, shown, kind }: Crystal) {
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  context.strokeStyle = `rgba(244,250,255,${shown})`;
  context.lineWidth = Math.max(0.8, size * 0.06);
  context.beginPath();
  for (let arm = 0; arm < 6; arm += 1) {
    const [cos, sin] = [Math.cos((arm * Math.PI) / 3), Math.sin((arm * Math.PI) / 3)];
    context.moveTo(0, 0);
    context.lineTo(cos * size, sin * size);
    for (const [at, long] of branches[kind]) {
      for (const side of [-1, 1]) {
        const angle = ((arm + side) * Math.PI) / 3;
        context.moveTo(cos * size * at, sin * size * at);
        context.lineTo(cos * size * at + Math.cos(angle) * size * long, sin * size * at + Math.sin(angle) * size * long);
      }
    }
  }
  context.stroke();
  context.restore();
}

/** Draws a window that freezes over from its edges. */
export function drawFrost(context: CanvasRenderingContext2D, width: number, height: number) {
  // The ice is soft, so one point for each pixel of the page is enough; only the crystals are sharper.
  const glass = document.createElement("canvas");
  Object.assign(glass, { width, height });
  const onGlass = glass.getContext("2d");
  if (onGlass) {
    const ice = onGlass.createImageData(width, height);
    paintIce(ice.data, width, height);
    onGlass.putImageData(ice, 0, 0);
    context.drawImage(glass, 0, 0, width, height);
  }
  context.lineCap = "round";
  crystalsFor(width, height).forEach((crystal) => drawCrystal(context, crystal));
}

/** Ice around the whole screen, once the next winter card ends the game. It lies below everything that can be read or pressed. */
export function Frost() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const picture = canvas.current!;
    const paint = () => {
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      const { innerWidth: width, innerHeight: height } = window;
      Object.assign(picture, { width: width * sharp, height: height * sharp });
      const context = picture.getContext("2d");
      context?.scale(sharp, sharp);
      if (context) {
        drawFrost(context, width, height);
      }
    };
    paint();
    // Meanwhile the picture is stretched, which nobody notices in ice.
    let settled = 0;
    const repaint = () => {
      window.clearTimeout(settled);
      settled = window.setTimeout(paint, 180);
    };
    window.addEventListener("resize", repaint);
    return () => {
      window.clearTimeout(settled);
      window.removeEventListener("resize", repaint);
    };
  }, []);
  return <canvas aria-hidden="true" className={styles.frost} ref={canvas} />;
}
