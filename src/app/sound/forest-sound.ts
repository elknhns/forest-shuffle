import type { SpeciesId } from "../../game/engine/cards";
import { createChorus, type Singer } from "./chorus";
import { breath, inD, noiseOf, pluck, tone, type Curve, type Stage } from "./instruments";
import type { SoundSettings } from "./settings";
import { createStrings } from "./strings";
import { voices } from "./voices";

/** Where something is heard: from -1 at the left to 1 at the right, and from 0 far away to 1 close by. */
export type Bearing = { pan: number; near: number; /** It is on its wings, or has not arrived yet. */ flies?: boolean };
/** An animal starts to call in so many seconds, and needs so many for it. */
export type OnCall = (id: string, startsIn: number, lasts: number) => void;
export type Cue = "leaves" | "card" | "winter" | "turn" | "gust" | "freeze" | "hurry" | "tick" | "last" | "over";
export type ForestSound = {
  settings(next: SoundSettings): void;
  /** Whoever lives in the forest that the player looks at. */
  gather(singers: Singer[]): void;
  /** How many winter cards were turned over. */
  season(winter: number): void;
  /** The points are counted and everything blooms: strings accompany the music, and it is as mild as before the winter, until it is called with false. */
  spring(on: boolean): void;
  /** Something happens in the game, `delay` seconds from now. */
  cue(cue: Cue, delay?: number): void;
  /** Everybody holds their breath, until it is called with false. `isRelief`: it was nothing, and the music comes back with a sigh. */
  suspense(on: boolean, isRelief?: boolean): void;
  /** An animal has just arrived and lets everybody know. Others may answer. */
  greet(id: string, species: SpeciesId, delay?: number): void;
  /** Browsers only let a page be heard after the player has touched it. Calling it again does no harm. */
  start(): void;
  /** Nobody listens to a hidden tab. */
  rest(isHidden: boolean): void;
  dispose(): void;
};

const TICK_MS = 250;
/** Everything is planned so many seconds ahead, because the clock of a busy page is not exact. */
const AHEAD = 0.6;
const FULL = 0.9;
/** How loud each part of the forest is, and how much of it is left while everybody holds their breath. */
const LEVELS = { animals: 1, game: 0.8, music: 0.55, wind: 1 };
const HUSHED = 0.16;
/** No card keeps anybody waiting for longer than this, in seconds. */
const LONGEST_BREATH = 7;

/** Slow notes in any order: D, F sharp, A and B, and the same again higher up. */
export const melody = [0, 4, 7, 9, 12, 16, 19];
/** "Your turn" goes up from A to D. */
const call = [19, 24].map(inD);
/** Winter itself: D, A, F sharp and A, and with the second card the same an octave higher. */
const ice = [36, 31, 40, 43].map(inD);
/** Crystals on the glass, higher and higher: A, D, F sharp and D. */
const crystals = [31, 36, 40, 43, 48].map(inD);
/** Every winter card lifts the music and the call by an octave. The third one ends the game. */
const HIGHEST = 2;
export const octaveOf = (winter: number) => 2 ** Math.min(HIGHEST, winter);
/** The first winter card sounds as it is written. */
export const iceOctaveOf = (winter: number) => octaveOf(winter) / octaveOf(Math.min(1, winter));
/** High notes sound louder and sharper than low ones. */
const softer = (octave: number) => octave ** -0.35;

/** What the page uses while it is drawn, and what a test uses that has no loudspeaker. */
export type Mixer = { context: BaseAudioContext; animals: GainNode; game: GainNode; music: GainNode; wind: GainNode; out: GainNode };

/** The hall of the forest: all sounds go through it, softly echoing, and a limiter keeps the sum gentle. */
export function createMixer(context: BaseAudioContext): Mixer {
  const out = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.3;
  out.connect(limiter).connect(context.destination);

  const hall = context.createConvolver();
  const length = Math.floor(context.sampleRate * 2.6);
  const echo = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side += 1) {
    const samples = echo.getChannelData(side);
    let soft = 0;
    for (let index = 0; index < length; index += 1) {
      // Trees swallow what is high, more so the longer it takes to come back.
      const share = index / length;
      soft += (Math.random() * 2 - 1 - soft) * (0.55 - share * 0.4);
      samples[index] = soft * (1 - share) ** 3.2;
    }
  }
  hall.buffer = echo;
  hall.connect(out);

  const bus = (level: number, wet: number) => {
    const [gain, send] = [context.createGain(), context.createGain()];
    gain.gain.value = level;
    send.gain.value = wet;
    gain.connect(out);
    gain.connect(send).connect(hall);
    return gain;
  };
  return { context, out, animals: bus(LEVELS.animals, 0.42), game: bus(LEVELS.game, 0.2), music: bus(LEVELS.music, 0.7), wind: bus(LEVELS.wind, 0) };
}

/** One call, at its place in the forest. */
export function sing({ context, animals }: Mixer, species: SpeciesId, at: number, { pan, near }: Bearing, random: () => number = Math.random) {
  const voice = voices[species];
  if (!voice) {
    return;
  }
  const [place, air, side] = [context.createGain(), context.createBiquadFilter(), context.createStereoPanner()];
  place.gain.value = (voice.loud ?? 1) * (0.3 + near * 0.7) * (0.75 + random() * 0.25);
  // From afar only the lower part of a voice arrives.
  air.frequency.value = 2600 + near * 9000;
  side.pan.value = Math.max(-1, Math.min(1, pan)) * 0.75;
  place.connect(air).connect(side).connect(animals);
  voice.call({ context, out: place, at, random });
  const end = context.createConstantSource();
  end.offset.value = 0;
  end.connect(place);
  end.start(at);
  end.stop(at + voice.lasts + 3);
  end.onended = () => [end, place, air, side].forEach((node) => node.disconnect());
}

/** A short knock on a hollow piece of wood. */
function knock(stage: Stage, pitch: number, loud: number) {
  tone(stage, { pitch: [[0, pitch], [0.05, pitch * 0.86]], level: [[0, 0], [0.002, loud], [0.09, 0]] });
  tone(stage, { pitch: [[0, pitch * 2.7], [0.02, pitch * 2.4]], level: [[0, 0], [0.001, loud * 0.4], [0.03, 0]] });
}

/** `octave` is how many times higher than it is written something rings. */
export function ring({ context, game }: Mixer, cue: Cue, at: number, octave = 1, random: () => number = Math.random) {
  const stage: Stage = { context, out: game, at, random };
  switch (cue) {
    case "leaves":
      // A burst, and then leaves that come down one by one.
      breath(stage, { band: [[0, 1800], [0.25, 4200], [1.4, 2600]], narrow: 0.7, level: [[0, 0], [0.1, 0.16], [0.4, 0.09], [1.4, 0]] });
      tone(stage, { pitch: [[0, 85], [0.22, 62]], level: [[0, 0], [0.02, 0.2], [0.24, 0]] });
      for (let index = 0; index < 16; index += 1) {
        const loud = 0.05 * (1 - index / 20);
        breath({ ...stage, at: at + 0.4 + index * 0.16 * (0.6 + random() * 0.8) }, { band: [[0, 3000 + random() * 2500], [0.07, 2400]], narrow: 1.4, level: [[0, 0], [0.01, loud], [0.07, 0]] });
      }
      return;
    case "card":
      breath(stage, { band: [[0, 1500], [0.09, 3600], [0.18, 2200]], narrow: 0.9, level: [[0, 0], [0.05, 0.09], [0.18, 0]] });
      tone({ ...stage, at: at + 0.12 }, { pitch: [[0, 240], [0.05, 180]], level: [[0, 0], [0.004, 0.06], [0.06, 0]] });
      return;
    case "winter":
      breath(stage, { band: ([[0, 380], [1.6, 900], [3.2, 620], [5, 340]] as Curve).map(([when, pitch]): [number, number] => [when, pitch * octave ** 0.6]), narrow: 2.6, level: [[0, 0], [1.5, 0.3], [3, 0.2], [5, 0]] });
      ice.forEach((pitch, index) => pluck({ ...stage, at: at + 0.35 + index * 0.42 }, pitch * octave, 0.045 * softer(octave), 3.4));
      return;
    case "gust":
      // One long breath of wind over the ground, with a second push, and everything that is dry flutters along.
      breath(stage, { band: [[0, 260], [0.9, 900], [1.4, 640], [2, 1050], [3.3, 300]], narrow: 0.9, level: [[0, 0], [0.8, 0.34], [1.35, 0.2], [1.9, 0.3], [3.3, 0]] });
      breath(stage, { band: [[0, 1700], [1, 4200], [1.5, 3000], [2.1, 4600], [3.1, 2000]], narrow: 0.6, level: [[0, 0], [0.9, 0.06], [1.4, 0.03], [2, 0.055], [3.1, 0]] });
      for (let index = 0; index < 14; index += 1) {
        const loud = 0.045 * (0.5 + random() * 0.5);
        breath({ ...stage, at: at + 0.45 + index * 0.13 * (0.7 + random() * 0.6) }, { band: [[0, 1500 + random() * 1200], [0.06, 2900], [0.13, 1700]], narrow: 1.3, level: [[0, 0], [0.03, loud], [0.13, 0]] });
      }
      return;
    case "freeze":
      // Ice creeps over the glass: many tiny cracks, first close together and then fewer, and a few crystals that ring.
      breath(stage, { band: [[0, 5200], [1.2, 7600], [2.6, 6400]], narrow: 0.8, level: [[0, 0], [0.7, 0.04], [2.6, 0]] });
      for (let index = 0; index < 46; index += 1) {
        const when = (index / 46) ** 1.5 * 2.5 + random() * 0.05;
        const loud = (0.09 + random() ** 3 * 0.2) * (1 - (index / 46) * 0.6);
        breath({ ...stage, at: at + when }, { band: [[0, 3200 + random() * 5200], [0.03, 2600 + random() * 1500]], narrow: 5, level: [[0, 0], [0.002, loud], [0.012 + random() * 0.025, 0]] });
      }
      crystals.forEach((pitch, index) => pluck({ ...stage, at: at + 0.25 + index * 0.38 + random() * 0.08 }, pitch, 0.034, 2.2));
      return;
    case "hurry":
      // Three knocks on wood, and the call of one's own turn from above: it is meant for you.
      [0, 0.14, 0.28].forEach((later) => knock({ ...stage, at: at + later }, 620, 0.2));
      [call[1], call[0]].forEach((pitch, index) => pluck({ ...stage, at: at + 0.5 + index * 0.2 }, pitch * octave, 0.12 * softer(octave)));
      return;
    case "tick":
      knock(stage, 620, 0.2);
      return;
    case "last":
      knock(stage, 930, 0.3);
      pluck(stage, call[1] * octave, 0.09 * softer(octave), 0.7);
      return;
    case "over":
      [inD(12), inD(7), inD(0)].forEach((pitch, index) => pluck({ ...stage, at: at + index * 0.13 }, pitch, 0.14, 2.4));
      return;
    case "turn":
      call.forEach((pitch, index) => pluck({ ...stage, at: at + index * 0.2 }, pitch * octave, 0.13 * softer(octave)));
  }
}

/**
 * While a card may be the last winter: a low D that never quite rests, a heart that beats faster, and a thin C sharp that wants to go up to D.
 * It swells while the card trembles and goes on until `end`, where a relief lets the C sharp arrive.
 */
export function holdBreath({ context, game, ...mixer }: Mixer, at: number, random: () => number = Math.random) {
  const hush = (share: number, from: number, pace: number) => (["animals", "music", "wind"] as const).forEach((part) => mixer[part].gain.setTargetAtTime(LEVELS[part] * share, from, pace));
  hush(HUSHED, at, 0.2);
  const gate = context.createGain();
  gate.connect(game);
  const stage: Stage = { context, out: gate, at, random };
  const swell = (loud: number): Curve => [[0, 0], [0.5, loud * 0.5], [1.5, loud], [LONGEST_BREATH, loud]];
  const held = (pitch: number): Curve => [[0, pitch], [LONGEST_BREATH, pitch]];
  // Two tones that are not quite the same swell and sink against each other. The buzz lets a small loudspeaker have a part of it.
  tone(stage, { pitch: held(inD(-12)), level: swell(0.11), type: "triangle", dull: 520 });
  tone(stage, { pitch: held(inD(-12) * 1.012), level: swell(0.08), type: "sawtooth", dull: 340 });
  tone(stage, { pitch: held(inD(-5)), level: swell(0.04), type: "triangle", dull: 620 });
  tone(stage, { pitch: held(inD(23)), level: [[0, 0], [0.4, 0], [1.5, 0.017], [LONGEST_BREATH, 0.017]], waver: [6.2, 0.007] });
  breath(stage, { band: [[0, 320], [1.5, 1100], [LONGEST_BREATH, 1100]], narrow: 1.8, level: swell(0.05) });
  let beat = 0.08;
  for (let index = 0; beat < LONGEST_BREATH - 1; index += 1) {
    for (const [later, loud] of [[0, 0.15], [0.15, 0.085]]) {
      tone({ ...stage, at: at + beat + later }, { pitch: [[0, 118], [0.07, 62], [0.2, 48]], level: [[0, 0], [0.012, loud], [0.2, 0]] });
    }
    beat += Math.max(0.42, 0.68 - index * 0.09);
  }
  return {
    end(from: number, isRelief: boolean) {
      hush(1, from, isRelief ? 0.35 : 0.6);
      gate.gain.setTargetAtTime(0, from, isRelief ? 0.09 : 0.3);
      if (isRelief) {
        [12, 24].map(inD).forEach((pitch, index) => pluck({ context, out: game, at: from + index * 0.11, random }, pitch, 0.06, 3));
      }
      const silence = context.createConstantSource();
      silence.offset.value = 0;
      silence.connect(gate);
      silence.start(from);
      silence.stop(from + 2);
      silence.onended = () => [silence, gate].forEach((node) => node.disconnect());
    }
  };
}

/** Wind in the leaves, and in winter around bare trunks. */
export function createWind({ context, wind }: Mixer) {
  const layer = (type: BiquadFilterType, frequency: number, narrow: number) => {
    const [source, filter, gain] = [context.createBufferSource(), context.createBiquadFilter(), context.createGain()];
    source.buffer = noiseOf(context);
    source.loop = true;
    // The layers never line up, so nobody hears the noise begin again.
    source.playbackRate.value = 0.8 + Math.random() * 0.15;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = narrow;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(wind);
    source.start(0, Math.random() * 2);
    return { gain: gain.gain, pitch: filter.frequency };
  };
  const [air, leaves, howl] = [layer("lowpass", 260, 0.3), layer("bandpass", 3300, 0.5), layer("bandpass", 520, 5)];
  let next = 0;
  return {
    /** A gust swells and calms down within a few seconds. */
    blow(until: number, winter: number) {
      while (next < until) {
        const at = Math.max(next, context.currentTime);
        const length = 3 + Math.random() * 4;
        const force = 0.35 + Math.random() * 0.65;
        const cold = Math.min(1, winter / 2);
        air.gain.setTargetAtTime(0.05 + 0.07 * force, at, length / 3);
        leaves.gain.setTargetAtTime((0.004 + 0.016 * force ** 2) * (1 - cold * 0.8), at, length / 3.5);
        leaves.pitch.setTargetAtTime(2500 + 1700 * force, at, length / 3);
        howl.gain.setTargetAtTime(cold * 0.075 * force ** 2, at, length / 3);
        howl.pitch.setTargetAtTime(380 + 330 * force, at, length / 2.5);
        next = at + length;
      }
    }
  };
}

/** `hear` tells where an animal is at the moment, seen from the player; `onHeard` whether the browser lets anything be heard; `onCall` who is about to call. */
export function createForestSound(first: SoundSettings, hear: (id: string) => Bearing, onHeard: (isHeard: boolean) => void = () => undefined, onCall: OnCall = () => undefined): ForestSound {
  let settings = first;
  let mixer: (Mixer & { context: AudioContext }) | null = null;
  let wind: ReturnType<typeof createWind> | null = null;
  let singers: Singer[] = [];
  let winter = 0;
  let isSpring = false;
  let strings: ReturnType<typeof createStrings> | null = null;
  let hidden = false;
  let nextNote = 0;
  let held: ReturnType<typeof holdBreath> | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  const chorus = createChorus();

  /** How many winter cards can still be felt. */
  const cold = () => (isSpring ? 0 : winter);

  function rejoice() {
    if (mixer && isSpring && settings.music) {
      if (!strings) {
        strings = createStrings(mixer.context, mixer.music);
        // Both begin at once, and do not wait for the melody to have rested.
        nextNote = Math.min(nextNote, mixer.context.currentTime + 0.2);
      }
    } else {
      strings?.end();
      strings = null;
    }
  }

  function tick() {
    if (!mixer || mixer.context.state !== "running") {
      return;
    }
    const until = mixer.context.currentTime + AHEAD;
    wind?.blow(until, cold());
    for (const { singer, at } of chorus.advance(until)) {
      const bearing = hear(singer.id);
      if (bearing.flies && voices[singer.species]!.seated) {
        continue;
      }
      const from = Math.max(at, mixer.context.currentTime + 0.02);
      sing(mixer, singer.species, from, bearing);
      onCall(singer.id, from - mixer.context.currentTime, voices[singer.species]!.lasts);
    }
    if (settings.music && nextNote < until) {
      play(mixer);
    }
  }

  /** One to three notes, and then a long rest. In spring the strings hold a chord below them until the next ones. */
  function play({ context, music }: Mixer) {
    const octave = octaveOf(cold());
    let step = Math.floor(Math.random() * melody.length);
    const from = Math.max(nextNote, context.currentTime + 0.05);
    let at = from;
    const notes: number[] = [];
    const count = 1 + Math.floor(Math.random() * 3);
    while (notes.length < count) {
      notes.push(melody[step]);
      pluck({ context, out: music, at, random: Math.random }, inD(melody[step]) * octave, (0.075 + Math.random() * 0.035) * softer(octave), 4.5);
      step = Math.max(0, Math.min(melody.length - 1, step + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2))));
      at += 0.55 + Math.random() * 0.75;
    }
    nextNote = at + (4 + Math.random() * 6) * (cold() > 0 ? 1.4 : 1);
    strings?.accompany(notes, from, nextNote);
  }

  /** Falls silent softly, and lets the device rest while nothing is to be heard. */
  function listen() {
    if (!mixer) {
      return;
    }
    const { context, out } = mixer;
    const isHeard = settings.on && settings.volume > 0 && !hidden;
    // Ears hear the lower half of a slider as almost nothing, so it is bent.
    out.gain.setTargetAtTime(isHeard ? settings.volume ** 1.6 * FULL * 2 : 0, context.currentTime, 0.12);
    clearInterval(timer);
    if (isHeard) {
      void context.resume().catch(() => undefined);
      timer = setInterval(tick, TICK_MS);
    } else {
      const { context: quiet } = mixer;
      setTimeout(() => {
        if (!(settings.on && settings.volume > 0 && !hidden) && quiet.state === "running") {
          void quiet.suspend().catch(() => undefined);
        }
      }, 600);
    }
  }

  return {
    settings(next) {
      settings = next;
      rejoice();
      listen();
    },
    gather(next) {
      singers = next;
      if (mixer) {
        chorus.gather(singers, mixer.context.currentTime);
      }
    },
    season(next) {
      if (mixer && next > winter) {
        // The music does not wait long to tell that it is higher now.
        nextNote = Math.min(nextNote, mixer.context.currentTime + 4);
      }
      winter = next;
      chorus.quieten(1 + cold() * 0.7);
    },
    spring(on) {
      isSpring = on;
      chorus.quieten(1 + cold() * 0.7);
      rejoice();
    },
    cue(cue, delay = 0) {
      if (mixer?.context.state === "running") {
        ring(mixer, cue, mixer.context.currentTime + 0.02 + delay, cue === "winter" ? iceOctaveOf(winter) : octaveOf(winter));
      }
    },
    suspense(on, isRelief = false) {
      if (mixer && held) {
        held.end(mixer.context.currentTime + 0.02, isRelief);
        held = null;
      }
      if (on && mixer?.context.state === "running") {
        held = holdBreath(mixer, mixer.context.currentTime + 0.02);
      }
    },
    greet(id, species, delay = 0) {
      if (mixer?.context.state === "running" && voices[species]) {
        const at = mixer.context.currentTime + 0.02 + delay;
        sing(mixer, species, at, { ...hear(id), near: 1 });
        onCall(id, at - mixer.context.currentTime, voices[species]!.lasts);
        chorus.heard(id, at);
      }
    },
    start() {
      if (mixer) {
        if (mixer.context.state !== "running") {
          listen();
        }
        return;
      }
      if (!settings.on || typeof AudioContext === "undefined") {
        return;
      }
      const context = new AudioContext({ latencyHint: "playback" });
      context.onstatechange = () => onHeard(context.state === "running");
      mixer = { ...createMixer(context), context };
      mixer.out.gain.value = 0;
      wind = createWind(mixer);
      nextNote = 2.5;
      rejoice();
      chorus.gather(singers, context.currentTime);
      listen();
    },
    rest(isHidden) {
      hidden = isHidden;
      listen();
    },
    dispose() {
      clearInterval(timer);
      if (mixer) {
        mixer.context.onstatechange = null;
        onHeard(false);
      }
      void mixer?.context.close().catch(() => undefined);
      [mixer, held, strings] = [null, null, null];
    }
  };
}
