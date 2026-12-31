"use client";

import React, { useLayoutEffect, useRef } from "react";

/**
 * Where something comes from and goes back to. An edge means from outside of the screen; "near" is a short way, for what lies in the middle or among other things.
 * "sheet" and "drawer" are panels that belong to the bottom of a phone, and to the right or left side of a wide screen.
 */
export type Way = "top" | "bottom" | "left" | "right" | "near" | "sheet" | "drawer";

const COMES_MS = 280;
const GOES_MS = 200;
const NEAR_PX = 14;
/** As in the styles, where a panel becomes a sheet at the bottom. */
const PHONE_WIDTH = 760;

type Box = Pick<DOMRect, "top" | "right" | "bottom" | "left">;

/** How far it has to be moved to be out of sight, or nearly. */
export function awayFrom(way: Way, { top, right, bottom, left }: Box, screen: { width: number; height: number }): [x: number, y: number] {
  const isPhone = screen.width <= PHONE_WIDTH;
  switch (way) {
    case "top":
      return [0, -bottom];
    case "left":
      return [-right, 0];
    case "right":
      return [screen.width - left, 0];
    case "bottom":
      return [0, screen.height - top];
    case "sheet":
      return awayFrom(isPhone ? "bottom" : "right", { top, right, bottom, left }, screen);
    case "drawer":
      return awayFrom(isPhone ? "bottom" : "left", { top, right, bottom, left }, screen);
    case "near":
      return [0, NEAR_PX];
  }
}

const isStill = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const faraway = (element: HTMLElement, way: Way) => {
  const [x, y] = awayFrom(way, element.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight });
  return { opacity: 0, translate: `${x}px ${y}px` };
};

/**
 * Lets an element slide in when it appears and out when it is gone. React removes it at once, so what slides out is a picture of it that nobody can press.
 * Null leaves the element alone. `enters` is false for what has an entrance of its own.
 */
export function useSlide(element: React.RefObject<HTMLElement | null>, way: Way | null, { enters = true }: { enters?: boolean } = {}) {
  useLayoutEffect(() => {
    const { current } = element;
    if (!current || way === null || typeof current.animate !== "function" || isStill()) {
      return;
    }
    const entrance = enters
      ? current.animate([faraway(current, way), { opacity: 1, translate: "0px 0px" }], { duration: COMES_MS, easing: "cubic-bezier(.2, .75, .3, 1)" })
      : null;
    return () => {
      leaveBehind(current, way);
      // In development it comes a second time, and has to be measured where it belongs.
      entrance?.cancel();
    };
    // Only its coming and going counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function leaveBehind(element: HTMLElement, way: Way) {
  const { left, top, width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0 || getComputedStyle(element).visibility === "hidden") {
    return;
  }
  const end = faraway(element, way);
  const picture = element.cloneNode(true) as HTMLElement;
  const scrolled = [...element.querySelectorAll("*")].map(({ scrollTop }) => scrollTop);
  // It is no card on the table any more, and nothing that a label could point to.
  [picture, ...picture.querySelectorAll<HTMLElement>("[id], [data-card], [data-stage]")].forEach((part) => ["id", "data-card", "data-stage"].forEach((name) => part.removeAttribute(name)));
  picture.inert = true;
  picture.setAttribute("aria-hidden", "true");
  Object.assign(picture.style, { position: "fixed", inset: "auto", left: `${left}px`, top: `${top}px`, width: `${Math.ceil(width) + 1}px`, height: `${height}px`, maxWidth: "none", maxHeight: "none", margin: "0", transform: "none", animation: "none", pointerEvents: "none" });
  // In development React takes everything away once and puts it back; then there is nothing to say goodbye to.
  queueMicrotask(() => {
    if (element.isConnected) {
      return;
    }
    document.body.append(picture);
    picture.querySelectorAll("*").forEach((part, index) => scrolled[index] && (part.scrollTop = scrolled[index]));
    const goodbye = picture.animate([{ opacity: 1, translate: "0px 0px" }, end], { duration: GOES_MS, easing: "ease-in" });
    goodbye.onfinish = goodbye.oncancel = () => picture.remove();
  });
}

type SlideProps<Tag extends keyof React.JSX.IntrinsicElements> = { as: Tag; way?: Way } & Omit<React.ComponentPropsWithoutRef<Tag>, "ref">;

/** An element that slides in and out. */
export function Slide<Tag extends "aside" | "button" | "div" | "li" | "p" | "section">({ as, way = "near", ...rest }: SlideProps<Tag>) {
  const element = useRef<HTMLElement>(null);
  useSlide(element, way);
  return React.createElement(as as string, { ...rest, ref: element });
}
