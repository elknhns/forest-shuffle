"use client";

import React, { useEffect, useRef } from "react";

import styles from "./frost.module.css";
import { chance } from "./storm";

/** How far the white of the edges reaches, and the ice on it, in pixels. */
const WHITE = 78;
const ICE = { middle: 24, corner: 58 };
/** One stem of ice for this many pixels along the edge. */
const APART = 26;

type Stem = { x: number; y: number; angle: number; length: number; thick: number; depth: number };

/** Draws ice that has grown in from all four edges. */
export function drawFrost(context: CanvasRenderingContext2D, width: number, height: number) {
  let drawn = 0;
  const random = () => chance((drawn += 1), 21);
  context.lineCap = "round";
  const edges = [
    { x: 0, y: 0, alongX: 1, alongY: 0, inX: 0, inY: 1, length: width },
    { x: 0, y: height, alongX: 1, alongY: 0, inX: 0, inY: -1, length: width },
    { x: 0, y: 0, alongX: 0, alongY: 1, inX: 1, inY: 0, length: height },
    { x: width, y: 0, alongX: 0, alongY: 1, inX: -1, inY: 0, length: height }
  ];
  for (const { x, y, inX, inY } of edges) {
    const shade = context.createLinearGradient(x, y, x + inX * WHITE, y + inY * WHITE);
    shade.addColorStop(0, "rgba(232,245,252,.92)");
    shade.addColorStop(0.35, "rgba(214,235,246,.42)");
    shade.addColorStop(1, "rgba(214,235,246,0)");
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
  }

  function grow({ x, y, angle, length, thick, depth }: Stem) {
    const steps = Math.max(3, Math.round(length / 7));
    let [atX, atY, heads] = [x, y, angle];
    for (let step = 0; step < steps; step += 1) {
      const done = step / steps;
      const [nextX, nextY] = [atX + (Math.cos(heads) * length) / steps, atY + (Math.sin(heads) * length) / steps];
      context.strokeStyle = `rgba(255,255,255,${0.85 * (1 - done * 0.6)})`;
      context.lineWidth = thick * (1 - done * 0.75);
      context.beginPath();
      context.moveTo(atX, atY);
      context.lineTo(nextX, nextY);
      context.stroke();
      [atX, atY] = [nextX, nextY];
      heads += (random() - 0.5) * 0.13;
      if (depth > 0 && step > 0) {
        for (const side of [-1, 1]) {
          grow({ x: atX, y: atY, angle: heads + side * 1.02, length: length * (0.42 - done * 0.3), thick: thick * 0.6, depth: depth - 1 });
        }
      }
    }
  }
  for (const { x, y, alongX, alongY, inX, inY, length } of edges) {
    const stems = Math.max(6, Math.round(length / APART));
    for (let index = 0; index < stems; index += 1) {
      const place = (index + random() * 0.8) / stems;
      // The corners are the coldest.
      const reach = ICE.middle + ICE.corner * Math.pow(Math.abs(place - 0.5) * 2, 2.4);
      grow({ x: x + alongX * place * length, y: y + alongY * place * length, angle: Math.atan2(inY, inX) + (random() - 0.5) * 0.75, length: reach, thick: 1.5, depth: 2 });
    }
  }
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
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, []);
  return <canvas aria-hidden="true" className={styles.frost} ref={canvas} />;
}
