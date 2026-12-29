import { describe, expect, it } from "vitest";

import type { SpeciesId } from "../../../../game/engine/cards";
import { createChorus, type Singer } from "./chorus";
import { voices } from "./voices";

/** The same numbers every time. */
function dice(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
const flock = (species: SpeciesId, count: number): Singer[] => Array.from({ length: count }, (_, index) => ({ id: `${species}-${index}`, species }));
const MINUTES = 30;
function listen(singers: Singer[], hush = 1) {
  const chorus = createChorus(dice());
  chorus.quieten(hush);
  chorus.gather(singers, 0);
  // In small steps, like the clock of the page.
  return Array.from({ length: MINUTES * 60 * 4 }, (_, step) => chorus.advance((step + 1) / 4)).flat();
}
const perMinute = (singers: Singer[], hush?: number) => listen(singers, hush).length / MINUTES;

describe("the voices of the forest", () => {
  it("are sparse when a bird is alone", () => {
    const calls = listen(flock("chaffinch", 1));
    expect(calls.length / MINUTES).toBeLessThan(6);
    expect(calls.length / MINUTES).toBeGreaterThan(2);
    calls.slice(1).forEach(({ at }, index) => expect(at - calls[index].at).toBeGreaterThan(10));
  });

  it("answer each other when there are many", () => {
    const calls = listen(flock("chaffinch", 6));
    expect(calls.length / MINUTES).toBeGreaterThan(perMinute(flock("chaffinch", 1)) * 4);
    const answered = calls.filter(({ at, singer }) => calls.some((other) => other.singer.id !== singer.id && other.at > at && other.at - at < 3.2));
    expect(answered.length / calls.length).toBeGreaterThan(0.5);
    // And yet they fall silent now and then.
    expect(calls.slice(1).some(({ at }, index) => at - calls[index].at > 4)).toBe(true);
  });

  it("do the same for wolves and frogs, but not between a wolf and a frog", () => {
    for (const species of ["wolf", "tree-frog", "wild-boar"] as const) {
      expect(perMinute(flock(species, 4))).toBeGreaterThan(perMinute(flock(species, 1)) * 3);
    }
    const mixed = perMinute([...flock("wolf", 1), ...flock("tree-frog", 1)]);
    expect(mixed).toBeLessThan((perMinute(flock("wolf", 1)) + perMinute(flock("tree-frog", 1))) * 1.3);
  });

  it("never become a din, however full the forest is", () => {
    const everybody = (Object.keys(voices) as SpeciesId[]).flatMap((species) => flock(species, 4));
    const calls = listen(everybody);
    calls.forEach(({ at }) => expect(calls.filter((other) => other.at > at - 8 && other.at <= at).length).toBeLessThanOrEqual(5));
    calls.slice(1).forEach(({ at }, index) => expect(at - calls[index].at).toBeGreaterThan(0.2));
    // Everybody gets a turn.
    expect(new Set(calls.map(({ singer }) => singer.species)).size).toBe(Object.keys(voices).length);
  });

  it("grow quieter in winter", () => {
    expect(perMinute(flock("bullfinch", 5), 2.5)).toBeLessThan(perMinute(flock("bullfinch", 5)) * 0.65);
  });

  it("leave out whoever has no voice, and keep the turn of those that stay", () => {
    expect(listen([...flock("european-hare", 5), ...flock("peacock-butterfly", 3)])).toHaveLength(0);
    const chorus = createChorus(dice());
    const alone = createChorus(dice());
    chorus.gather(flock("tawny-owl", 1), 0);
    alone.gather(flock("tawny-owl", 1), 0);
    chorus.gather(flock("tawny-owl", 1), 5);
    expect(chorus.advance(60)).toEqual(alone.advance(60));
  });
});
