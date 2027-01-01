import { describe, expect, it } from "vitest";

import { ZONE } from "../../../../game/engine/environment";
import { CAVE } from "../../../../game/engine/forest-layout";
import { openSpots, placeOf } from "../../../../game/engine/forest-spots";
import { berthsFor } from "./archipelago";
import { landAround, onMapOf, outside, STREAM, WATER, type Flat } from "./meadow-land";
import { awayFromTrees, FAR, grassOn } from "./meadow-plants";
import { reliefOf } from "./meadow-relief";
import { fieldOf } from "./meadow-tones";
import { insideZone, ZONE_MIDDLE, ZONE_RADIUS, zoneOutline } from "./meadow-zone";
import { WIDEST } from "./outline";

function flatsFor(players: number): Flat[] {
  const land = berthsFor(Array.from({ length: players }, () => ZONE_RADIUS), 7, ZONE.home).map(({ x, z, rotation }) => ({ x, z, turn: rotation, radius: ZONE_RADIUS, outline: zoneOutline }));
  return [...land, { x: 0, z: 0, turn: 0, radius: 7, outline: () => WIDEST }];
}
const angles = Array.from({ length: 72 }, (_, step) => (step / 72) * Math.PI * 2);

describe("the land of a player in the meadow", () => {
  it("holds every spot for a tree, however many there are", () => {
    const taken: number[] = [];
    for (let trees = 0; trees < 40; trees += 1) {
      const spots = openSpots(taken, "meadow");
      spots.map(placeOf).forEach(([x, z]) => expect(insideZone(x, z)).toBeGreaterThan(0.5));
      taken.push(spots[trees % spots.length]);
    }
  });

  it("holds the cave and the circle in its middle", () => {
    expect(insideZone(CAVE.position[0], CAVE.position[2])).toBeGreaterThan(1);
    angles.forEach((angle) => expect(insideZone(ZONE_MIDDLE.x + Math.cos(angle) * ZONE_MIDDLE.radius, ZONE_MIDDLE.z + Math.sin(angle) * ZONE_MIDDLE.radius)).toBeGreaterThan(0));
  });

  it("is never wider than the widest island", () => {
    expect(Math.max(...angles.map(zoneOutline))).toBeLessThanOrEqual(WIDEST + 1e-6);
  });
});

describe("the hills", () => {
  it.each([1, 2, 3, 4, 5])("keep the land of %i players apart", (players) => {
    const flats = flatsFor(players);
    flats.slice(0, -1).forEach((flat, seat) => {
      angles.forEach((angle) => {
        const away = flat.radius * flat.outline(angle);
        const [onX, onZ] = [Math.cos(angle) * away, Math.sin(angle) * away];
        const [x, z] = [flat.x + onX * Math.cos(flat.turn) + onZ * Math.sin(flat.turn), flat.z - onX * Math.sin(flat.turn) + onZ * Math.cos(flat.turn)];
        expect(onMapOf(flat, x, z)[0]).toBeCloseTo(onX);
        flats.forEach((other, index) => index !== seat && expect(outside(other, x, z)).toBeGreaterThan(1));
      });
    });
  });

  it("lie just below the ground of a player and dip into the water between two", () => {
    const flats = flatsFor(5);
    const land = landAround(flats);
    expect(land(flats[0].x, flats[0].z)).toMatchObject({ owner: 0, stream: Infinity });
    expect(land(flats[0].x, flats[0].z).y).toBeLessThan(0);
    // All the way around the clearing there are five streams to cross.
    const around = Array.from({ length: 720 }, (_, step) => land(Math.cos((step / 720) * Math.PI * 2) * 40, Math.sin((step / 720) * Math.PI * 2) * 40).y < WATER);
    expect(around.filter((isWet, step) => isWet && !around[(step + 719) % 720])).toHaveLength(5);
  });
});

describe("the grass of the meadow", () => {
  const flats = flatsFor(3);
  const relief = reliefOf(landAround(flats), 160);
  const { wild, own } = grassOn(relief, flats, 3, flats.map(() => fieldOf()), 1);

  it("gives all players as much and leaves the water and the clearing free", () => {
    const counts = own.map(({ grass }) => grass.length);
    expect(Math.min(...counts) / Math.max(...counts)).toBeGreaterThan(0.9);
    wild.forEach(({ x, z }) => {
      expect(relief.at(x, z).stream).toBeGreaterThan(STREAM);
      expect(Math.hypot(x, z)).toBeGreaterThan(6);
    });
  });

  it("knows how far the nearest tree is", () => {
    const at = { mapX: 3, mapZ: 4, ragged: 0 };
    expect(awayFromTrees(at, [])).toBe(FAR);
    expect(awayFromTrees(at, [[30, 0], [0, 0]])).toBe(5);
    expect(awayFromTrees({ ...at, ragged: -9 }, [[0, 0]])).toBe(0);
  });
});

describe("the clearing in the meadow", () => {
  const flats = flatsFor(2);
  const relief = reliefOf(landAround(flats), 420);
  const tones = [fieldOf(), fieldOf(), fieldOf()];

  it("has less and less grass towards the cards, which lie in the open", () => {
    const { wild } = grassOn(relief, flats, 2, tones, 0.27);
    const between = (from: number, to: number) => wild.filter(({ x, z }) => Math.hypot(x, z) >= from && Math.hypot(x, z) < to);
    const thick = ([from, to]: number[]) => between(from, to).length / (to ** 2 - from ** 2);
    const rings = [[9, 9.9], [8, 9], [7, 8], [6, 7]].map(thick);
    rings.slice(1).forEach((ring, index) => expect(ring).toBeLessThan(rings[index]));
    expect(rings[3]).toBeGreaterThan(0);
    expect(between(0, 5.9)).toHaveLength(0);
  });

  it("lies on the hills, which make room for holes only below the land of the players", () => {
    const position = relief.geometry(tones).getAttribute("position");
    const heights = (x: number, z: number) => Array.from({ length: position.count }, (_, corner) => corner).filter((corner) => Math.hypot(position.getX(corner) - x, position.getZ(corner) - z) < 1).map((corner) => position.getY(corner));
    expect(Math.min(...heights(0, 0))).toBeGreaterThan(-0.1);
    expect(Math.max(...heights(flats[0].x, flats[0].z))).toBeLessThan(-1.5);
  });
});
