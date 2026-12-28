// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { winterCardIds, winterImage } from "../../../game/engine/cards";
import { cardPicker } from "../../../game/engine/testing";
import { CardArt } from "./card-art";

afterEach(cleanup);
const images = () => [...document.querySelectorAll("img")];

describe("the picture of a card", () => {
  it("shows the scan of a winter card", () => {
    render(<CardArt cardId={winterCardIds[0]} />);
    expect(images().map((image) => image.getAttribute("src"))).toEqual([winterImage]);
  });

  it("greys out the halves that cannot be played", () => {
    render(<CardArt cardId={cardPicker().dweller("red-fox", "left")} playable={["right"]} />);
    expect(images().map((image) => image.hasAttribute("data-blocked"))).toEqual([true, false]);
  });
});
