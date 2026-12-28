import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Texture } from "three";

import { cardFace, getCard, saplingImage, sides } from "../../../../game/engine/cards";

export const CARD = { width: 1.5, height: 2.33 };
const [PIXELS_WIDE, PIXELS_HIGH, ROUND] = [300, 466, 16];

/** The parts of a card and where each lies on it, as shares of its size. A card without an id lies face down. */
function partsOf(cardId: string | null): Array<{ image: string; at: [x: number, y: number, width: number, height: number] }> {
  const card = cardId === null ? null : getCard(cardId);
  if (!card) {
    return [{ image: saplingImage, at: [0, 0, 1, 1] }];
  }
  if (card.kind === "winter") {
    return [];
  }
  if (card.kind === "tree") {
    return [{ image: card.face.image, at: [0, 0, 1, 1] }];
  }
  const images = sides.flatMap((side) => cardFace(card, side)?.image ?? []);
  return images.map((image, half) => ({ image, at: card.axis === "horizontal" ? [half / 2, 0, 0.5, 1] : [0, half / 2, 1, 0.5] }));
}

/** There is no picture of a winter card, so it gets one: a snowflake on ice. */
function drawWinter(context: CanvasRenderingContext2D) {
  const sky = context.createLinearGradient(0, 0, 0, PIXELS_HIGH);
  sky.addColorStop(0, "#dcebf3");
  sky.addColorStop(1, "#8fb4c9");
  context.fillStyle = sky;
  context.fillRect(0, 0, PIXELS_WIDE, PIXELS_HIGH);
  context.strokeStyle = "#ffffff";
  context.lineCap = "round";
  context.lineWidth = 11;
  context.translate(PIXELS_WIDE / 2, PIXELS_HIGH / 2 - 20);
  for (let arm = 0; arm < 6; arm += 1) {
    context.rotate(Math.PI / 3);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -110);
    for (const at of [55, 85]) {
      context.moveTo(-26, -at - 24);
      context.lineTo(0, -at);
      context.lineTo(26, -at - 24);
    }
    context.stroke();
  }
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

  if (cardId !== null && getCard(cardId).kind === "winter") {
    drawWinter(context);
    picture.loaded = true;
    return texture;
  }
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

const plane = new PlaneGeometry(CARD.width, CARD.height);

/** A card in the world that faces its own z axis, with the back of a card behind it. The pictures are shared; `dispose` keeps them. */
export function createCard(cardId: string | null, onLoaded: () => void) {
  const paint = (id: string | null) => {
    const map = cardTexture(id, onLoaded);
    return new MeshBasicMaterial({ map, color: map ? "#ffffff" : "#dfe7dd", transparent: true, alphaTest: 0.5 });
  };
  const [front, back] = [new Mesh(plane, paint(cardId)), new Mesh(plane, paint(null))];
  back.rotation.y = Math.PI;
  back.position.z = -0.012;
  const card = new Group();
  card.add(front, back);
  return {
    card,
    /** Draws the card after everything else, whatever stands in front of it. */
    putOnTop(order: number) {
      for (const side of [front, back]) {
        side.renderOrder = order;
        side.material.depthTest = false;
      }
    },
    dispose() {
      front.material.dispose();
      back.material.dispose();
    }
  };
}

/** A rim around a card: golden for one that may be taken. */
export function createRim(color = "#f4bb3a", width = 0.18) {
  const material = new MeshBasicMaterial({ color, side: DoubleSide });
  const geometry = new PlaneGeometry(CARD.width + width, CARD.height + width);
  return { geometry, material };
}
