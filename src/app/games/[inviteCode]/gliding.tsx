import React from "react";

import type { OnScreen } from "./forest-3d/world";
import styles from "./game-table.module.css";

const GLIDE_MS = 230;
const EASING = "cubic-bezier(.2, .75, .3, 1)";
/** A shorter way than this is not worth a movement. */
const LEAST_PX = 2;

type Seen = { rect: OnScreen; holder: Element | null };
type GlidingProps = {
  children: React.ReactNode;
  still: boolean;
  /** A card of the player is no longer on the table; it was here. */
  onLeave: (cardId: string, from: OnScreen) => void;
};

/**
 * Lets every element with `data-card` glide to its new place whenever the table changes, instead of jumping there.
 * A class, because only `getSnapshotBeforeUpdate` can see where everything was right before a change.
 */
export class Gliding extends React.Component<GlidingProps> {
  private readonly root = React.createRef<HTMLDivElement>();
  private readonly ghosts = new Map<string, () => void>();

  /** The last element of a card counts: the one in the air is drawn after the one it left behind in the hand. */
  private cards(): Map<string, HTMLElement> {
    return new Map([...(this.root.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])].map((element) => [element.dataset.card!, element]));
  }

  getSnapshotBeforeUpdate(): Map<string, Seen> {
    return new Map([...this.cards()].map(([cardId, element]) => [cardId, { rect: rectOf(element), holder: element.closest("section, [data-carried], [data-ghost]") }]));
  }

  componentDidUpdate(_props: GlidingProps, _state: unknown, before: Map<string, Seen>) {
    const now = this.cards();
    for (const [cardId, { rect }] of before) {
      const element = now.get(cardId);
      if (!element || (element.dataset.ghost !== undefined && !this.realOf(cardId))) {
        this.ghosts.get(cardId)?.();
        this.props.onLeave(cardId, rect);
      }
    }
    if (this.props.still || before.size === 0) {
      return;
    }
    for (const [cardId, element] of now) {
      if (element.dataset.carried !== undefined || element.dataset.ghost !== undefined || typeof element.animate !== "function") {
        continue;
      }
      const known = before.get(cardId);
      if (!known) {
        element.animate([{ translate: "0 150%" }, { translate: "0 0" }], { duration: GLIDE_MS * 1.5, easing: EASING });
      } else if (known.holder === element.closest("section")) {
        glide(element, known.rect);
      } else {
        this.carryOver(cardId, element, known.rect);
      }
    }
  }

  componentWillUnmount() {
    this.ghosts.forEach((stop) => stop());
  }

  private realOf(cardId: string): HTMLElement | undefined {
    return [...(this.root.current?.querySelectorAll<HTMLElement>("[data-card]:not([data-ghost])") ?? [])].find((element) => element.dataset.card === cardId);
  }

  /** From one part of the table to another a copy flies above both, because each part cuts off what lies outside of it. */
  private carryOver(cardId: string, element: HTMLElement, from: OnScreen) {
    this.ghosts.get(cardId)?.();
    const to = rectOf(element);
    const ghost = document.createElement("div");
    ghost.className = styles.ghost;
    ghost.dataset.card = cardId;
    ghost.dataset.ghost = "";
    ghost.setAttribute("aria-hidden", "true");
    const art = element.querySelector(`.${CSS.escape(styles.art)}`);
    if (!art) {
      return;
    }
    ghost.append(art.cloneNode(true));
    Object.assign(ghost.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
    this.root.current!.append(ghost);
    element.style.visibility = "hidden";
    const flight = ghost.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: "none" }], { duration: GLIDE_MS, easing: EASING });
    const stop = () => {
      flight.onfinish = null;
      flight.cancel();
      ghost.remove();
      element.style.visibility = "";
      this.ghosts.delete(cardId);
    };
    flight.onfinish = stop;
    this.ghosts.set(cardId, stop);
  }

  render() {
    return <div className={styles.gliding} ref={this.root}>{this.props.children}</div>;
  }
}

function rectOf(element: Element): OnScreen {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

/** `translate` comes on top of the transform that fans the cards out. */
function glide(element: HTMLElement, from: OnScreen) {
  const to = rectOf(element);
  const [x, y] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2];
  if (Math.hypot(x, y) >= LEAST_PX) {
    element.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: GLIDE_MS, easing: EASING });
  }
}
