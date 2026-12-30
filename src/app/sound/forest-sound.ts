import type { SpeciesId } from "../../game/engine/cards";
import { createChorus, type Singer } from "./chorus";
import { breath, noiseOf, pluck, tone, type Stage } from "./instruments";
import type { SoundSettings } from "./settings";
import { voices } from "./voices";

/** Where something is heard: from -1 at the left to 1 at the right, and from 0 far away to 1 close by. */
export type Bearing = { pan: number; near: number };
export type Cue = "leaves" | "card" | "winter" | "turn";
export type ForestSound = {
  settings(next: SoundSettings): void;
  /** Whoever lives in the forest that the player looks at. */
  gather(singers: Singer[]): void;
  /** How many winter cards were turned over. */
  season(winter: number): void;
  /** Something happens in the game, `delay` seconds from now. */
  cue(cue: Cue, delay?: number): void;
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

/** Everything with a pitch belongs to D major, so the music and what rings in the game always go together. */
const D3 = 146.83;
const inD = (semitones: number) => D3 * 2 ** (semitones / 12);
/** Slow notes in any order: D, F sharp, A and B, and the same again higher up. */
const melody = [0, 4, 7, 9, 12, 16, 19].map(inD);
/** "Your turn" goes up from A to D. */
const call = [19, 24].map(inD);
/** Winter itself, always at the same height: D, A, F sharp and A. */
const ice = [36, 31, 40, 43].map(inD);
/** Every winter card lifts the music and the call by an octave. The third one ends the game. */
const HIGHEST = 2;
export const octaveOf = (winter: number) => 2 ** Math.min(HIGHEST, winter);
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
  return { context, out, animals: bus(1, 0.42), game: bus(0.8, 0.2), music: bus(0.55, 0.7), wind: bus(1, 0) };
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

/** `octave` is how many times higher than in autumn the call rings. */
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
      breath(stage, { band: [[0, 380], [1.6, 900], [3.2, 620], [5, 340]], narrow: 2.6, level: [[0, 0], [1.5, 0.3], [3, 0.2], [5, 0]] });
      ice.forEach((pitch, index) => pluck({ ...stage, at: at + 0.35 + index * 0.42 }, pitch, 0.045, 3.4));
      return;
    case "turn":
      call.forEach((pitch, index) => pluck({ ...stage, at: at + index * 0.2 }, pitch * octave, 0.13 * softer(octave)));
  }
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

/** `hear` tells where an animal is at the moment, seen from the player; `onHeard` whether the browser lets anything be heard. */
export function createForestSound(first: SoundSettings, hear: (id: string) => Bearing, onHeard: (isHeard: boolean) => void = () => undefined): ForestSound {
  let settings = first;
  let mixer: (Mixer & { context: AudioContext }) | null = null;
  let wind: ReturnType<typeof createWind> | null = null;
  let singers: Singer[] = [];
  let winter = 0;
  let hidden = false;
  let nextNote = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const chorus = createChorus();

  function tick() {
    if (!mixer || mixer.context.state !== "running") {
      return;
    }
    const until = mixer.context.currentTime + AHEAD;
    wind?.blow(until, winter);
    for (const { singer, at } of chorus.advance(until)) {
      sing(mixer, singer.species, Math.max(at, mixer.context.currentTime + 0.02), hear(singer.id));
    }
    if (settings.music && nextNote < until) {
      play(mixer);
    }
  }

  /** One to three notes, and then a long rest. */
  function play({ context, music }: Mixer) {
    const octave = octaveOf(winter);
    let step = Math.floor(Math.random() * melody.length);
    let at = Math.max(nextNote, context.currentTime + 0.05);
    const notes = 1 + Math.floor(Math.random() * 3);
    for (let note = 0; note < notes; note += 1) {
      pluck({ context, out: music, at, random: Math.random }, melody[step] * octave, (0.075 + Math.random() * 0.035) * softer(octave), 4.5);
      step = Math.max(0, Math.min(melody.length - 1, step + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2))));
      at += 0.55 + Math.random() * 0.75;
    }
    nextNote = at + (4 + Math.random() * 6) * (winter > 0 ? 1.4 : 1);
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
      listen();
    },
    gather(next) {
      singers = next;
      if (mixer) {
        chorus.gather(singers, mixer.context.currentTime);
      }
    },
    season(next) {
      winter = next;
      chorus.quieten(1 + winter * 0.7);
    },
    cue(cue, delay = 0) {
      if (mixer?.context.state === "running") {
        ring(mixer, cue, mixer.context.currentTime + 0.02 + delay, octaveOf(winter));
      }
    },
    greet(id, species, delay = 0) {
      if (mixer?.context.state === "running" && voices[species]) {
        const at = mixer.context.currentTime + 0.02 + delay;
        sing(mixer, species, at, { ...hear(id), near: 1 });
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
      mixer = null;
    }
  };
}
