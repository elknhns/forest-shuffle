import { describe, expect, it } from "vitest";

import { treeSpecies } from "./cards";
import { scorePlayers } from "./scoring";
import type { ForestTree } from "./state";
import { cardPicker, testTree } from "./testing";

const score = (forest: ForestTree[], other: ForestTree[] = [], caveCount = 0) =>
  scorePlayers([{ forest, caveCount }, { forest: other, caveCount: 0 }])[0];
const points = (forest: ForestTree[], label: string, other: ForestTree[] = []) =>
  score(forest, other).lines.find((line) => line.label === label)?.points;

describe("scoring", () => {
  it("scores Lindens by majority, where a tie counts and a Carpenter Bee helps", () => {
    const cards = cardPicker();
    const lindens = (count: number) => Array.from({ length: count }, (_, index) => testTree(`l${index}`, cards.tree("linden")));
    const [mine, theirs] = [lindens(2), lindens(3)];
    expect(points(mine, "Linden", theirs)).toBe(2);
    mine[0].slots.left.push(cards.dweller("violet-carpenter-bee", "left"));
    expect(points(mine, "Linden", theirs)).toBe(6);
  });

  it("counts a Carpenter Bee towards the Beech threshold without scoring it", () => {
    const cards = cardPicker();
    const beeches = Array.from({ length: 3 }, (_, index) => testTree(`b${index}`, cards.tree("beech")));
    expect(points(beeches, "Beech")).toBe(0);
    beeches[0].slots.right.push(cards.dweller("violet-carpenter-bee", "right"));
    expect(points(beeches, "Beech")).toBe(15);
  });

  it("scores Horse Chestnuts as one set including Carpenter Bees", () => {
    const cards = cardPicker();
    const trees = Array.from({ length: 2 }, (_, index) => testTree(`h${index}`, cards.tree("horse-chestnut")));
    expect(points(trees, "Horse Chestnut")).toBe(4);
    trees.forEach((tree) => tree.slots.right.push(cards.dweller("violet-carpenter-bee", "right")));
    expect(points(trees, "Horse Chestnut")).toBe(16);
  });

  it("needs all eight species for Oaks and Wild Strawberries; saplings do not count", () => {
    const cards = cardPicker();
    const strawberries = cards.dweller("wild-strawberries", "bottom");
    const forest = treeSpecies.map((id) => testTree(id, cards.tree(id)));
    forest[0].slots.bottom.push(strawberries);
    expect(points(forest, "Oak")).toBe(10);
    expect(points(forest, "Wild Strawberries")).toBe(10);
    forest[7].sapling = true;
    expect(points(forest, "Oak")).toBe(0);
    expect(points(forest, "Sycamore")).toBe(8);
  });

  it("scores hares together and counts shared cards for a Silver Fir", () => {
    const cards = cardPicker();
    const hares = Array.from({ length: 4 }, () => cards.dweller("european-hare", "left"));
    const forest = [testTree("t1", cards.tree("silver-fir"), { left: hares, right: [cards.dweller("red-fox", "right")] })];
    expect(points(forest, "European Hare")).toBe(16);
    expect(points(forest, "Red Fox")).toBe(8);
    expect(points(forest, "Silver Fir")).toBe(10);
  });

  it("splits butterflies into sets of different species", () => {
    const cards = cardPicker();
    const butterflies = ["peacock-butterfly", "purple-emperor", "camberwell-beauty", "peacock-butterfly", "purple-emperor"] as const;
    const forest = butterflies.map((id, index) => testTree(`t${index}`, cards.tree("birch"), { top: [cards.dweller(id, "top")] }));
    expect(points(forest, "Butterfly sets")).toBe(9);
  });

  it("needs three different bats, and a bat beside a dormouse", () => {
    const cards = cardPicker();
    const barbastelle = cards.dweller("barbastelle-bat", "right");
    const dormouse = cards.dweller("european-fat-dormouse", "left");
    const forest = [
      testTree("t1", cards.tree("birch"), { left: [dormouse], right: [barbastelle] }),
      testTree("t2", cards.tree("birch"), { left: [cards.dweller("bechsteins-bat", "left")] })
    ];
    expect(points(forest, "European Fat Dormouse")).toBe(15);
    expect(points(forest, "Barbastelle Bat")).toBe(0);
    forest[1].slots.right.push(cards.dweller("greater-horseshoe-bat", "right"));
    expect(points(forest, "Barbastelle Bat")).toBe(5);
  });

  it("counts matching visible tree symbols for a Roe Deer, itself included", () => {
    const cards = cardPicker();
    const forest = [
      testTree("t1", cards.tree("beech"), { right: [cards.dweller("roe-deer", "right", "beech")], left: [cards.dweller("european-hare", "left", "beech")] }),
      testTree("t2", cards.tree("beech"), {}, true)
    ];
    expect(points(forest, "Roe Deer")).toBe(9);
  });

  it("scores toads only in pairs, trees that are full, and cave cards", () => {
    const cards = cardPicker();
    const toads = [cards.dweller("common-toad", "bottom"), cards.dweller("common-toad", "bottom")];
    const tree = testTree("t1", cards.tree("birch"), {
      top: [cards.dweller("goshawk", "top")],
      bottom: [toads[0]],
      left: [cards.dweller("beech-marten", "left")],
      right: [cards.dweller("squeaker", "right")]
    });
    expect(points([tree], "Beech Marten")).toBe(5);
    expect(points([tree], "Common Toad")).toBe(0);
    tree.slots.bottom.push(toads[1]);
    expect(points([tree], "Common Toad")).toBe(10);
    // Birch 1, Goshawk 3, Marten 5, Squeaker 1, Toads 10, Cave 7.
    expect(score([tree], [], 7).total).toBe(27);
  });
});
