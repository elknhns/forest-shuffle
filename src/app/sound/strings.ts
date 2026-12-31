import { inD, pad } from "./instruments";

/** Half tones above the low D: one low string, the others close together above it, and two violins far above that hardly move. */
export type Chord = { bass: number; voices: number[]; high: [number, number] };

/** Chords that go with every note of the melody and leave room for it in the middle. The A on top of the voices and the D of the first violin never move, so even the minor ones stay bright. */
export const chords: Chord[] = [
  // D
  { bass: -12, voices: [-5, 0, 4, 7], high: [24, 28] },
  // G with a ninth
  { bass: -7, voices: [-3, 0, 5, 7], high: [24, 29] },
  // A with a fourth
  { bass: -17, voices: [-5, 0, 2, 7], high: [24, 26] },
  // B minor seven
  { bass: -15, voices: [-3, 0, 4, 7], high: [24, 28] },
  // D over A
  { bass: -17, voices: [-5, 0, 4, 7], high: [24, 28] },
  // E minor seven with a fourth
  { bass: -10, voices: [-3, 0, 5, 7], high: [24, 29] }
];

const nameOf = (semitones: number) => ((semitones % 12) + 12) % 12;

/** The chord that shares the most notes with what the melody plays, but never the same one twice in a row. If several do, it is the one that comes first after the last. */
export function chordFor(notes: number[], last: number): number {
  const shared = (index: number) => {
    const names = [chords[index].bass, ...chords[index].voices].map(nameOf);
    // Half a tone above a note of the melody would rub against it.
    return notes.reduce((sum, note) => sum + Number(names.includes(nameOf(note))) - 2 * Number(names.includes(nameOf(note + 1))), 0);
  };
  const others = chords.slice(1).map((_, step) => (last + 1 + step + chords.length) % chords.length);
  return others.reduce((best, index) => (shared(index) > shared(best) ? index : best));
}

/** The double bass plays an octave below the low string, but nothing lower than this D: no loudspeaker would let it be heard. */
const LOWEST = -24;
export const deepOf = ({ bass }: Chord) => (bass - 12 < LOWEST ? bass : bass - 12);

/** The strings of spring, as warm as the first sun. They have no tune of their own: they hold a soft chord under every phrase of the melody, and fade away with `end`. */
export function createStrings(context: BaseAudioContext, out: AudioNode, random: () => number = Math.random) {
  const gate = context.createGain();
  gate.connect(out);
  let last = -1;

  return {
    /** The melody plays these notes from `at`, and rests until `until`. */
    accompany(notes: number[], at: number, until: number) {
      last = chordFor(notes, last);
      const chord = chords[last];
      const hold = (semitones: number, loud: number, warm: number, pan: number, swell = 1.6) => pad({ context, out: gate, at, random }, inD(semitones), { loud, swell, seconds: until - at, warm, pan });
      hold(deepOf(chord), 0.022, 260, 0);
      hold(chord.bass, 0.022, 340, 0.1);
      chord.voices.forEach((voice, index) => hold(voice, 0.023, 560, (index / (chord.voices.length - 1)) * 1.2 - 0.6));
      // The highest come in more slowly, like light through the leaves.
      chord.high.forEach((voice, index) => hold(voice, 0.009, 900, index - 0.5, 2.4));
    },
    end() {
      const at = context.currentTime;
      gate.gain.setTargetAtTime(0, at, 0.5);
      const silence = context.createConstantSource();
      silence.offset.value = 0;
      silence.connect(gate);
      silence.start(at);
      silence.stop(at + 4);
      silence.onended = () => [silence, gate].forEach((node) => node.disconnect());
    }
  };
}
