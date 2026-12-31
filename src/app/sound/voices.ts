import type { SpeciesId } from "../../game/engine/cards";
import { KNOCKS, knockAt } from "./drum";
import { breath, throat, tone, type Curve, type Stage } from "./instruments";

/** Whoever belongs to the same choir may answer a voice that is not of its own kind. */
export type Choir = "songbird" | "caller" | "night" | "grunter" | "pond" | "insect";
export type Voice = {
  choir: Choir;
  /** Seconds between two calls of an animal that is alone. */
  pause: [least: number, most: number];
  /** How likely another one of its kind answers, from 0 to 1. */
  answers: number;
  /** About how long one call takes, in seconds. */
  lasts: number;
  /** Brings all voices to about the same strength; 1 when left out. */
  loud?: number;
  /** It needs wood below its beak, so it is silent while it flies. */
  seated?: boolean;
  call(stage: Stage): void;
};

const between = ({ random }: Stage, low: number, high: number) => low + (high - low) * random();
const later = (stage: Stage, seconds: number): Stage => ({ ...stage, at: stage.at + seconds });
/** Swells and fades within `length` seconds. */
const swell = (length: number, loud: number, attack = 0.2): Curve => [[0, 0], [length * attack, loud], [length * 0.65, loud * 0.75], [length, 0]];
/** The same call once more and once more; every animal has its own height, and no two calls are alike. */
function repeat(stage: Stage, times: number, every: number, call: (stage: Stage, index: number) => void) {
  for (let index = 0; index < times; index += 1) {
    call(later(stage, index * every * between(stage, 0.93, 1.07)), index);
  }
}
const chirp = (stage: Stage, from: number, to: number, length: number, loud: number) => tone(stage, { pitch: [[0, from], [length, to]], level: swell(length, loud, 0.3) });

function chaffinch(stage: Stage) {
  const own = between(stage, 0.92, 1.08);
  let at = 0;
  // It runs down faster and faster, and ends with a flourish.
  for (let index = 0; index < 11; index += 1) {
    const share = index / 10;
    const [high, length] = [(5200 - share * 1900) * own, 0.095 - share * 0.03];
    chirp(later(stage, at), high, high * 0.62, length, 0.1 + share * 0.05);
    at += 0.19 - share * 0.085;
  }
  tone(later(stage, at + 0.03), { pitch: [[0, 2700 * own], [0.09, 4300 * own], [0.17, 3000 * own], [0.3, 2300 * own]], level: swell(0.3, 0.15, 0.15) });
}

function bullfinch(stage: Stage) {
  const own = between(stage, 0.95, 1.05);
  repeat(stage, stage.random() < 0.4 ? 2 : 1, 0.75, (at) => {
    tone(at, { pitch: [[0, 2350 * own], [0.12, 2200 * own], [0.38, 1780 * own]], level: swell(0.38, 0.17, 0.25) });
    tone(at, { pitch: [[0, 4700 * own], [0.12, 4400 * own], [0.38, 3560 * own]], level: swell(0.34, 0.012, 0.25) });
  });
}

function jay(stage: Stage) {
  repeat(stage, 2, 0.42, (at) => {
    breath(at, { band: [[0, 1900], [0.12, 2500], [0.3, 1700]], narrow: 2.2, level: swell(0.3, 0.16, 0.12) });
    throat(at, { pitch: [[0, 480], [0.1, 560], [0.3, 430]], level: swell(0.3, 0.09, 0.12), hollows: [[2100, 3, 1], [3200, 4, 0.5]], rattle: 74 });
  });
}

function woodpecker(stage: Stage) {
  const wood = between(stage, 850, 1150);
  for (let index = 0; index < KNOCKS; index += 1) {
    const at = knockAt(index);
    const loud = 0.2 * Math.sin(((index + 2) / (KNOCKS + 3)) * Math.PI) ** 0.6 * (1 - (index / KNOCKS) * 0.5);
    tone(later(stage, at), { pitch: [[0, wood * 1.25], [0.012, wood], [0.07, wood * 0.94]], level: [[0, 0], [0.002, loud], [0.02, loud * 0.35], [0.075, 0]] });
    breath(later(stage, at), { band: [[0, 2400], [0.03, 1300]], narrow: 1.5, level: [[0, 0], [0.002, loud * 0.7], [0.03, 0]] });
  }
}

function owl(stage: Stage) {
  const own = between(stage, 0.93, 1.06);
  const hoot = (at: Stage, length: number, waver: number, loud: number) => {
    const pitch: Curve = [[0, 690 * own], [length * 0.25, 770 * own], [length * 0.7, 745 * own], [length, 650 * own]];
    tone(at, { pitch, level: swell(length, loud, 0.25), waver: [waver, waver > 0 ? 0.035 : 0] });
    tone(at, { pitch: pitch.map(([seconds, value]) => [seconds, value * 2]), level: swell(length, loud * 0.08, 0.3) });
  };
  hoot(stage, 0.75, 0, 0.2);
  hoot(later(stage, 2.1), 0.16, 0, 0.12);
  hoot(later(stage, 2.45), 1.5, 9, 0.2);
}

function goshawk(stage: Stage) {
  const own = between(stage, 0.95, 1.05);
  repeat(stage, 6, 0.2, (at, index) => {
    const loud = 0.09 * Math.min(1, 0.5 + index * 0.2);
    throat(at, { pitch: [[0, 1150 * own], [0.04, 1420 * own], [0.12, 1080 * own]], level: swell(0.12, loud, 0.2), hollows: [[2500, 3, 1], [1400, 2, 0.8]] });
  });
}

/** The deep voice of a stag; a smaller one is higher and shorter. */
const stag = (own: number, length: number) => (stage: Stage) => {
  const pitch: Curve = [[0, 95 * own], [length * 0.2, 165 * own], [length * 0.6, 150 * own], [length, 88 * own]];
  throat(stage, { pitch, level: swell(length, 0.32, 0.22), hollows: [[320 * own, 3, 1], [780 * own, 4, 0.6], [1700, 4, 0.16]], rattle: 27, waver: [5, 0.02] });
  breath(stage, { band: [[0, 420], [length * 0.4, 700], [length, 350]], narrow: 1.2, level: swell(length, 0.05, 0.3) });
};

function roeDeer(stage: Stage) {
  repeat(stage, 2, 0.85, (at) => {
    throat(at, { pitch: [[0, 340], [0.05, 430], [0.24, 260]], level: swell(0.24, 0.24, 0.1), hollows: [[850, 2.5, 1], [1500, 3, 0.5]], rattle: 45 });
    breath(at, { band: [[0, 1300], [0.2, 700]], level: swell(0.2, 0.05, 0.1) });
  });
}

function wolf(stage: Stage) {
  const own = between(stage, 0.86, 1.16);
  const length = between(stage, 3, 4.2);
  const pitch: Curve = [[0, 260 * own], [0.5, 430 * own], [length * 0.35, 480 * own], [length * 0.7, 445 * own], [length, 290 * own]];
  const level = swell(length, 0.17, 0.22);
  tone(stage, { pitch, level, waver: [4.6, 0.011] });
  tone(stage, { pitch: pitch.map(([at, value]) => [at, value * 2]), level: swell(length, 0.045, 0.3), waver: [4.6, 0.011] });
  throat(stage, { pitch, level: swell(length, 0.05, 0.3), hollows: [[620, 3, 1], [1150, 4, 0.5]], waver: [4.6, 0.011] });
}

function fox(stage: Stage) {
  const own = between(stage, 0.92, 1.1);
  repeat(stage, 3, 0.34, (at) => throat(at, { pitch: [[0, 520 * own], [0.05, 860 * own], [0.17, 560 * own]], level: swell(0.17, 0.2, 0.14), hollows: [[1150, 3, 1], [2100, 3, 0.5]], rattle: 60 }));
}

function lynx(stage: Stage) {
  throat(stage, { pitch: [[0, 330], [0.35, 520], [0.75, 470], [1.1, 300]], level: swell(1.1, 0.15, 0.35), hollows: [[720, 4, 1], [1350, 4, 0.55]], waver: [7, 0.02] });
}

function bear(stage: Stage) {
  repeat(stage, 2, 1.15, (at) => {
    throat(at, { pitch: [[0, 62], [0.3, 78], [0.9, 55]], level: swell(0.9, 0.34, 0.3), hollows: [[210, 2, 1], [480, 3, 0.6]], rattle: 19 });
    breath(at, { band: [[0, 300], [0.4, 520], [0.9, 260]], level: swell(0.9, 0.07, 0.4) });
  });
}

const grunts = (own: number, times: number) => (stage: Stage) =>
  repeat(stage, times, 0.36 / own ** 0.4, (at, index) => {
    const length = (index === times - 1 ? 0.26 : 0.15) / own ** 0.3;
    throat(at, { pitch: [[0, 105 * own], [length * 0.4, 135 * own], [length, 85 * own]], level: swell(length, 0.3, 0.15), hollows: [[360 * own ** 0.6, 2.5, 1], [900 * own ** 0.5, 3, 0.4]], rattle: 38 });
  });

/** Small animals sniff and mutter. */
const snuffle = (pitch: number, times: number, voiced: number) => (stage: Stage) =>
  repeat(stage, times, 0.17, (at, index) => {
    breath(at, { band: [[0, pitch], [0.1, pitch * (index % 2 ? 1.35 : 0.75)]], narrow: 1.8, level: swell(0.11, 0.09, 0.3) });
    if (voiced > 0) {
      throat(at, { pitch: [[0, voiced], [0.05, voiced * 1.25], [0.11, voiced * 0.9]], level: swell(0.11, 0.1, 0.3), hollows: [[voiced * 3, 3, 1], [voiced * 6, 3, 0.4]], rattle: 31 });
    }
  });

const chatter = (pitch: number, times: number) => (stage: Stage) => {
  const own = between(stage, 0.93, 1.07) * pitch;
  repeat(stage, times, 0.14, (at) => {
    chirp(at, own * 1.35, own * 0.8, 0.055, 0.09);
    breath(at, { band: [[0, own * 1.6], [0.05, own]], narrow: 2, level: swell(0.05, 0.06, 0.2) });
  });
};

function toad(stage: Stage) {
  const own = between(stage, 0.92, 1.1);
  repeat(stage, 4, 0.42, (at) => tone(at, { pitch: [[0, 430 * own], [0.06, 520 * own], [0.17, 480 * own]], level: swell(0.17, 0.13, 0.25), type: "triangle", dull: 1500 }));
}

function treeFrog(stage: Stage) {
  const own = between(stage, 0.94, 1.07);
  repeat(stage, 7, 0.17, (at, index) => throat(at, { pitch: [[0, 410 * own], [0.09, 440 * own]], level: swell(0.095, 0.17 * Math.min(1, 0.45 + index * 0.15), 0.2), hollows: [[950 * own, 5, 1], [2350 * own, 5, 0.75]], rattle: 58 }));
}

/** Wings that come nearer and go away again. */
const buzz = (pitch: number, length: number, loud: number, dull: number) => (stage: Stage) => {
  const own = between(stage, 0.94, 1.08) * pitch;
  const flight: Curve = [[0, own], [length * 0.3, own * 1.07], [length * 0.55, own * 0.97], [length * 0.8, own * 1.03], [length, own * 0.92]];
  tone(stage, { pitch: flight, level: [[0, 0], [length * 0.4, loud], [length * 0.6, loud * 0.7], [length, 0]], type: "sawtooth", waver: [6.5, 0.02], dull });
};

/**
 * Everybody in the forest who can be heard. Hares, moles, turtles, salamanders, beetles and butterflies are silent, and people do not hear bats.
 * The sounds are made on the spot; nothing has to be downloaded.
 */
export const voices: Partial<Record<SpeciesId, Voice>> = {
  chaffinch: { choir: "songbird", pause: [11, 22], answers: 0.8, lasts: 1.9, call: chaffinch },
  bullfinch: { choir: "songbird", pause: [9, 19], answers: 0.75, lasts: 0.6, call: bullfinch },
  "eurasian-jay": { choir: "caller", loud: 1.7, pause: [22, 45], answers: 0.55, lasts: 0.8, call: jay },
  "great-spotted-woodpecker": { choir: "caller", seated: true, pause: [18, 36], answers: 0.6, lasts: 0.8, call: woodpecker },
  goshawk: { choir: "caller", loud: 1.4, pause: [26, 50], answers: 0.45, lasts: 1.3, call: goshawk },
  "tawny-owl": { choir: "night", loud: 0.65, pause: [20, 40], answers: 0.75, lasts: 4, call: owl },
  wolf: { choir: "night", loud: 0.65, pause: [34, 66], answers: 0.8, lasts: 3.6, call: wolf },
  "red-fox": { choir: "night", loud: 2, pause: [26, 50], answers: 0.5, lasts: 1, call: fox },
  lynx: { choir: "night", loud: 2.1, pause: [36, 70], answers: 0.35, lasts: 1.1, call: lynx },
  "red-deer": { choir: "grunter", loud: 1.4, pause: [32, 60], answers: 0.65, lasts: 2.4, call: stag(1, 2.4) },
  "fallow-deer": { choir: "grunter", loud: 1.4, pause: [28, 54], answers: 0.6, lasts: 1, call: stag(1.25, 0.95) },
  "roe-deer": { choir: "grunter", loud: 1.8, pause: [28, 56], answers: 0.55, lasts: 1.2, call: roeDeer },
  "brown-bear": { choir: "grunter", pause: [34, 64], answers: 0.3, lasts: 2.1, call: bear },
  "wild-boar": { choir: "grunter", loud: 1.7, pause: [20, 40], answers: 0.65, lasts: 1.1, call: grunts(1, 3) },
  squeaker: { choir: "grunter", loud: 1.5, pause: [14, 28], answers: 0.8, lasts: 0.9, call: grunts(3.4, 4) },
  "european-badger": { choir: "grunter", loud: 3.2, pause: [28, 54], answers: 0.4, lasts: 0.9, call: snuffle(700, 5, 150) },
  raccoon: { choir: "grunter", loud: 2.8, pause: [24, 46], answers: 0.55, lasts: 1.2, call: snuffle(1100, 7, 290) },
  "beech-marten": { choir: "grunter", pause: [28, 56], answers: 0.4, lasts: 0.8, call: chatter(1500, 5) },
  hedgehog: { choir: "grunter", loud: 2.6, pause: [22, 44], answers: 0.4, lasts: 1.1, call: snuffle(1500, 6, 0) },
  "red-squirrel": { choir: "grunter", pause: [18, 36], answers: 0.6, lasts: 0.8, call: chatter(1900, 6) },
  "european-fat-dormouse": { choir: "night", pause: [24, 48], answers: 0.5, lasts: 0.8, call: chatter(2700, 5) },
  "common-toad": { choir: "pond", pause: [12, 24], answers: 0.85, lasts: 1.7, call: toad },
  "tree-frog": { choir: "pond", loud: 3.6, pause: [12, 24], answers: 0.9, lasts: 1.2, call: treeFrog },
  "violet-carpenter-bee": { choir: "insect", pause: [14, 28], answers: 0.3, lasts: 2.4, call: buzz(165, 2.4, 0.09, 900) },
  gnat: { choir: "insect", pause: [18, 36], answers: 0.3, lasts: 1.8, call: buzz(560, 1.8, 0.022, 2200) }
};
