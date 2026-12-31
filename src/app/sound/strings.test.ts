import { describe, expect, it } from "vitest";

import { melody } from "./forest-sound";
import { chordFor, chords, deepOf } from "./strings";

const nameOf = (semitones: number) => ((semitones % 12) + 12) % 12;
const namesOf = (index: number) => [chords[index].bass, ...chords[index].voices, ...chords[index].high].map(nameOf);

describe("the strings of spring", () => {
  it("stay in D major, like everything else that rings", () => {
    chords.forEach((_, index) => namesOf(index).forEach((name) => expect([0, 2, 4, 5, 7, 9, 11]).toContain(name)));
  });

  it("reach from the double bass to the violins, and leave room for the melody in between", () => {
    chords.forEach((chord) => {
      const { bass, voices, high } = chord;
      expect(deepOf(chord)).toBeGreaterThanOrEqual(-24);
      expect(deepOf(chord)).toBeLessThanOrEqual(bass);
      expect(Math.min(...voices)).toBeGreaterThan(bass);
      expect(Math.max(...voices)).toBeLessThanOrEqual(7);
      expect(Math.min(...high)).toBeGreaterThanOrEqual(19);
    });
  });

  it("hardly move at the top, so nobody takes the violins for a melody", () => {
    chords.forEach(({ high }) => chords.forEach((other) => high.forEach((note, part) => expect(Math.abs(note - other.high[part])).toBeLessThanOrEqual(5))));
  });

  it("never rub against the melody from half a tone above", () => {
    for (const first of melody) {
      for (const second of melody) {
        chords.forEach((_, last) => [first, second].forEach((note) => expect(namesOf(chordFor([first, second], last))).not.toContain(nameOf(note + 1))));
      }
    }
  });

  it("hold a chord with a note of the melody in it, and another one every time", () => {
    for (const note of melody) {
      for (let last = -1; last < chords.length; last += 1) {
        const next = chordFor([note], last);
        expect(next).not.toBe(last);
        expect(namesOf(next)).toContain(nameOf(note));
      }
    }
  });

  it("choose the chord that shares the most with a phrase", () => {
    expect(chordFor([0, 4, 9], 2)).toBe(3);
    expect(chordFor([4, 7], 3)).toBe(4);
    expect(chordFor([7, 9], 0)).toBe(1);
  });

  it("keep the A in the middle and the D at the top where they are, and no F sharp in the bass", () => {
    chords.forEach(({ bass, voices, high }) => {
      expect(voices[voices.length - 1]).toBe(7);
      expect(high[0]).toBe(24);
      expect(nameOf(bass)).not.toBe(4);
    });
  });
});
