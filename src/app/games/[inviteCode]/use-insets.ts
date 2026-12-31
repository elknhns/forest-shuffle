import { useEffect, useState, type RefObject } from "react";

import type { Insets } from "./forest-3d/world";

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** The side of the screen that a panel belongs to, and how far it reaches into it. */
export function insetOf({ top, right, bottom, left, width }: Pick<DOMRect, "top" | "right" | "bottom" | "left" | "width">, screen: { width: number; height: number }): Partial<Insets> {
  if (width === 0) {
    return {};
  }
  if (width >= screen.width * 0.6) {
    return top < screen.height - bottom ? { top: bottom } : { bottom: screen.height - top };
  }
  return left < screen.width - right ? { left: right } : { right: screen.width - left };
}

/** Where a panel comes to rest, also while it still slides in. */
function restOf(element: HTMLElement) {
  const { top, right, bottom, left, width } = element.getBoundingClientRect();
  const [x = 0, y = 0] = (getComputedStyle(element).translate ?? "").split(" ").map((length) => Number.parseFloat(length) || 0);
  return { top: top - y, right: right - x, bottom: bottom - y, left: left - x, width };
}

/** How much of the world these panels cover, kept current while they fold, grow or the window changes. */
export function useInsets(...panels: Array<RefObject<HTMLElement | null>>): Insets {
  const [insets, setInsets] = useState(none);
  useEffect(() => {
    const elements = panels.flatMap(({ current }) => current ?? []);
    const measure = () => {
      const screen = { width: window.innerWidth, height: window.innerHeight };
      const next: Insets = Object.assign({}, none, ...elements.map((element) => insetOf(restOf(element), screen)));
      setInsets((known) => ((Object.keys(next) as Array<keyof Insets>).every((side) => known[side] === next[side]) ? known : next));
    };
    const observer = new ResizeObserver(measure);
    elements.forEach((element) => observer.observe(element));
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
    // The refs themselves never change; whoever swaps the panels mounts this hook anew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return insets;
}
