/** Where a sound is played: `at` is its beginning on the clock of the context. */
export type Stage = { context: BaseAudioContext; out: AudioNode; at: number; random: () => number };
/** Values over time, in seconds from the beginning of the sound. */
export type Curve = Array<[seconds: number, value: number]>;

const endOf = (curve: Curve) => curve[curve.length - 1][0];

function follow(param: AudioParam, curve: Curve, at: number, kind: "pitch" | "level") {
  param.setValueAtTime(curve[0][1], at + curve[0][0]);
  curve.slice(1).forEach(([seconds, value]) => (kind === "pitch" ? param.exponentialRampToValueAtTime(value, at + seconds) : param.linearRampToValueAtTime(value, at + seconds)));
}

function fader({ context, out, at }: Stage, level: Curve): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, context.currentTime);
  follow(gain.gain, level, at, "level");
  gain.connect(out);
  return gain;
}

/** Lets go of everything when the sound is over. */
function play(source: OscillatorNode | AudioBufferSourceNode, { at }: Stage, until: number, nodes: AudioNode[]) {
  source.stop(at + until + 0.05);
  source.onended = () => [source, ...nodes].forEach((node) => node.disconnect());
}

type Tone = { pitch: Curve; level: Curve; type?: OscillatorType; /** How often and how far the pitch wavers. */ waver?: [rate: number, share: number]; /** Cuts off what is higher. */ dull?: number };

/** A pure or a buzzing tone that glides from pitch to pitch. */
export function tone(stage: Stage, { pitch, level, type = "sine", waver, dull }: Tone) {
  const { context, at } = stage;
  const gain = fader(stage, level);
  const oscillator = context.createOscillator();
  oscillator.type = type;
  follow(oscillator.frequency, pitch, at, "pitch");
  const nodes: AudioNode[] = [gain];
  if (dull) {
    const filter = context.createBiquadFilter();
    filter.frequency.value = dull;
    filter.connect(gain);
    oscillator.connect(filter);
    nodes.push(filter);
  } else {
    oscillator.connect(gain);
  }
  const until = endOf(level);
  if (waver) {
    const lfo = context.createOscillator();
    const depth = context.createGain();
    lfo.frequency.value = waver[0];
    depth.gain.value = pitch[0][1] * waver[1];
    lfo.connect(depth).connect(oscillator.frequency);
    lfo.start(at);
    play(lfo, stage, until, [depth]);
  }
  oscillator.start(at);
  play(oscillator, stage, until, nodes);
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Three seconds of noise, made once for every context. */
export function noiseOf(context: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    noises.set(context, buffer);
  }
  return buffer;
}

type Breath = { band: Curve; narrow?: number; level: Curve };

/** Air: a band of noise that may move up and down. */
export function breath(stage: Stage, { band, narrow = 1, level }: Breath) {
  const { context, at, random } = stage;
  const gain = fader(stage, level);
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = narrow;
  follow(filter.frequency, band, at, "pitch");
  const source = context.createBufferSource();
  source.buffer = noiseOf(context);
  source.loop = true;
  source.connect(filter).connect(gain);
  source.start(at, random() * 2);
  play(source, stage, endOf(level), [filter, gain]);
}

type Throat = { pitch: Curve; level: Curve; /** The room in its throat: where it resounds, how clearly and how loudly. */ hollows: Array<[pitch: number, clear: number, loud: number]>; /** How many times a second the voice rattles. */ rattle?: number; waver?: [rate: number, share: number] };

/** The voice of a larger animal: a buzz that resounds in its throat. */
export function throat(stage: Stage, { pitch, level, hollows, rattle, waver }: Throat) {
  const { context, at } = stage;
  const gain = fader(stage, level);
  const until = endOf(level);
  const inside = context.createGain();
  const nodes = hollows.flatMap(([frequency, clear, loud]) => {
    const [filter, share] = [context.createBiquadFilter(), context.createGain()];
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = clear;
    share.gain.value = loud;
    inside.connect(filter).connect(share).connect(gain);
    return [filter, share];
  });
  if (rattle) {
    inside.gain.value = 0.55;
    const [lfo, depth] = [context.createOscillator(), context.createGain()];
    lfo.type = "triangle";
    lfo.frequency.value = rattle;
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(inside.gain);
    lfo.start(at);
    play(lfo, stage, until, [depth]);
  }
  tone({ ...stage, out: inside }, { pitch, level: [[0, 1], [until, 1]], type: "sawtooth", waver });
  // The tone lets go of itself; what is around it goes a little later.
  const timer = context.createConstantSource();
  timer.connect(gain);
  timer.offset.value = 0;
  timer.start(at);
  timer.stop(at + until + 0.1);
  timer.onended = () => [timer, inside, gain, ...nodes].forEach((node) => node.disconnect());
}

/** A plucked wooden tongue, like that of a kalimba. */
export function pluck(stage: Stage, pitch: number, loud: number, seconds = 2.6) {
  const ring = (share: number, factor: number, length: number) => tone(stage, { pitch: [[0, pitch * factor], [length, pitch * factor]], level: [[0, 0], [0.008, loud * share], [length * 0.25, loud * share * 0.35], [length, 0]] });
  ring(1, 1, seconds);
  ring(0.22, 2.01, seconds * 0.5);
  ring(0.1, 5.4, 0.18);
}
