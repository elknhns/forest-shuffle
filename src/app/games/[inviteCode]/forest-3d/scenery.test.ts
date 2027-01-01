import { type InstancedMesh, Object3D } from "three";
import { describe, expect, it } from "vitest";

import { CAVE, layoutForest } from "../../../../game/engine/forest-layout";
import { MAX_SPOTS, placeOf } from "../../../../game/engine/forest-spots";
import { cardPicker, testTree } from "../../../../game/engine/testing";
import { antAt, flockOf, flutterAt, gnatAt } from "./crowd";
import { hillHeight } from "./detailed/ant-hill";
import { leafColors } from "./leaf-colors";
import { createLitter, piecesOf, snowOf, throwOf, thrownAt } from "./litter";
import { huntAt } from "./motion";
import { outlineOf } from "./outline";
import { encircles, sproutsOf } from "./plant-ring";
import { rocksOn } from "./rocks";
import { flowersOn, hillsOn } from "./season-ground";
import { createSeason, STEAM_MS } from "./snow";
import { blanketOf } from "./snow-blanket";
import { cloudsOn } from "./steam";

const outline = outlineOf(0);
const pick = cardPicker();
const trees = layoutForest([testTree("a", pick.tree("birch")), testTree("b", pick.tree("silver-fir")), testTree("c", pick.tree("oak")), { id: "d", cardId: null, slots: { top: [], bottom: [], left: [], right: [] } }]);

describe("rocks", () => {
  it("lie in many sizes, away from the trees, and boulders never where one can be planted", () => {
    const rocks = rocksOn(14, outline, trees);
    const sizes = rocks.map(({ size }) => size);
    expect(rocks.length).toBeGreaterThan(40);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(3);
    for (const { x, z, size } of rocks) {
      expect(Math.hypot(x, z) + size).toBeLessThan(14 * outline(Math.atan2(z, x)));
      trees.forEach(({ position }) => expect(Math.hypot(x - position[0], z - position[2])).toBeGreaterThan(1.7 + size));
      for (let spot = 0; size > 0.3 && spot < MAX_SPOTS; spot += 1) {
        const [atX, atZ] = placeOf(spot);
        expect(Math.hypot(x - atX, z - atZ)).toBeGreaterThan(0.9 + size);
      }
    }
  });

  it("stay where they are when the island grows", () => {
    const larger = new Set(rocksOn(18, outline, trees).map(({ x, z }) => `${x},${z}`));
    expect(rocksOn(10, outline, trees).every(({ x, z }) => larger.has(`${x},${z}`))).toBe(true);
  });
});

describe("leaves in autumn", () => {
  it("have the colours of their tree and lie below it", () => {
    const [birch, fir, , sapling] = trees;
    const leaves = piecesOf(birch, "leaves");
    // Most fall once and stay, a few fall again and again, and all of them come out of the crown.
    expect(leaves.filter(({ round }) => round === 0).length).toBeGreaterThan(100);
    expect(leaves.some(({ round }) => round > 0)).toBe(true);
    leaves.forEach(({ from }) => expect(from).toBeGreaterThan(3));
    leaves.forEach(({ x, z }) => expect(Math.hypot(x - birch.position[0], z - birch.position[2])).toBeLessThan(1.9));
    expect(new Set(piecesOf(fir, "leaves").map(({ color }) => color))).not.toEqual(new Set(leaves.map(({ color }) => color)));
    expect(piecesOf(birch, "cones")).toHaveLength(0);
    expect(piecesOf(fir, "cones").length).toBeGreaterThan(0);
    // Its card is secret, and it has no leaves to spare.
    expect(piecesOf(sapling, "leaves")).toHaveLength(0);
  });
});

describe("the leaves that a new tree throws", () => {
  it("fly up and to all sides, and come down gently on the ground", () => {
    for (const tree of trees) {
      const [x, , z] = tree.position;
      const leaves = throwOf(tree);
      const quarters = new Set<string>();
      for (const leaf of leaves) {
        const heights = Array.from({ length: 200 }, (_, step) => thrownAt(leaf, step / 20)[1]);
        expect(Math.max(...heights)).toBeGreaterThan(leaf.y + 0.25);
        const [endX, endY, endZ] = thrownAt(leaf, 60);
        expect(endY).toBeCloseTo(0.03, 1);
        expect(leaf.thrown!.lands).toBeLessThan(13);
        expect(Math.hypot(endX - x, endZ - z)).toBeLessThan(5);
        quarters.add(`${endX > x}${endZ > z}`);
      }
      expect(quarters.size).toBe(4);
    }
    const [birch, , , sapling] = trees;
    expect(throwOf(sapling).length).toBeLessThan(throwOf(birch).length);
  });
});

describe("the leaves below a beech", () => {
  it("are those of its own green crown, not of a horse chestnut", () => {
    const [beech, chestnut] = layoutForest([testTree("e", pick.tree("beech")), testTree("f", pick.tree("horse-chestnut"))]);
    const colors = (tree: typeof beech) => new Set(piecesOf(tree, "leaves").map(({ color }) => color));
    expect([...colors(beech)].every((color) => (Object.values(leafColors.beech) as string[]).includes(color))).toBe(true);
    colors(chestnut).forEach((color) => expect(colors(beech).has(color)).toBe(false));
  });
});

describe("the end of the game", () => {
  it("puts hills of snow between the trees and flowers around them", () => {
    const hills = hillsOn({ trees, radius: 12 }, outline);
    expect(hills.length).toBeGreaterThan(trees.length + 8);
    hills.slice(trees.length).forEach(({ x, z, wide }) => trees.forEach(({ position }) => expect(Math.hypot(x - position[0], z - position[2])).toBeGreaterThan(wide + 1.7)));
    const flowers = flowersOn({ trees, radius: 12 }, outline);
    expect(flowers.length).toBeGreaterThan(150);
    expect(new Set(flowers.map(({ color }) => color)).size).toBeGreaterThan(3);
    flowers.forEach(({ x, z }) => expect(Math.hypot(x - CAVE.position[0], z - CAVE.position[2])).toBeGreaterThan(2));
  });
});

describe("the blanket of snow", () => {
  const ground = { trees, radius: 12 };
  const blanket = blanketOf(hillsOn(ground, outline), 12, outline);
  const [position, deep] = [blanket.getAttribute("position"), blanket.getAttribute("deep")];
  const corners = Array.from({ length: position.count }, (_, corner) => ({ x: position.getX(corner), y: position.getY(corner), z: position.getZ(corner), deep: deep.getX(corner) }));

  it("is one piece that is high on the hills and runs out flat and thin", () => {
    expect(Math.max(...corners.map(({ y }) => y))).toBeGreaterThan(0.4);
    // At the edge of the land even a high hill has to end.
    const inland = corners.filter(({ x, z }) => 12 * outline(Math.atan2(z, x)) - Math.hypot(x, z) > 1.1);
    inland.filter((corner) => corner.deep < 0.5).forEach(({ y }) => expect(y).toBeLessThan(0.06));
    expect(corners.some((corner) => corner.deep > 0 && corner.deep < 0.5)).toBe(true);
    expect(new Set(corners.map(({ x, z }) => `${x.toFixed(3)} ${z.toFixed(3)}`)).size).toBe(corners.length);
  });

  it("leaves the cave free and never hangs over the edge", () => {
    for (const { x, z } of corners.filter((corner) => corner.deep > 0)) {
      expect(Math.hypot(x, z)).toBeLessThan(12 * outline(Math.atan2(z, x)));
      expect(Math.hypot(x - CAVE.position[0], z - CAVE.position[2])).toBeGreaterThan(1.1);
    }
  });
});

describe("the steam of melting snow", () => {
  it("rises from the whole ground and from every crown, but not from a sapling", () => {
    const clouds = cloudsOn({ trees, radius: 12 }, outline);
    clouds.forEach(({ x, z, from }) => {
      expect(Math.hypot(x, z)).toBeLessThan(12 * outline(Math.atan2(z, x)) + 1);
      expect(from).toBeLessThanOrEqual(0.5);
    });
    expect(clouds.filter(({ y }) => y > 0)).toHaveLength(3 * 5);
    expect(cloudsOn({ trees: [], radius: 60 }, outline)).toHaveLength(210);
  });

  it("comes only when all snow goes, and not without movement", () => {
    const season = createSeason();
    const after = (ms: number) => (season.update(0), season.update(ms), season.steam.value);
    season.turn(2, false, 0, true);
    season.turn(1, false, 0, false);
    expect(after(500)).toBe(0);
    season.turn(1, true, 0, false);
    expect(after(STEAM_MS / 2)).toBeCloseTo(0.5);
    expect(season.isTurning()).toBe(true);
    season.update(STEAM_MS + 1);
    expect([season.steam.value, season.isTurning()]).toEqual([0, false]);
    season.turn(2, false, 0, true);
    season.turn(2, true, 0, true);
    expect(after(500)).toBe(0);
  });
});

describe("the snow that slips off a tree", () => {
  const [birch, fir, , sapling] = trees;

  it("comes down from its own crown in several small loads", () => {
    for (const tree of [birch, fir]) {
      const grains = snowOf(tree);
      expect(new Set(grains.map(({ phase }) => phase)).size).toBeGreaterThan(4);
      grains.forEach(({ x, z, from }) => {
        expect(from).toBeGreaterThan(2.6);
        expect(Math.hypot(x - tree.position[0], z - tree.position[2])).toBeLessThan(2);
      });
    }
    expect(snowOf(sapling)).toHaveLength(0);
  });

  it("is only there in winter, when no leaf falls any more", () => {
    const [parent, snow, leaves] = [new Object3D(), { value: 0 }, { value: 1 }];
    const litter = createLitter(parent, snow, leaves, false);
    litter.show([birch], true);
    const seen = () => {
      litter.tend(true);
      return parent.children.filter(({ visible }) => visible).map(({ name }) => name);
    };
    expect(seen()).toEqual(["leaves"]);
    [snow.value, leaves.value] = [0.45, 0.4];
    expect(seen()).toEqual(["leaves", "snow"]);
    [snow.value, leaves.value] = [1, 0];
    expect(seen()).toEqual(["snow"]);
    litter.dispose();
  });
});

describe("the leaves of a tree that comes up", () => {
  it("wait for it, also when it is the very first one", () => {
    const parent = new Object3D();
    const litter = createLitter(parent, { value: 0 }, { value: 1 }, false);
    litter.show([], false);
    litter.show([trees[0]], false);
    const since = parent.children.flatMap((mesh) => [...(mesh as InstancedMesh).geometry.getAttribute("aSince").array]);
    expect(since.length).toBeGreaterThan(0);
    // -2 waits for its start; -1 would be a leaf that has always been there.
    expect(new Set(since)).toEqual(new Set([-2]));
    litter.dispose();
  });
});

describe("what grows below a tree", () => {
  it("stands all around the trunk, the first one in front", () => {
    for (const species of ["tree-ferns", "blackberries", "moss", "wild-strawberries", "fly-agaric"] as const) {
      expect(encircles(species)).toBe(true);
      const [first, ...others] = sproutsOf(species);
      expect(first).toMatchObject({ z: 0, size: 1 });
      const quarters = new Set(others.map(({ x, z }) => `${x > 0}${z > 0}`));
      expect(quarters.size).toBe(4);
      others.forEach(({ x, z }) => expect(Math.hypot(x, z)).toBeGreaterThan(0.45));
    }
    expect(encircles("common-toad")).toBe(false);
  });
});

describe("the many small ones", () => {
  it("weave around in one swarm", () => {
    for (let index = 0; index < 34; index += 1) {
      const [here, soon] = [gnatAt(index, 40), gnatAt(index, 40.05)];
      expect(Math.hypot(here.x, here.y, here.z)).toBeLessThan(0.85);
      expect(Math.hypot(here.x - soon.x, here.y - soon.y, here.z - soon.z)).toBeLessThan(0.15);
    }
  });

  it("make every butterfly card a flock of two or three", () => {
    const sizes = Array.from({ length: 60 }, (_, index) => flockOf(index / 60));
    expect(new Set(sizes)).toEqual(new Set([2, 3]));
  });

  it("circle around the branch, clear of the trunk, the leaves and whoever sits there", () => {
    for (const seed of [0.02, 0.31, 0.64, 0.97]) {
      for (let time = 0; time < 40; time += 0.25) {
        const [here, soon] = [flutterAt(0, time, seed), flutterAt(0, time + 0.05, seed)];
        // The branch is 1.96 high, leaves begin at 2.85 and the trunk is one step behind.
        expect(Math.hypot(here.y, here.z)).toBeGreaterThan(0.24);
        expect(Math.abs(here.y)).toBeLessThan(0.65);
        expect(here.x).toBeGreaterThan(-0.05);
        expect(Math.abs(here.z)).toBeLessThan(0.7);
        expect(Math.hypot(here.x - soon.x, here.y - soon.y, here.z - soon.z)).toBeLessThan(0.08);
      }
    }
    expect(flutterAt(0, 5, 0.2)).not.toEqual(flutterAt(0, 5, 0.7));
  });

  it("run on their hill, not through it", () => {
    for (let index = 0; index < 16; index += 1) {
      for (let time = 0; time < 30; time += 0.5) {
        const { x, y, z } = antAt(index, time);
        expect(y).toBeGreaterThanOrEqual(hillHeight(Math.hypot(x, z)) - 0.001);
        expect(x).toBeGreaterThan(-0.55);
      }
    }
  });

  it("are visited by bats now and then", () => {
    const shares = Array.from({ length: 1200 }, (_, step) => huntAt(0.4, 8, step / 10).share);
    const there = shares.filter((share) => share === 1).length / shares.length;
    expect(there).toBeGreaterThan(0.03);
    expect(there).toBeLessThan(0.4);
    expect(shares[0]).toBe(0);
    shares.slice(1).forEach((share, index) => expect(Math.abs(share - shares[index])).toBeLessThan(0.1));
  });
});
