import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, ShapeGeometry, SRGBColorSpace, type Texture } from "three";

import { cardFace, getCard, saplingImage, sides, winterImage } from "../../../../game/engine/cards";

export const CARD = { width: 1.5, height: 2.33 };
const [PIXELS_WIDE, PIXELS_HIGH, ROUND] = [300, 466, 16];

/** The parts of a card and where each lies on it, as shares of its size. A card without an id lies face down. */
function partsOf(cardId: string | null): Array<{ image: string; at: [x: number, y: number, width: number, height: number] }> {
  const card = cardId === null ? null : getCard(cardId);
  if (!card) {
    return [{ image: saplingImage, at: [0, 0, 1, 1] }];
  }
  if (card.kind === "winter") {
    return [{ image: winterImage, at: [0, 0, 1, 1] }];
  }
  if (card.kind === "tree") {
    return [{ image: card.face.image, at: [0, 0, 1, 1] }];
  }
  const images = sides.flatMap((side) => cardFace(card, side)?.image ?? []);
  return images.map((image, half) => ({ image, at: card.axis === "horizontal" ? [half / 2, 0, 0.5, 1] : [0, half / 2, 1, 0.5] }));
}

type Picture = { texture: Texture; loaded: boolean; waiting: Set<() => void> };
const pictures = new Map<string | null, Picture>();

/** A card as one sharp picture, or its back for null. Every card is drawn once and then kept. */
export function cardTexture(cardId: string | null, onLoaded: () => void): Texture | null {
  const known = pictures.get(cardId);
  if (known) {
    if (!known.loaded) {
      known.waiting.add(onLoaded);
    }
    return known.texture;
  }
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width: PIXELS_WIDE, height: PIXELS_HIGH });
  const context = canvas.getContext("2d");
  // Null where the browser cannot draw, for example in tests.
  if (!context) {
    return null;
  }
  context.beginPath();
  context.roundRect(0, 0, PIXELS_WIDE, PIXELS_HIGH, ROUND);
  context.clip();
  context.fillStyle = "#e9efe6";
  context.fillRect(0, 0, PIXELS_WIDE, PIXELS_HIGH);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const picture: Picture = { texture, loaded: false, waiting: new Set([onLoaded]) };
  pictures.set(cardId, picture);

  const parts = partsOf(cardId);
  let missing = parts.length;
  const done = () => {
    missing -= 1;
    texture.needsUpdate = true;
    picture.loaded = missing === 0;
    picture.waiting.forEach((tell) => tell());
    if (picture.loaded) {
      picture.waiting.clear();
    }
  };
  for (const { image, at: [x, y, width, height] } of parts) {
    const source = new Image();
    source.onload = () => {
      context.drawImage(source, x * PIXELS_WIDE, y * PIXELS_HIGH, width * PIXELS_WIDE, height * PIXELS_HIGH);
      done();
    };
    // The card stays plain; its name is still in the log and on every button.
    source.onerror = done;
    source.src = image;
  }
  return texture;
}

/** Cards, names and marks keep their own colours in any light and any haze. */
export const asPrinted = { toneMapped: false, fog: false } as const;

const plane = new PlaneGeometry(CARD.width, CARD.height);

/** The shape of a card that is wider and higher by this much. Its corners go around those of the card at the same distance everywhere. */
export function cardShape(wider: number): ShapeGeometry {
  const [right, top] = [(CARD.width + wider) / 2, (CARD.height + wider) / 2];
  const round = (ROUND / PIXELS_WIDE) * CARD.width + wider / 2;
  const shape = new Shape();
  shape.absarc(right - round, top - round, round, 0, Math.PI / 2);
  shape.absarc(round - right, top - round, round, Math.PI / 2, Math.PI);
  shape.absarc(round - right, round - top, round, Math.PI, Math.PI * 1.5);
  shape.absarc(right - round, round - top, round, Math.PI * 1.5, Math.PI * 2);
  return new ShapeGeometry(shape, 8);
}

const haloShape = cardShape(0.22);

/** A card in the world that faces its own z axis, with the back of a card behind it. The pictures are shared; `dispose` keeps them. */
export function createCard(cardId: string | null, onLoaded: () => void) {
  const paint = (id: string | null) => {
    const map = cardTexture(id, onLoaded);
    return new MeshBasicMaterial({ ...asPrinted, map, color: map ? "#ffffff" : "#dfe7dd", transparent: true, alphaTest: 0.5 });
  };
  const [front, back] = [new Mesh(plane, paint(cardId)), new Mesh(plane, paint(null))];
  back.rotation.y = Math.PI;
  back.position.z = -0.012;
  const card = new Group();
  // A cold light behind it, while nobody knows yet what it is.
  const halo = new Mesh(haloShape, new MeshBasicMaterial({ ...asPrinted, color: "#e6f5ff", transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }));
  halo.position.z = -0.006;
  halo.visible = false;
  card.add(front, back, halo);
  return {
    card,
    glow(strength: number) {
      halo.visible = strength > 0;
      halo.material.opacity = strength * 0.6;
    },
    /** Draws the card after everything else, whatever stands in front of it; null puts it back into the world. */
    putOnTop(order: number | null) {
      for (const side of [front, back]) {
        side.renderOrder = order ?? 0;
        side.material.depthTest = order === null;
      }
      halo.renderOrder = (order ?? 0) - 1;
      halo.material.depthTest = order === null;
    },
    /** From 1, as it is, to 0, gone. */
    fade(opacity: number) {
      for (const { material } of [front, back]) {
        material.opacity = opacity;
        // What is transparent by itself stays cut away, at any strength.
        material.alphaTest = 0.5 * Math.max(0.01, opacity);
      }
    },
    dispose() {
      front.material.dispose();
      back.material.dispose();
      halo.material.dispose();
    }
  };
}

/** A rim around a card: golden for one that may be taken. */
export function createRim(color = "#f4bb3a", width = 0.18) {
  const material = new MeshBasicMaterial({ ...asPrinted, color, side: DoubleSide });
  return { geometry: cardShape(width), material };
}
