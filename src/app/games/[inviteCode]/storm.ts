import { STORM } from "../../../game/scene-time";

/** Always the same storm for everybody, but no pattern that anyone could see. */
export const chance = (index: number, salt: number) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const share = (ms: number, from: number, to: number) => Math.min(1, Math.max(0, (ms - from) / (to - from)));
const smooth = (value: number) => value * value * (3 - 2 * value);
const mix = (from: number, to: number, by: number) => from + (to - from) * by;
/** Where something is that leaves on one side and comes back on the other. */
const around = (value: number, length: number) => ((value % length) + length) % length;

/** How far each part of the storm is, from 0 to 1. */
export function stormAt(ms: number) {
  return {
    force: smooth(share(ms, 0, 1500)),
    cover: share(ms, 300, STORM.whiteBy),
    white: smooth(share(ms, STORM.whiteFrom, STORM.whiteBy)),
    /** The wind uncovers the words from the right to the left. */
    words: share(ms, STORM.wordsFrom, STORM.wordsBy),
    over: smooth(share(ms, STORM.overFrom, STORM.ms))
  };
}

/** A soft ball of snow, from which everything in the storm is made. */
function createPuff(): HTMLCanvasElement {
  const puff = document.createElement("canvas");
  puff.width = puff.height = 128;
  const context = puff.getContext("2d");
  if (context) {
    const shade = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    shade.addColorStop(0, "rgba(255,255,255,.95)");
    shade.addColorStop(0.45, "rgba(250,253,255,.55)");
    shade.addColorStop(1, "rgba(245,250,253,0)");
    context.fillStyle = shade;
    context.fillRect(0, 0, 128, 128);
  }
  return puff;
}

/** Loose tufts of snow, each a few soft crystals that hang together. */
const SHAPES = 6;
function createTuft(shape: number): HTMLCanvasElement {
  const tuft = document.createElement("canvas");
  tuft.width = tuft.height = 64;
  const context = tuft.getContext("2d");
  if (context) {
    for (let part = 0; part < 7; part += 1) {
      const [angle, away, wide] = [chance(shape * 9 + part, 61) * Math.PI * 2, chance(shape * 9 + part, 62) * 13, 7 + chance(shape * 9 + part, 63) * 10];
      const [x, y] = [32 + Math.cos(angle) * away, 32 + Math.sin(angle) * away];
      const shade = context.createRadialGradient(x, y, 0, x, y, wide);
      shade.addColorStop(0, "rgba(255,255,255,.75)");
      shade.addColorStop(0.5, "rgba(251,253,255,.4)");
      shade.addColorStop(1, "rgba(246,250,253,0)");
      context.fillStyle = shade;
      context.fillRect(0, 0, 64, 64);
    }
  }
  return tuft;
}

const GUSTS = 46;
const DUST = 220;
const LINES = 110;

/** Draws the storm. `amount` is how many flakes this device can move. */
export function createStorm(context: CanvasRenderingContext2D, amount: number) {
  const puff = createPuff();
  const tufts = Array.from({ length: SHAPES }, (_, shape) => createTuft(shape));

  function flakes(seconds: number, width: number, height: number, force: number) {
    const count = Math.round(amount * mix(0.1, 1, force));
    for (let index = 0; index < count; index += 1) {
      const near = chance(index, 1);
      const across = mix(8 + near * 14, -(420 + near * 980), force);
      const down = mix(26 + near * 46, 90 + near * 170, force);
      const x = around(chance(index, 2) * (width + 160) + across * seconds, width + 160) - 80;
      const y = around(chance(index, 3) * (height + 120) + down * seconds + Math.sin(seconds * 2.2 + index * 0.7) * 26 * force, height + 120) - 60;
      // Most are far away; the few that pass close by are out of focus.
      const size = 0.8 + near ** 4 * 6;
      const long = size * 1.6 + Math.hypot(across, down) * 0.02 * force * (0.5 + chance(index, 4));
      const thick = size * 1.6;
      const speed = Math.hypot(across, down);
      const turn = force > 0.05 ? Math.atan2(down, across) : chance(index, 5) * Math.PI * 2 + seconds * (chance(index, 6) - 0.5);
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      context.setTransform(cos, sin, -sin, cos, x, y);
      context.globalAlpha = (0.45 + near * 0.5) * (1 - 0.55 * Math.max(0, near - 0.8) * 5);
      context.drawImage(tufts[index % SHAPES], -long, -thick, long * 2, thick * 2);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Whole clouds of snow that race through the picture, and leave less and less of it. */
  function gusts(seconds: number, width: number, height: number, cover: number) {
    const unit = Math.max(width, height) / 844;
    for (let index = 0; index < GUSTS; index += 1) {
      const grown = Math.min(1, (cover * 1.05 - chance(index, 11)) * 4);
      if (grown > 0) {
        const size = (260 + chance(index, 12) * 380) * unit;
        const x = around(chance(index, 14) * (width + size * 2) - seconds * (420 + chance(index, 13) * 520) * unit, width + size * 2);
        context.globalAlpha = grown * 0.85;
        context.drawImage(puff, x - size * 1.35, chance(index, 15) * height * 1.1 - height * 0.05 + Math.sin(seconds * 1.7 + index) * 34 - size / 2, size * 1.9, size);
      }
    }
  }

  function sky(width: number, height: number, white: number) {
    const shade = context.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, "#dfe9ef");
    shade.addColorStop(1, "#f6fafc");
    context.globalAlpha = white;
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
  }

  /** Behind the white, the wind still blows. */
  function lines(seconds: number, width: number, height: number, white: number) {
    context.strokeStyle = "#a9c0cc";
    context.lineCap = "round";
    for (let index = 0; index < LINES; index += 1) {
      const x = around(chance(index, 52) * (width + 200) - (520 + chance(index, 51) * 700) * seconds, width + 200) - 80;
      const y = chance(index, 53) * height + Math.sin(seconds * 1.6 + index) * 22;
      context.globalAlpha = white * (0.15 + chance(index, 54) * 0.4);
      context.lineWidth = 0.8 + chance(index, 55) * 2;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 8 + chance(index, 56) * 26, y - 5);
      context.stroke();
    }
  }

  /** The snow that the wind takes off the letters. `words` is where they are. */
  function dust(ms: number, words: { left: number; width: number; middle: number; height: number }) {
    context.fillStyle = "#b9cdd8";
    for (let index = 0; index < DUST; index += 1) {
      const born = chance(index, 41);
      const age = (ms - mix(STORM.wordsFrom, STORM.wordsBy, born)) / 900;
      if (age >= 0 && age < 1) {
        const x = words.left + words.width * (1 - born) - age * (230 + chance(index, 42) * 380);
        const y = words.middle + (chance(index, 43) - 0.5) * words.height + Math.sin(age * 5 + index) * 14 - age * 18;
        context.globalAlpha = (1 - age) * 0.9;
        context.beginPath();
        context.arc(x, y, 0.8 + chance(index, 44) * 2.2, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  return (ms: number, width: number, height: number, words: { left: number; width: number; middle: number; height: number }) => {
    const seconds = ms / 1000;
    const { force, cover, white } = stormAt(ms);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    if (white < 1) {
      flakes(seconds, width, height, force);
      gusts(seconds, width, height, cover);
    }
    if (white > 0) {
      sky(width, height, white);
      lines(seconds, width, height, white);
      dust(ms, words);
    }
    context.globalAlpha = 1;
  };
}
