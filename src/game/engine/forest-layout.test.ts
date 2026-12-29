import { describe, expect, it } from "vitest";

import { baseCards } from "./cards";
import { CAVE, layoutForest, TOAD_NEST, TREE_SPACING, type Position } from "./forest-layout";
import { SQUEEZE } from "./forest-spots";
import { cardPicker, testTree } from "./testing";

const distance = (a: Position, b: Position) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Trees may stand closer together from front to back, where nothing large lives. */
const apart = (a: Position, b: Position) => Math.hypot(a[0] - b[0], ((a[2] - b[2]) * SQUEEZE.x) / SQUEEZE.z);
const slots = { top: [], bottom: [], left: [], right: [] };

describe("3D forest layout", () => {
  it("shows one model per hare, all apart from each other and near their tree", () => {
    const hares = baseCards.flatMap((card) => (card.kind === "split" && card.faces.left?.species === "european-hare" ? [card.id] : []));
    const [tree] = layoutForest([testTree("t1", cardPicker().tree("birch"), { left: hares })]);

    expect(hares.length).toBeGreaterThan(4);
    expect(tree.dwellers).toHaveLength(hares.length);
    tree.dwellers.forEach(({ position }, index) => {
      expect(distance(position, [0, 0, 0])).toBeLessThan(TREE_SPACING / 2);
      for (const other of tree.dwellers.slice(index + 1)) {
        expect(distance(position, other.position)).toBeGreaterThan(0.55);
      }
    });
  });

  it("keeps trees apart and never moves them when the forest grows", () => {
    const forest = Array.from({ length: 40 }, (_, index) => ({ id: `t${index}`, cardId: null, slots }));
    const placed = layoutForest(forest);

    expect(layoutForest(forest.slice(0, 7))).toEqual(placed.slice(0, 7));
    placed.forEach(({ position }, index) => {
      for (const other of placed.slice(index + 1)) {
        expect(apart(position, other.position)).toBeGreaterThanOrEqual(TREE_SPACING - 0.001);
      }
    });
  });

  it("leaves the cave free, however large the forest gets", () => {
    const forest = Array.from({ length: 40 }, (_, index) => ({ id: `t${index}`, cardId: null, slots }));
    for (const { position } of layoutForest(forest)) {
      expect(apart(position, CAVE.position)).toBeGreaterThan(TREE_SPACING - 0.001);
    }
  });

  it("gives a single dweller room to roam, but not into the next tree or its neighbours", () => {
    const pick = cardPicker();
    const alone = layoutForest([testTree("t1", pick.tree("birch"), { left: [pick.dweller("european-hare", "left")] })])[0].dwellers[0];
    expect(alone.room.out).toBeGreaterThan(0.7);
    expect(distance(alone.position, [0, 0, 0]) + alone.room.out).toBeLessThan(TREE_SPACING / 2);

    const hares = baseCards.flatMap((card) => (card.kind === "split" && card.faces.left?.species === "european-hare" ? [card.id] : []));
    const crowd = layoutForest([testTree("t1", cardPicker().tree("birch"), { left: hares })])[0].dwellers;
    crowd.forEach(({ room }) => expect(room.out).toBeLessThan(alone.room.out / 2));
  });

  it("gives two toads a stone each, so that one alone leaves the other empty", () => {
    const pick = cardPicker();
    const toads = [pick.dweller("common-toad", "bottom"), pick.dweller("common-toad", "bottom")];
    const [alone] = layoutForest([testTree("t1", pick.tree("oak"), { bottom: toads.slice(0, 1) })])[0].dwellers;
    const [first, second] = layoutForest([testTree("t1", pick.tree("oak"), { bottom: toads })])[0].dwellers;
    expect(alone.position).toEqual(first.position);
    expect(alone.position[0]).not.toBeCloseTo(0);
    expect(second.position[0]).toBeCloseTo(-first.position[0]);
    expect(first.position[1]).toBe(TOAD_NEST.height);
  });

  it("sits birds lower on a sapling than on a tree", () => {
    const pick = cardPicker();
    const bird = [pick.dweller("bullfinch", "top")];
    const [grown, young] = layoutForest([testTree("t1", pick.tree("oak"), { top: bird }), { id: "t2", cardId: null, slots: { ...slots, top: bird } }]);
    expect(young.dwellers[0].position[1]).toBeLessThan(grown.dwellers[0].position[1]);
  });

  it("seats several cards along one branch, and lets the rest fly above it", () => {
    const pick = cardPicker();
    const flock = (["peacock-butterfly", "purple-emperor", "camberwell-beauty", "large-tortoiseshell", "peacock-butterfly", "purple-emperor"] as const).map((id) => pick.dweller(id, "top"));
    const [one] = layoutForest([testTree("t1", pick.tree("oak"), { top: flock.slice(0, 1) })])[0].dwellers;
    const all = layoutForest([testTree("t1", pick.tree("oak"), { top: flock })])[0].dwellers;
    // Nobody makes room for a newcomer.
    expect(all[0]).toEqual(one);
    expect(all.map(({ aloft }) => aloft ?? false)).toEqual([false, false, false, true, true, true]);
    all.slice(0, 3).forEach(({ position }) => expect(position[0]).toBe(0));
    for (const [index, { position: [x, y, z] }] of all.entries()) {
      all.slice(index + 1).forEach(({ position }) => expect(Math.hypot(position[0] - x, position[1] - y, position[2] - z)).toBeGreaterThan(0.25));
    }
  });

  it("puts birds on branches, bats in the air and mushrooms on the ground", () => {
    const pick = cardPicker();
    const tree = testTree("t1", pick.tree("oak"), {
      top: [pick.dweller("bullfinch", "top")],
      left: [pick.dweller("barbastelle-bat", "left")],
      bottom: [pick.dweller("fly-agaric", "bottom")]
    });
    const heights = Object.fromEntries(layoutForest([tree])[0].dwellers.map(({ face, position }) => [face.species, position[1]]));

    expect(heights["fly-agaric"]).toBe(0);
    expect(heights["barbastelle-bat"]).toBeGreaterThan(0);
    expect(heights.bullfinch).toBeGreaterThan(heights["barbastelle-bat"]);
  });

  it("keeps a sapling's species hidden", () => {
    expect(layoutForest([{ id: "t1", cardId: null, slots }])[0].face).toBeNull();
  });
});
